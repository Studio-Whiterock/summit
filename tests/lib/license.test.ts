import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LicenseState } from '../../src/lib/types';

vi.mock('../../src/config', () => ({
  config: { polarOrgId: 'org-1', polarPaidBenefitId: 'ben-paid', polarTrialBenefitId: 'ben-trial', buyUrl: '', trialUrl: '', googleClientId: '' },
}));

const { activate, deactivate, LicenseError, revalidateIfDue, validate } = await import('../../src/lib/license/polar');
const { gate } = await import('../../src/lib/license/gate');
const { license } = await import('../../src/lib/storage/settings');
const { config } = await import('../../src/config');

const DAY = 86_400_000;
const NOW = new Date('2026-10-23T12:00:00Z');
const BASE = 'https://api.polar.sh/v1/customer-portal/license-keys';

function polarKey(over: { benefit_id?: string; expires_at?: string | null } = {}) {
  return { id: 'lk-1', organization_id: 'org-1', benefit_id: over.benefit_id ?? 'ben-paid', key: 'KEY-1', display_key: '****-1', status: 'granted', limit_activations: 3, usage: 0, limit_usage: null, validations: 0, last_validated_at: null, expires_at: over.expires_at ?? null };
}
const activation = (over: Parameters<typeof polarKey>[0] = {}) => ({ id: 'act-1', license_key_id: 'lk-1', label: 'summit on Chrome', meta: {}, created_at: '', modified_at: null, license_key: polarKey(over) });

function stub(...responses: [number, unknown][]) {
  const f = vi.fn();
  for (const [status, body] of responses) f.mockResolvedValueOnce(status === 204 ? new Response(null, { status }) : new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', f);
  return f;
}

beforeEach(() => vi.useFakeTimers({ now: NOW, toFake: ['Date'] }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('activate', () => {
  it('activates a paid key with a JSON request scoped to the organization', async () => {
    const f = stub([200, activation()]);
    const state = await activate('  KEY-1 ');
    expect(state).toEqual({ key: 'KEY-1', instanceId: 'act-1', kind: 'paid', expiresAt: null, lastValidatedAt: NOW.toISOString(), status: 'active' });
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe(`${BASE}/activate`);
    expect(init.headers).toMatchObject({ Accept: 'application/json', 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body)).toEqual({ key: 'KEY-1', label: 'summit on Chrome', organization_id: 'org-1' });
  });

  it('recognises the trial benefit and its expiry', async () => {
    stub([200, activation({ benefit_id: 'ben-trial', expires_at: '2026-11-22T12:00:00Z' })]);
    expect(await activate('KEY-1')).toMatchObject({ kind: 'trial', expiresAt: '2026-11-22T12:00:00Z' });
  });

  it('rejects a key from another product and frees the activation it just used', async () => {
    const f = stub([200, activation({ benefit_id: 'ben-other' })], [204, null]);
    await expect(activate('KEY-1')).rejects.toMatchObject({ kind: 'wrong_product' });
    expect(f.mock.calls[1]![0]).toBe(`${BASE}/deactivate`);
    expect(JSON.parse(f.mock.calls[1]![1].body)).toEqual({ key: 'KEY-1', activation_id: 'act-1', organization_id: 'org-1' });
  });

  it('still reports the wrong product when freeing the activation fails', async () => {
    const f = stub([200, activation({ benefit_id: 'ben-other' })]);
    f.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(activate('KEY-1')).rejects.toMatchObject({ kind: 'wrong_product' });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['no organization id', { polarOrgId: '' }],
    ['no benefit ids', { polarPaidBenefitId: '', polarTrialBenefitId: '' }],
  ])('refuses before any network call when the build has %s', async (_name, over) => {
    const saved = { ...config };
    Object.assign(config, over);
    try {
      const f = stub();
      await expect(activate('KEY-1')).rejects.toMatchObject({ kind: 'not_configured', message: 'This build is missing its Polar organization or benefit ids. Set them in .env and rebuild.' });
      expect(f).not.toHaveBeenCalled();
      expect((await activate('dev-trial')).kind).toBe('trial');
    } finally {
      Object.assign(config, saved);
    }
  });

  it('explains the activation limit', async () => {
    stub([403, { error: 'NotPermitted', detail: 'License key activation limit already reached' }]);
    const err = await activate('KEY-1').catch((e) => e);
    expect(err).toBeInstanceOf(LicenseError);
    expect(err.kind).toBe('limit');
  });

  it('reports a revoked or expired key', async () => {
    stub([403, { error: 'NotPermitted', detail: 'License key is no longer active.' }]);
    await expect(activate('KEY-1')).rejects.toMatchObject({ kind: 'invalid', message: 'That license key has expired or was revoked.' });
  });

  it('reports unknown keys plainly', async () => {
    stub([404, { error: 'ResourceNotFound', detail: 'Not found' }]);
    await expect(activate('nope')).rejects.toMatchObject({ kind: 'invalid', message: "That license key wasn't recognised. Check you copied all of it." });
  });

  it('reports network trouble separately', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(activate('KEY-1')).rejects.toMatchObject({ kind: 'network' });
  });
});

describe('validate and deactivate', () => {
  const state: LicenseState = { key: 'KEY-1', instanceId: 'act-1', kind: 'trial', expiresAt: null, lastValidatedAt: '2026-10-01T00:00:00.000Z', status: 'active' };

  it('refreshes expiry and the check time for this activation', async () => {
    const f = stub([200, { ...polarKey({ benefit_id: 'ben-trial', expires_at: '2026-11-20T00:00:00Z' }), activation: { id: 'act-1' } }]);
    expect(await validate(state)).toEqual({ ...state, expiresAt: '2026-11-20T00:00:00Z', lastValidatedAt: NOW.toISOString() });
    expect(f.mock.calls[0]![0]).toBe(`${BASE}/validate`);
    expect(JSON.parse(f.mock.calls[0]![1].body)).toEqual({ key: 'KEY-1', activation_id: 'act-1', organization_id: 'org-1' });
  });

  it('marks a past-expiry key expired when Polar no longer finds it', async () => {
    stub([404, { error: 'ResourceNotFound', detail: 'Not found' }]);
    expect((await validate({ ...state, expiresAt: '2026-10-20T00:00:00Z' })).status).toBe('expired');
  });

  it('marks the license inactive when this device was removed or the key revoked', async () => {
    stub([404, { error: 'ResourceNotFound', detail: 'Not found' }]);
    expect((await validate(state)).status).toBe('inactive');
  });

  it.each([
    [503, '<html>Service Unavailable</html>'],
    [429, '{"error":"Too many requests"}'],
    [200, '<html>maintenance</html>'],
    [422, '{"detail":[]}'],
  ])('treats a %i response it cannot read as a network problem, not a lost license', async (status, body) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status })));
    await expect(validate(state)).rejects.toMatchObject({ kind: 'network' });
  });

  it('deactivates this device', async () => {
    const f = stub([204, null]);
    await deactivate(state);
    expect(f.mock.calls[0]![0]).toBe(`${BASE}/deactivate`);
    expect(JSON.parse(f.mock.calls[0]![1].body)).toEqual({ key: 'KEY-1', activation_id: 'act-1', organization_id: 'org-1' });
  });
});

