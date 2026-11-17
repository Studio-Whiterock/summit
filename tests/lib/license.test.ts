import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LicenseState } from '../../src/lib/types';

vi.mock('../../src/config', () => ({
  config: { lsStoreId: 77, lsPaidProductId: 100, lsTrialProductId: 200, buyUrl: '', trialUrl: '', googleClientId: '' },
}));

const { activate, deactivate, LicenseError, revalidateIfDue, validate } = await import('../../src/lib/license/lemon');
const { gate } = await import('../../src/lib/license/gate');
const { license } = await import('../../src/lib/storage/settings');
const { config } = await import('../../src/config');

const DAY = 86_400_000;
const NOW = new Date('2026-10-23T12:00:00Z');

function lsBody(over: { product_id?: number; store_id?: number; status?: string; expires_at?: string | null; activated?: boolean; valid?: boolean; error?: string | null; activation_limit?: number }) {
  return {
    activated: over.activated ?? true,
    valid: over.valid ?? true,
    error: over.error ?? null,
    license_key: { id: 1, status: over.status ?? 'active', key: 'KEY-1', activation_limit: over.activation_limit ?? 3, activation_usage: 1, created_at: '', expires_at: over.expires_at ?? null },
    instance: { id: 'inst-1', name: 'summit on Chrome', created_at: '' },
    meta: { store_id: over.store_id ?? 77, product_id: over.product_id ?? 100, variant_id: 1 },
  };
}

function stub(...responses: [number, unknown][]) {
  const f = vi.fn();
  for (const [status, body] of responses) f.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', f);
  return f;
}

beforeEach(() => vi.useFakeTimers({ now: NOW, toFake: ['Date'] }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('activate', () => {
  it('activates a paid key with a form-encoded request', async () => {
    const f = stub([200, lsBody({})]);
    const state = await activate('  KEY-1 ');
    expect(state).toEqual({ key: 'KEY-1', instanceId: 'inst-1', kind: 'paid', expiresAt: null, lastValidatedAt: NOW.toISOString(), status: 'active' });
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe('https://api.lemonsqueezy.com/v1/licenses/activate');
    expect(init.headers).toMatchObject({ Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' });
    expect(String(init.body)).toBe('license_key=KEY-1&instance_name=summit+on+Chrome');
  });

  it('recognises the trial product and its expiry', async () => {
    stub([200, lsBody({ product_id: 200, expires_at: '2026-11-22T12:00:00.000000Z' })]);
    expect(await activate('KEY-1')).toMatchObject({ kind: 'trial', expiresAt: '2026-11-22T12:00:00.000000Z' });
  });

  it.each([
    ['another store', { store_id: 5 }],
    ['another product of this store', { product_id: 999 }],
  ])('rejects a key from %s and frees the activation it just used', async (_name, over) => {
    const f = stub([200, lsBody(over)], [200, { deactivated: true }]);
    await expect(activate('KEY-1')).rejects.toMatchObject({ kind: 'wrong_product' });
    expect(f.mock.calls[1]![0]).toBe('https://api.lemonsqueezy.com/v1/licenses/deactivate');
    expect(String(f.mock.calls[1]![1].body)).toBe('license_key=KEY-1&instance_id=inst-1');
  });

  it('still reports the wrong product when freeing the activation fails', async () => {
    const f = stub([200, lsBody({ store_id: 5 })]);
    f.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(activate('KEY-1')).rejects.toMatchObject({ kind: 'wrong_product' });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['no store id', { lsStoreId: 0 }],
    ['no product ids', { lsPaidProductId: 0, lsTrialProductId: 0 }],
  ])('refuses before any network call when the build has %s', async (_name, over) => {
    const saved = { ...config };
    Object.assign(config, over);
    try {
      const f = stub();
      await expect(activate('KEY-1')).rejects.toMatchObject({ kind: 'not_configured', message: 'This build is missing its Lemon Squeezy store or product ids. Set them in .env and rebuild.' });
      expect(f).not.toHaveBeenCalled();
      expect((await activate('dev-trial')).kind).toBe('trial');
    } finally {
      Object.assign(config, saved);
    }
  });

  it('explains the activation limit with the number of devices', async () => {
    stub([400, lsBody({ activated: false, error: 'This license key has reached the activation limit.', activation_limit: 3 })]);
    const err = await activate('KEY-1').catch((e) => e);
    expect(err).toBeInstanceOf(LicenseError);
    expect(err.kind).toBe('limit');
    expect(err.message).toBe("This key is already used on 3 devices. Remove one in summit's settings on that device, then try again.");
  });

  it('reports unknown keys plainly', async () => {
    stub([404, { activated: false, error: 'license_key not found.' }]);
    await expect(activate('nope')).rejects.toMatchObject({ kind: 'invalid', message: "That license key wasn't recognised. Check you copied all of it." });
  });

  it('reports network trouble separately', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(activate('KEY-1')).rejects.toMatchObject({ kind: 'network' });
  });
});

describe('validate and deactivate', () => {
  const state: LicenseState = { key: 'KEY-1', instanceId: 'inst-1', kind: 'trial', expiresAt: null, lastValidatedAt: '2026-10-01T00:00:00.000Z', status: 'active' };

  it('refreshes status, expiry and the check time', async () => {
    const f = stub([200, lsBody({ product_id: 200, status: 'expired', expires_at: '2026-10-20T00:00:00.000000Z' })]);
    expect(await validate(state)).toEqual({ ...state, status: 'expired', expiresAt: '2026-10-20T00:00:00.000000Z', lastValidatedAt: NOW.toISOString() });
    expect(String(f.mock.calls[0]![1].body)).toBe('license_key=KEY-1&instance_id=inst-1');
  });

  it('marks the license inactive when this device was removed', async () => {
    stub([404, { valid: false, error: 'license_key instance not found.' }]);
    expect((await validate(state)).status).toBe('inactive');
  });

  it.each([
    [503, '<html>Service Unavailable</html>'],
    [429, '{"error":"Too many requests"}'],
    [200, '<html>maintenance</html>'],
  ])('treats a %i response it cannot read as a network problem, not a lost license', async (status, body) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status })));
    await expect(validate(state)).rejects.toMatchObject({ kind: 'network' });
  });

  it('deactivates this device', async () => {
    const f = stub([200, { deactivated: true }]);
    await deactivate(state);
    expect(String(f.mock.calls[0]![1].body)).toBe('license_key=KEY-1&instance_id=inst-1');
  });
});

describe('revalidateIfDue', () => {
  const base: LicenseState = { key: 'KEY-1', instanceId: 'inst-1', kind: 'paid', expiresAt: null, lastValidatedAt: '', status: 'active' };

  it('re-checks after 7 days', async () => {
    await license.setValue({ ...base, lastValidatedAt: new Date(NOW.getTime() - 8 * DAY).toISOString() });
    const f = stub([200, lsBody({})]);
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

  it('keeps the stored license when Lemon Squeezy has an outage', async () => {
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
