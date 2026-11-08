import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { db } from '../../../src/lib/storage/db';
import { driveTarget } from '../../../src/lib/sync/drive';
import { SyncReconnectError, type SyncFile } from '../../../src/lib/sync/types';

const identity = { getAuthToken: vi.fn(), removeCachedAuthToken: vi.fn(async () => {}) };
let nextId = 0;
let calls: { method: string; url: string; headers: Record<string, string>; body: unknown }[] = [];

function driveFetch(overrides: (call: (typeof calls)[number]) => Response | undefined = () => undefined) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const call = { method: init.method ?? 'GET', url, headers: init.headers as Record<string, string>, body: init.body };
      calls.push(call);
      const o = overrides(call);
      if (o) return o;
      return new Response(JSON.stringify({ id: `id-${++nextId}` }), { status: 200 });
    }),
  );
}

const files: SyncFile[] = [
  { path: 'memory/facts.md', content: '# Facts', mime: 'text/markdown' },
  { path: 'resumes/jane-doe-resume-acme.pdf', content: new Uint8Array([37, 80]), mime: 'application/pdf' },
  { path: 'applications.csv', content: 'company\r\n', mime: 'text/csv' },
];

async function metadataOf(body: unknown): Promise<{ name: string; parents: string[]; mimeType: string }> {
  const text = await (body as Blob).text();
  return JSON.parse(text.split('\r\n\r\n')[1]!.split('\r\n')[0]!);
}

beforeEach(async () => {
  (fakeBrowser as unknown as { identity: typeof identity }).identity = identity;
  identity.getAuthToken.mockReset().mockResolvedValue({ token: 'tok-1' });
  identity.removeCachedAuthToken.mockClear();
  nextId = 0;
  calls = [];
  await db.syncState.clear();
});
afterEach(() => vi.unstubAllGlobals());

describe('driveTarget', () => {
  it('creates the summit folder tree once, then uploads files into the right folders', async () => {
    driveFetch();
    await driveTarget.push(files, files);
    const folders = calls.filter((c) => c.url === 'https://www.googleapis.com/drive/v3/files?fields=id');
    expect(folders.map((c) => JSON.parse(c.body as string))).toEqual([
      { name: 'summit', mimeType: 'application/vnd.google-apps.folder', parents: ['root'] },
      { name: 'memory', mimeType: 'application/vnd.google-apps.folder', parents: ['id-1'] },
      { name: 'resumes', mimeType: 'application/vnd.google-apps.folder', parents: ['id-1'] },
    ]);
    const uploads = calls.filter((c) => c.url.startsWith('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart'));
    expect(uploads).toHaveLength(3);
    expect(await metadataOf(uploads[0]!.body)).toEqual({ name: 'facts.md', parents: ['id-2'], mimeType: 'text/markdown' });
    expect(await metadataOf(uploads[1]!.body)).toEqual({ name: 'jane-doe-resume-acme.pdf', parents: ['id-3'], mimeType: 'application/pdf' });
    expect(await metadataOf(uploads[2]!.body)).toEqual({ name: 'applications.csv', parents: ['id-1'], mimeType: 'text/csv' });
    expect(uploads[0]!.headers.Authorization).toBe('Bearer tok-1');
    expect(uploads[0]!.headers['Content-Type']).toMatch(/^multipart\/related; boundary=/);
  });

  it('updates a file it already uploaded instead of creating another', async () => {
    driveFetch();
    await driveTarget.push(files, files);
    calls = [];
    await driveTarget.push([files[0]!], files);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.method).toBe('PATCH');
    expect(calls[0]!.url).toBe('https://www.googleapis.com/upload/drive/v3/files/id-4?uploadType=media');
  });

  it('recreates a file the user deleted in Drive', async () => {
    driveFetch();
    await driveTarget.push([files[2]!], files);
    calls = [];
    driveFetch((c) => (c.method === 'PATCH' ? new Response('{}', { status: 404 }) : undefined));
    await driveTarget.push([files[2]!], files);
    expect(calls.map((c) => c.method)).toEqual(['PATCH', 'POST']);
  });

  it('refreshes an expired token once and retries', async () => {
    identity.getAuthToken.mockResolvedValueOnce({ token: 'old' }).mockResolvedValue({ token: 'new' });
    let first = true;
    driveFetch((c) => {
      if (first && c.headers.Authorization === 'Bearer old') {
        first = false;
        return new Response('{}', { status: 401 });
      }
      return undefined;
    });
    await driveTarget.push([files[2]!], files);
    expect(identity.removeCachedAuthToken).toHaveBeenCalledWith({ token: 'old' });
    expect(calls.at(-1)!.headers.Authorization).toBe('Bearer new');
  });

  it('asks to reconnect when Chrome has no token for summit', async () => {
    identity.getAuthToken.mockRejectedValue(new Error('The user is not signed in.'));
    driveFetch();
    const err = await driveTarget.push(files, files).catch((e) => e);
    expect(err).toBeInstanceOf(SyncReconnectError);
    expect(err.message).toBe("Sign in to Google Drive again in summit's settings. Chrome said: The user is not signed in.");
    expect(await driveTarget.status()).toBe('needs_reconnect');
    expect(identity.getAuthToken).toHaveBeenCalledWith({ interactive: false });
  });
});