describe('revalidateIfDue', () => {
  const base: LicenseState = { key: 'KEY-1', instanceId: 'inst-1', kind: 'paid', expiresAt: null, lastValidatedAt: '', status: 'active' };

  it('re-checks after 7 days', async () => {
    await license.setValue({ ...base, lastValidatedAt: new Date(NOW.getTime() - 8 * DAY).toISOString() });
    const f = stub([200, polarKey()]);
    await revalidateIfDue(NOW);
    expect(f).toHaveBeenCalledTimes(1);
    expect((await license.getValue())!.lastValidatedAt).toBe(NOW.toISOString());
  });

  it('does nothing before 7 days', async () => {
    await license.setValue({ ...base, lastValidatedAt: new Date(NOW.getTime() - 2 * DAY).toISOString() });
    const f = stub();
    await revalidateIfDue(NOW);
    expect(f).not.toHaveBeenCalled();
  });

  it('keeps the stored license when Polar has an outage', async () => {
    const stored = { ...base, lastValidatedAt: new Date(NOW.getTime() - 8 * DAY).toISOString() };
    await license.setValue(stored);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>502</html>', { status: 502 })));
    await revalidateIfDue(NOW);
    expect(await license.getValue()).toEqual(stored);
  });

  it('keeps the stored license when offline', async () => {
    const stored = { ...base, lastValidatedAt: new Date(NOW.getTime() - 8 * DAY).toISOString() };
    await license.setValue(stored);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await revalidateIfDue(NOW);
    expect(await license.getValue()).toEqual(stored);
  });
});

describe('dev keys (import.meta.env.DEV, true under Vitest)', () => {
  it('activates, re-checks and removes dev-trial without any network call', async () => {
    const f = stub();
    const state = await activate(' dev-trial ');
    expect(state).toMatchObject({ kind: 'trial', status: 'active', instanceId: 'dev', expiresAt: new Date(NOW.getTime() + 30 * DAY).toISOString() });
    expect((await activate('dev-lifetime')).kind).toBe('paid');
    vi.setSystemTime(NOW.getTime() + 8 * DAY);
    expect((await validate(state)).lastValidatedAt).toBe(new Date().toISOString());
    await deactivate(state);
    expect(f).not.toHaveBeenCalled();
  });
});

describe('gate', () => {
  const at = (daysAgo: number) => new Date(NOW.getTime() - daysAgo * DAY).toISOString();
  const s = (over: Partial<LicenseState>): LicenseState => ({ key: 'k', instanceId: 'i', kind: 'paid', expiresAt: null, lastValidatedAt: at(0), status: 'active', ...over });

  it.each<[string, LicenseState | null, { canTailor: boolean; reason: string }]>([
    ['fresh check', s({}), { canTailor: true, reason: 'ok' }],
    ['10 days offline', s({ lastValidatedAt: at(10) }), { canTailor: true, reason: 'grace' }],
    ['31 days offline', s({ lastValidatedAt: at(31) }), { canTailor: false, reason: 'recheck_needed' }],
    ['trial past its expiry', s({ kind: 'trial', expiresAt: at(1) }), { canTailor: false, reason: 'expired' }],
    ['expired status', s({ status: 'expired' }), { canTailor: false, reason: 'expired' }],
    ['disabled by the store', s({ status: 'disabled' }), { canTailor: false, reason: 'disabled' }],
    ['device removed', s({ status: 'inactive' }), { canTailor: false, reason: 'no_license' }],
    ['no license', null, { canTailor: false, reason: 'no_license' }],
  ])('%s', (_name, state, want) => {
    expect(gate(state, NOW)).toEqual(want);
  });
});
