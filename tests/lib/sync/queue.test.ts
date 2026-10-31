import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addFact } from '../../../src/lib/memory/facts';
import { db } from '../../../src/lib/storage/db';
import { sync } from '../../../src/lib/storage/settings';
import { runSync, syncStatus } from '../../../src/lib/sync/queue';
import type { SyncFile, SyncTarget } from '../../../src/lib/sync/types';

function target(id: SyncTarget['id'], push = vi.fn(async (_c: SyncFile[], _a: SyncFile[]) => {})): SyncTarget & { push: typeof push } {
  return { id, push, status: async () => 'ok' };
}

beforeEach(async () => {
  await Promise.all([db.facts.clear(), db.syncState.clear(), db.baseResumes.clear(), db.variants.clear(), db.applications.clear()]);
  await sync.setValue({ drive: { enabled: true }, obsidian: { enabled: false }, notion: { enabled: false } });
});

describe('runSync', () => {
  it('pushes everything the first time and nothing when nothing changed', async () => {
    const drive = target('drive');
    await runSync([drive]);
    expect(drive.push.mock.calls[0]![0].map((f) => f.path)).toEqual(expect.arrayContaining(['memory/facts.md', 'applications.csv']));
    await runSync([drive]);
    expect(drive.push).toHaveBeenCalledTimes(1);
  });

  it('pushes only the facts file after a fact changes', async () => {
    const drive = target('drive');
    await runSync([drive]);
    await addFact({ kind: 'confirmed', text: 'Used Rust' }, 'manual');
    await runSync([drive]);
    expect(drive.push.mock.calls[1]![0].map((f) => f.path)).toEqual(['memory/facts.md']);
  });

  it('skips targets that are turned off', async () => {
    const notion = target('notion');
    await runSync([notion]);
    expect(notion.push).not.toHaveBeenCalled();
  });

  it('keeps hashes and records the error when a target fails, so the next run retries', async () => {
    const failing = target('drive', vi.fn().mockRejectedValue(new Error('quota exceeded')));
    await runSync([failing]);
    expect(await db.syncState.count()).toBe(0);
    expect((await syncStatus()).drive).toMatchObject({ state: 'error', lastError: 'quota exceeded' });
    const ok = target('drive');
    await runSync([ok]);
    expect(ok.push).toHaveBeenCalledTimes(1);
    expect((await syncStatus()).drive.state).toBe('ok');
  });
});
