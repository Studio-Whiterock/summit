// Lemon Squeezy's public License API: activate, validate and deactivate one device (spec §10).
import { config } from '../../config';
import { netFetch } from '../net';
import { license } from '../storage/settings';
import type { LicenseState } from '../types';
import { RECHECK_AFTER_DAYS } from './gate';

export { gate, type Gate, type GateReason } from './gate';

const BASE = 'https://api.lemonsqueezy.com/v1/licenses';
const INSTANCE_NAME = 'summit on Chrome';
const DAY = 86_400_000;

export class LicenseError extends Error {
  constructor(
    readonly kind: 'invalid' | 'limit' | 'wrong_product' | 'network' | 'not_configured',
    message: string,
  ) {
    super(message);
    this.name = 'LicenseError';
  }
}

interface LsResponse {
  activated?: boolean;
  valid?: boolean;
  deactivated?: boolean;
  error?: string | null;
  license_key?: { status: string; key: string; activation_limit: number | null; expires_at: string | null };
  instance?: { id: string } | null;
  meta?: { store_id: number; product_id: number };
}

async function post(path: string, fields: Record<string, string>): Promise<LsResponse> {
  let res: Response;
  try {
    res = await netFetch(`${BASE}/${path}`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(fields),
    });
  } catch {
    throw unreachable();
  }
  // Outages and rate limits say nothing about the license itself.
  if (res.status === 429 || res.status >= 500) throw unreachable();
  const body = (await res.json().catch(() => null)) as LsResponse | null;
  if (!body || typeof body !== 'object') throw unreachable();
  return body;
}

const unreachable = () => new LicenseError('network', "Couldn't reach Lemon Squeezy to check your license. Check your connection.");

const STATUSES = new Set(['active', 'expired', 'disabled', 'inactive']);
const statusOf = (s: string | undefined): LicenseState['status'] => (STATUSES.has(s ?? '') ? (s as LicenseState['status']) : 'inactive');

function kindOf(meta: LsResponse['meta']): LicenseState['kind'] | null {
  if (!meta || meta.store_id !== config.lsStoreId) return null;
  if (meta.product_id === config.lsPaidProductId) return 'paid';
  if (meta.product_id === config.lsTrialProductId) return 'trial';
  return null;
}

// Dev builds only (`pnpm dev`): `dev-lifetime` / `dev-trial` activate offline, with no Lemon Squeezy call.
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
  if (!config.lsStoreId || (!config.lsPaidProductId && !config.lsTrialProductId)) {
    throw new LicenseError('not_configured', 'This build is missing its Lemon Squeezy store or product ids. Set them in .env and rebuild.');
  }
  const body = await post('activate', { license_key: key, instance_name: INSTANCE_NAME });
  if (!body.activated || !body.instance) {
    if (/activation limit/i.test(body.error ?? '')) {
      const n = body.license_key?.activation_limit ?? 3;
      throw new LicenseError('limit', `This key is already used on ${n} devices. Remove one in summit's settings on that device, then try again.`);
    }
    throw new LicenseError('invalid', "That license key wasn't recognised. Check you copied all of it.");
  }
  const kind = kindOf(body.meta);
  if (!kind) {
    // Free the activation we just used: a trial key only has one.
    await post('deactivate', { license_key: key, instance_id: body.instance.id }).catch(() => {});
    throw new LicenseError('wrong_product', "That key isn't for summit.");
  }
  return {
    key,
    instanceId: body.instance.id,
    kind,
    expiresAt: body.license_key?.expires_at ?? null,
    lastValidatedAt: new Date().toISOString(),
    status: statusOf(body.license_key?.status),
  };
}

export async function validate(state: LicenseState): Promise<LicenseState> {
  if (import.meta.env.DEV && state.instanceId === DEV_INSTANCE) return { ...state, lastValidatedAt: new Date().toISOString() };
  const body = await post('validate', { license_key: state.key, instance_id: state.instanceId });
  if (typeof body.valid !== 'boolean') throw unreachable();
  if (!body.license_key) return { ...state, status: 'inactive', lastValidatedAt: new Date().toISOString() };
  return {
    ...state,
    status: body.valid === false && body.license_key.status === 'active' ? 'inactive' : statusOf(body.license_key.status),
    expiresAt: body.license_key.expires_at ?? null,
    lastValidatedAt: new Date().toISOString(),
  };
}

export async function deactivate(state: LicenseState): Promise<void> {
  if (import.meta.env.DEV && state.instanceId === DEV_INSTANCE) return;
  await post('deactivate', { license_key: state.key, instance_id: state.instanceId });
}

/** Re-checks the stored license once it is 7 days old; offline, the stored state is kept (the gate allows 30 days). */
export async function revalidateIfDue(now: Date): Promise<void> {
  const state = await license.getValue();
  if (!state) return;
  if (now.getTime() - new Date(state.lastValidatedAt).getTime() < RECHECK_AFTER_DAYS * DAY) return;
  try {
    await license.setValue(await validate(state));
  } catch {
    // Offline or Lemon Squeezy unreachable: try again at the next alarm.
  }
}
