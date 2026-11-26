import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addFact } from '../../../src/lib/memory/facts';
import { db } from '../../../src/lib/storage/db';
import { license, providers } from '../../../src/lib/storage/settings';
import { deleteAllData, exportAll } from '../../../src/lib/export/zip';

beforeEach(async () => {
  await Promise.all([db.facts.clear(), db.variants.clear(), db.applications.clear(), db.supportingDocs.clear(), db.baseResumes.clear()]);
});
afterEach(() => vi.unstubAllGlobals());

describe('exportAll', () => {
  it('zips the memory, approved resumes, the log and supporting documents', async () => {
    await addFact({ kind: 'confirmed', text: 'Used Rust' }, 'manual');
    await db.variants.put({ id: 'v1', jobKey: 'k', applicationId: 'a1', language: 'en', markdown: '# R', pdf: new Uint8Array([37, 80, 68, 70]), status: 'approved', fileBase: 'jane-doe-resume-acme', createdAt: '', updatedAt: '' });
    await db.supportingDocs.put({ id: 'd1', name: 'github.md', text: 'tiny-retry' });
    const zip = await JSZip.loadAsync(await (await exportAll()).arrayBuffer());
    expect(Object.keys(zip.files).filter((n) => !zip.files[n]!.dir).sort()).toEqual([
      'applications.csv',
      'memory/facts.md',
      'resumes/jane-doe-resume-acme.md',
      'resumes/jane-doe-resume-acme.pdf',
      'sources/github.md.txt',
    ]);
    expect(await zip.file('memory/facts.md')!.async('string')).toContain('Used Rust');
    expect(Array.from(await zip.file('resumes/jane-doe-resume-acme.pdf')!.async('uint8array'))).toEqual([37, 80, 68, 70]);
  });
});

describe('exportAll naming', () => {
  it('keeps supporting documents that share a name', async () => {
    await db.supportingDocs.bulkPut([
      { id: 'd1', name: 'README.md', text: 'one' },
      { id: 'd2', name: 'README.md', text: 'two' },
    ]);
    const zip = await JSZip.loadAsync(await (await exportAll()).arrayBuffer());
    const sources = Object.keys(zip.files).filter((n) => n.startsWith('sources/') && !zip.files[n]!.dir).sort();
    expect(sources).toEqual(['sources/README-2.md.txt', 'sources/README.md.txt']);
  });
});

describe('deleteAllData', () => {
  it('frees the license device, then empties the database and settings', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ deactivated: true }));
    vi.stubGlobal('fetch', fetchMock);
    await license.setValue({ key: 'K', instanceId: 'I', kind: 'paid', expiresAt: null, lastValidatedAt: '', status: 'active' });
    await providers.setValue({ active: 'openai', keys: { openai: 'sk-1' }, models: {} });
    await addFact({ kind: 'confirmed', text: 'x' }, 'manual');
    await deleteAllData();
    expect(fetchMock.mock.calls[0]![0]).toBe('https://api.polar.sh/v1/customer-portal/license-keys/deactivate');
    expect(await db.facts.count()).toBe(0);
    expect(await license.getValue()).toBeNull();
    expect((await providers.getValue()).keys).toEqual({});
  });

  it('still deletes everything when offline', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await license.setValue({ key: 'K', instanceId: 'I', kind: 'paid', expiresAt: null, lastValidatedAt: '', status: 'active' });
    await deleteAllData();
    expect(await license.getValue()).toBeNull();
  });
});
