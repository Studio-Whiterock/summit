// Polar's public customer-portal License Key API: activate, validate and deactivate one device (spec §10).
import { config } from '../../config';
import { netFetch } from '../net';
import { license } from '../storage/settings';
import type { LicenseState } from '../types';
import { DAY, RECHECK_AFTER_DAYS } from './gate';

const BASE = 'https://api.polar.sh/v1/customer-portal/license-keys';
const ACTIVATION_LABEL = 'summit on Chrome';

export class LicenseError extends Error {
  constructor(
    readonly kind: 'invalid' | 'limit' | 'wrong_product' | 'network' | 'not_configured',
    message: string,
  ) {
    super(message);
    this.name = 'LicenseError';
  }
}

interface PolarKey {
  benefit_id: string;
  status: string;
  limit_activations: number | null;
  expires_at: string | null;
}
interface PolarActivation {
  id: string;
  license_key: PolarKey;
}

async function post<T>(path: string, fields: Record<string, string>): Promise<{ status: number; body: T | null; detail: string }> {
  let res: Response;
  try {
    res = await netFetch(`${BASE}/${path}`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fields, organization_id: config.polarOrgId }),
    });
  } catch {
    throw unreachable();
  }
  // Outages and rate limits say nothing about the license itself.
  if (res.status === 429 || res.status >= 500) throw unreachable();
  if (res.status === 204) return { status: 204, body: null, detail: '' };
  const body = (await res.json().catch(() => null)) as (T & { detail?: unknown }) | null;
  if (!body || typeof body !== 'object') throw unreachable();
  return { status: res.status, body: res.ok ? body : null, detail: typeof body.detail === 'string' ? body.detail : '' };
}

const unreachable = () => new LicenseError('network', "Couldn't reach Polar to check your license. Check your connection.");

function kindOf(key: PolarKey): LicenseState['kind'] | null {
  if (config.polarPaidBenefitId && key.benefit_id === config.polarPaidBenefitId) return 'paid';
  if (config.polarTrialBenefitId && key.benefit_id === config.polarTrialBenefitId) return 'trial';
  return null;
}

// Dev builds only (`pnpm dev`): `dev-lifetime` / `dev-trial` activate offline, with no Polar call.
// ponytail: every use sits behind `import.meta.env.DEV`, so production builds drop it entirely.
const DEV_INSTANCE = 'dev';

export async function activate(rawKey: string): Promise<LicenseState> {
  const key = rawKey.trim();
  if (import.meta.env.DEV && (key === 'dev-lifetime' || key === 'dev-trial')) {
    const now = Date.now();
    return {
      key,
      instanceId: DEV_INSTANCE,
      kind: key === 'dev-trial' ? 'trial' : 'paid',
      expiresAt: key === 'dev-trial' ? new Date(now + 30 * DAY).toISOString() : null,
      lastValidatedAt: new Date(now).toISOString(),
      status: 'active',
    };
  }
  // Without the ids every key would be "not for summit", and each try would still use up an activation.
  if (!config.polarOrgId || (!config.polarPaidBenefitId && !config.polarTrialBenefitId)) {
    throw new LicenseError('not_configured', 'This build is missing its Polar organization or benefit ids. Set them in .env and rebuild.');
  }
  const res = await post<PolarActivation>('activate', { key, label: ACTIVATION_LABEL });
  if (res.status === 403 && /limit/i.test(res.detail)) {
    throw new LicenseError('limit', "This key is already used on all the devices it allows. Remove one in summit's settings on that device, then try again.");
  }
  if (res.status === 403) throw new LicenseError('invalid', 'That license key has expired or was revoked.');
  if (res.status === 404 || res.status === 422) throw new LicenseError('invalid', "That license key wasn't recognised. Check you copied all of it.");
  if (!res.body?.id || !res.body.license_key) throw unreachable();
  const activation = res.body;
  const kind = kindOf(activation.license_key);
  if (!kind) {
    // Free the activation we just used: a trial key only has one.
    await post('deactivate', { key, activation_id: activation.id }).catch(() => {});
    throw new LicenseError('wrong_product', "That key isn't for summit.");
  }
  return {
    key,
    instanceId: activation.id,
    kind,
    expiresAt: activation.license_key.expires_at,
    lastValidatedAt: new Date().toISOString(),
    status: 'active',
  };
}

export async function validate(state: LicenseState): Promise<LicenseState> {
  if (import.meta.env.DEV && state.instanceId === DEV_INSTANCE) return { ...state, lastValidatedAt: new Date().toISOString() };
  const res = await post<PolarKey>('validate', { key: state.key, activation_id: state.instanceId });
  const lastValidatedAt = new Date().toISOString();
  // Polar answers 404 for a revoked, disabled or expired key and for a removed device alike.
  if (res.status === 404) {
    const expired = state.expiresAt !== null && new Date(state.expiresAt).getTime() <= Date.now();
    return { ...state, status: expired ? 'expired' : 'inactive', lastValidatedAt };
  }
  if (!res.body || res.body.status !== 'granted') throw unreachable();
  return { ...state, status: 'active', expiresAt: res.body.expires_at ?? null, lastValidatedAt };
}

export async function deactivate(state: LicenseState): Promise<void> {
  if (import.meta.env.DEV && state.instanceId === DEV_INSTANCE) return;
  await post('deactivate', { key: state.key, activation_id: state.instanceId });
}

/** Re-checks the stored license once it is 7 days old; offline, the stored state is kept (the gate allows 30 days). */
export async function revalidateIfDue(now: Date): Promise<void> {
  const state = await license.getValue();
  if (!state) return;
  if (now.getTime() - new Date(state.lastValidatedAt).getTime() < RECHECK_AFTER_DAYS * DAY) return;
  try {
    await license.setValue(await validate(state));
  } catch {
    // Offline or Polar unreachable: try again at the next alarm.
  }
}
