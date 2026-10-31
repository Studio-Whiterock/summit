import { describe, expect, it } from 'vitest';
import { db } from '../../src/lib/storage/db';
import { preferences, providers, setProviderKey, setup } from '../../src/lib/storage/settings';
import type { Variant } from '../../src/lib/types';

describe('settings', () => {
  it('round-trips provider settings through chrome.storage.local', async () => {
    await providers.setValue({ active: 'anthropic', keys: { anthropic: 'sk-ant-1' }, models: {} });
    expect(await providers.getValue()).toEqual({ active: 'anthropic', keys: { anthropic: 'sk-ant-1' }, models: {} });
  });

  it('falls back to automatic page target and Letter paper', async () => {
    expect(await preferences.getValue()).toEqual({ pageTarget: 'auto', paper: 'letter', slug: '' });
  });

  it('starts setup at the license step', async () => {
    expect(await setup.getValue()).toEqual({ completed: false, step: 'license' });
  });

  it('trims pasted API keys', async () => {
    await setProviderKey('openai', '  sk-proj-abc \n');
    expect((await providers.getValue()).keys.openai).toBe('sk-proj-abc');
  });
});

describe('database', () => {
  const variant: Variant = {
    id: 'v1',
    jobKey: 'greenhouse:acme/123',
    applicationId: null,
    language: 'en',
    markdown: '# Jane Doe',
    pdf: new Uint8Array([37, 80, 68, 70]),
    version: 1,
    status: 'draft',
    fileBase: 'jane-doe-resume-acme',
    createdAt: '2026-10-23T10:00:00.000Z',
    updatedAt: '2026-10-23T10:00:00.000Z',
  };

  it('stores a variant with its PDF bytes', async () => {
    await db.variants.put(variant);
    const back = await db.variants.get('v1');
    expect(back?.fileBase).toBe('jane-doe-resume-acme');
    expect(Array.from(back!.pdf!)).toEqual([37, 80, 68, 70]);
  });

  it('keeps one job context per job key', async () => {
    const ctx = { jobKey: 'lever:x', url: 'https://jobs.lever.co/x', site: 'lever' as const, pageText: 't', answered: [], step: 'read' as const, updatedAt: '' };
    await db.jobs.put(ctx);
    await db.jobs.put({ ...ctx, step: 'extracted' });
    expect(await db.jobs.where('jobKey').equals('lever:x').count()).toBe(1);
    expect((await db.jobs.get('lever:x'))?.step).toBe('extracted');
  });
});
