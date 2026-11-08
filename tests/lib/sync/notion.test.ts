import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../../src/lib/storage/db';
import { sync } from '../../../src/lib/storage/settings';
import { listShareablePages, notionTarget, setupNotion } from '../../../src/lib/sync/notion';
import { SyncReconnectError } from '../../../src/lib/sync/types';

type Call = { method: string; url: string; headers: Record<string, string>; body: unknown };
let calls: Call[] = [];
let n = 0;

function notionFetch(route: (c: Call) => Response | undefined = () => undefined) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const c: Call = { method: init.method ?? 'GET', url, headers: init.headers as Record<string, string>, body: init.body };
      calls.push(c);
      const r = route(c);
      if (r) return r;
      if (c.url.endsWith('/children') && c.method === 'GET') return Response.json({ results: [], has_more: false });
      if (c.url.includes('/v1/databases') && c.method === 'POST') return Response.json({ id: 'db-1', data_sources: [{ id: 'ds-1' }] });
      if (c.url.endsWith('/v1/file_uploads')) return Response.json({ id: 'up-1', upload_url: 'https://api.notion.com/v1/file_uploads/up-1/send' });
      if (c.url.endsWith('/send')) return Response.json({ id: 'up-1', status: 'uploaded' });
      return Response.json({ id: `page-${++n}` });
    }),
  );
}
const json = (c: Call) => JSON.parse(c.body as string);

beforeEach(async () => {
  calls = [];
  n = 0;
  await Promise.all([db.syncState.clear(), db.applications.clear(), db.variants.clear()]);
  await sync.setValue({ drive: { enabled: false }, obsidian: { enabled: false }, notion: { enabled: true, token: 'ntn_x', rootPageId: 'root-1', databaseId: 'db-1', dataSourceId: 'ds-1' } });
});
afterEach(() => vi.unstubAllGlobals());

describe('setup', () => {
  it('lists pages the integration can see', async () => {
    notionFetch(() => Response.json({ results: [{ id: 'p1', properties: { Name: { type: 'title', title: [{ plain_text: 'Job hunt' }] } } }] }));
    expect(await listShareablePages('ntn_x')).toEqual([{ id: 'p1', title: 'Job hunt' }]);
    expect(json(calls[0]!)).toEqual({ filter: { property: 'object', value: 'page' }, page_size: 50 });
    expect(calls[0]!.headers['Notion-Version']).toBe('2026-03-11');
  });

  it('creates a summit page and an Applications database with its properties', async () => {
    notionFetch();
    const ids = await setupNotion('ntn_x', 'parent-1');
    expect(ids).toEqual({ rootPageId: 'page-1', databaseId: 'db-1', dataSourceId: 'ds-1' });
    expect(json(calls[0]!)).toMatchObject({ parent: { page_id: 'parent-1' }, properties: { title: { title: [{ text: { content: 'summit' } }] } } });
    const dbBody = json(calls[1]!);
    expect(dbBody.parent).toEqual({ type: 'page_id', page_id: 'page-1' });
    expect(Object.keys(dbBody.initial_data_source.properties).sort()).toEqual(['Company', 'Date', 'Posting', 'Resume', 'Role', 'summit_id']);
    expect(dbBody.initial_data_source.properties.Company).toEqual({ title: {} });
  });
});

describe('notionTarget', () => {
  const app = { id: 'a1', company: 'Acme', role: 'Backend', preparedAt: '2026-10-23', postingUrl: 'https://jobs.lever.co/acme/1', site: 'lever' as const, variantId: 'v1' };
  const variant = { id: 'v1', jobKey: 'k', applicationId: 'a1', language: 'en', markdown: '#', pdf: new Uint8Array([37, 80]), version: 1, status: 'approved' as const, fileBase: 'jane-doe-resume-acme', createdAt: '', updatedAt: '' };
  const csv = { path: 'applications.csv', content: 'x', mime: 'text/csv' };
  const pdf = { path: 'resumes/jane-doe-resume-acme.pdf', content: new Uint8Array([37, 80]), mime: 'application/pdf' };

  it('creates the application row once, then updates it', async () => {
    await db.applications.put(app);
    await db.variants.put(variant);
    notionFetch();
    await notionTarget.push([csv, pdf], [csv, pdf]);
    const create = calls.find((c) => c.method === 'POST' && c.url === 'https://api.notion.com/v1/pages')!;
    expect(json(create).parent).toEqual({ type: 'data_source_id', data_source_id: 'ds-1' });
    expect(json(create).properties).toMatchObject({
      Company: { title: [{ text: { content: 'Acme' } }] },
      Date: { date: { start: '2026-10-23' } },
      Posting: { url: 'https://jobs.lever.co/acme/1' },
      summit_id: { rich_text: [{ text: { content: 'a1' } }] },
      Resume: { files: [{ type: 'file_upload', file_upload: { id: 'up-1' }, name: 'jane-doe-resume-acme.pdf' }] },
    });
    expect(calls.some((c) => c.url === 'https://api.notion.com/v1/file_uploads/up-1/send' && c.body instanceof FormData)).toBe(true);

    calls = [];
    await notionTarget.push([csv], [csv, pdf]);
    expect(calls.filter((c) => c.url === 'https://api.notion.com/v1/pages' && c.method === 'POST')).toHaveLength(0);
    const update = calls.find((c) => c.method === 'PATCH' && c.url.startsWith('https://api.notion.com/v1/pages/'))!;
    expect(update.url).toBe('https://api.notion.com/v1/pages/page-1');
    expect(json(update).properties.Resume).toBeUndefined();
  });

  it('replaces the content of the Facts page when facts.md changes', async () => {
    const facts = { path: 'memory/facts.md', content: '# Facts ledger\n- one', mime: 'text/markdown' };
    notionFetch();
    await notionTarget.push([facts], [facts]);
    const page = calls.find((c) => c.method === 'POST' && c.url === 'https://api.notion.com/v1/pages')!;
    expect(json(page)).toMatchObject({ parent: { page_id: 'root-1' }, properties: { title: { title: [{ text: { content: 'Facts' } }] } } });
    calls = [];
    notionFetch((c) => (c.method === 'GET' ? Response.json({ results: [{ id: 'b1' }, { id: 'b2' }], has_more: false }) : undefined));
    await notionTarget.push([{ ...facts, content: '# Facts ledger\n- two' }], [facts]);
    expect(calls.filter((c) => c.method === 'DELETE').map((c) => c.url)).toEqual(['https://api.notion.com/v1/blocks/b1', 'https://api.notion.com/v1/blocks/b2']);
    const append = calls.find((c) => c.method === 'PATCH' && c.url.endsWith('/children'))!;
    expect(append.url).toBe('https://api.notion.com/v1/blocks/page-1/children');
    expect(json(append).children).toHaveLength(2);
  });

  it('waits and retries once when Notion rate-limits', async () => {
    let limited = false;
    notionFetch(() => {
      if (!limited) {
        limited = true;
        return new Response('{}', { status: 429, headers: { 'Retry-After': '1' } });
      }
      return undefined;
    });
    const facts = { path: 'memory/facts.md', content: 'x', mime: 'text/markdown' };
    await notionTarget.push([facts], [facts]);
    expect(calls[0]!.url).toBe(calls[1]!.url);
  });

  it('asks to reconnect when the token is rejected', async () => {
    notionFetch(() => new Response('{}', { status: 401 }));
    const facts = { path: 'memory/facts.md', content: 'x', mime: 'text/markdown' };
    await expect(notionTarget.push([facts], [facts])).rejects.toBeInstanceOf(SyncReconnectError);
  });
});
