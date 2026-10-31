import { beforeEach, describe, expect, it, vi } from 'vitest';

const requestSync = vi.fn();
vi.mock('../../../src/lib/sync/queue', () => ({ requestSync }));
const { db } = await import('../../../src/lib/storage/db');
const { freezeAllApproved } = await import('../../../src/lib/pipeline/freeze');

const v = (id: string, status: 'draft' | 'approved' | 'sent') => ({ id, jobKey: `k:${id}`, applicationId: null, language: 'en', markdown: '', pdf: null, version: 1, status, fileBase: id, createdAt: '', updatedAt: '' });

beforeEach(async () => {
  requestSync.mockClear();
  await db.variants.clear();
});

describe('freezeAllApproved', () => {
  it('marks every approved resume as sent after a browser restart, leaving drafts alone', async () => {
    await db.variants.bulkPut([v('a', 'approved'), v('b', 'approved'), v('c', 'draft'), v('d', 'sent')]);
    expect(await freezeAllApproved()).toBe(2);
    expect((await db.variants.toArray()).map((x) => `${x.id}:${x.status}`).sort()).toEqual(['a:sent', 'b:sent', 'c:draft', 'd:sent']);
    expect(requestSync).toHaveBeenCalledTimes(1);
  });

  it('does nothing when nothing is approved', async () => {
    await db.variants.put(v('c', 'draft'));
    expect(await freezeAllApproved()).toBe(0);
    expect(requestSync).not.toHaveBeenCalled();
  });
});
