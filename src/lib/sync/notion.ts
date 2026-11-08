// Notion: a "summit" page with an Applications database and pages for the memory files (spec §9).
// Uses an internal-integration token the user pastes; Notion's public OAuth would need a server.
import { netFetch } from '../net';
import { db } from '../storage/db';
import { sync as syncSettings } from '../storage/settings';
import { mdToNotionBlocks } from './mdToNotion';
import { SyncReconnectError, type SyncFile, type SyncTarget } from './types';

const API = 'https://api.notion.com/v1';
const VERSION = '2026-03-11';
const CHUNK = 100;

class NotionError extends Error {}

async function request(token: string, method: string, path: string, body?: unknown, retried = false): Promise<Record<string, unknown>> {
  const isForm = body instanceof FormData;
  const res = await netFetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Notion-Version': VERSION,
      ...(body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: isForm ? body : JSON.stringify(body) } : {}),
  });
  if (res.status === 401 || res.status === 403) throw new SyncReconnectError('Notion rejected summit\'s token. Paste a new integration token in settings.');
  if (res.status === 429 && !retried) {
    const wait = Math.min(Number(res.headers.get('Retry-After') ?? '1') || 1, 10);
    await new Promise((r) => setTimeout(r, wait * 1000));
    return request(token, method, path, body, true);
  }
  if (!res.ok) throw new NotionError(`Notion returned ${res.status}.`);
  return (await res.json().catch(() => ({}))) as Record<string, unknown>;
}

const text = (content: string) => [{ text: { content } }];

export async function listShareablePages(token: string): Promise<{ id: string; title: string }[]> {
  const body = await request(token, 'POST', '/search', { filter: { property: 'object', value: 'page' }, page_size: 50 });
  return ((body.results as { id: string; properties?: Record<string, { type: string; title?: { plain_text: string }[] }> }[]) ?? []).map((p) => {
    const title = Object.values(p.properties ?? {}).find((v) => v.type === 'title')?.title ?? [];
    return { id: p.id, title: title.map((t) => t.plain_text).join('') || 'Untitled' };
  });
}

export async function setupNotion(token: string, parentPageId: string): Promise<{ rootPageId: string; databaseId: string; dataSourceId: string }> {
  const root = await request(token, 'POST', '/pages', { parent: { page_id: parentPageId }, properties: { title: { title: text('summit') } } });
  const database = await request(token, 'POST', '/databases', {
    parent: { type: 'page_id', page_id: root.id },
    title: text('Applications'),
    initial_data_source: {
      properties: { Company: { title: {} }, Role: { rich_text: {} }, Date: { date: {} }, Posting: { url: {} }, Resume: { files: {} }, summit_id: { rich_text: {} } },
    },
  });
  let dataSources = database.data_sources as { id: string }[] | undefined;
  if (!dataSources?.length) dataSources = (await request(token, 'GET', `/databases/${database.id}`)).data_sources as { id: string }[];
  const ids = { rootPageId: root.id as string, databaseId: database.id as string, dataSourceId: dataSources![0]!.id };
  const s = await syncSettings.getValue();
  await syncSettings.setValue({ ...s, notion: { ...s.notion, enabled: true, token, parentPageId, ...ids } });
  return ids;
}

async function cached(path: string): Promise<string | undefined> {
  return (await db.syncState.get(['notion', path]))?.remoteId;
}

async function remember(path: string, id: string): Promise<void> {
  const row = await db.syncState.get(['notion', path]);
  await db.syncState.put({ hash: '', syncedAt: '', ...row, target: 'notion', path, remoteId: id });
}

function memoryTitle(path: string): string {
  const name = path.split('/').pop()!;
  if (name === 'facts.md') return 'Facts';
  const lang = name.match(/^base-resume(?:\.([a-z]{2}))?\.md$/)?.[1] ?? 'en';
  return `Base resume (${lang})`;
}

async function replaceChildren(token: string, pageId: string, blocks: object[]) {
  let cursor: string | undefined;
  const old: string[] = [];
  do {
    const page = await request(token, 'GET', `/blocks/${pageId}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ''}`);
    old.push(...((page.results as { id: string }[]) ?? []).map((b) => b.id));
    cursor = page.has_more ? (page.next_cursor as string) : undefined;
  } while (cursor);
  for (const id of old) await request(token, 'DELETE', `/blocks/${id}`);
  for (let i = 0; i < blocks.length; i += CHUNK) await request(token, 'PATCH', `/blocks/${pageId}/children`, { children: blocks.slice(i, i + CHUNK) });
}

async function syncMemoryPage(token: string, rootPageId: string, f: SyncFile) {
  const blocks = mdToNotionBlocks(String(f.content));
  const id = await cached(f.path);
  if (id) return replaceChildren(token, id, blocks);
  const page = await request(token, 'POST', '/pages', {
    parent: { page_id: rootPageId },
    properties: { title: { title: text(memoryTitle(f.path)) } },
    children: blocks.slice(0, CHUNK),
  });
  await remember(f.path, page.id as string);
  for (let i = CHUNK; i < blocks.length; i += CHUNK) await request(token, 'PATCH', `/blocks/${page.id}/children`, { children: blocks.slice(i, i + CHUNK) });
}

async function uploadPdf(token: string, name: string, bytes: Uint8Array): Promise<string> {
  const up = await request(token, 'POST', '/file_uploads', { filename: name, content_type: 'application/pdf' });
  const form = new FormData();
  form.append('file', new Blob([bytes as BlobPart], { type: 'application/pdf' }), name);
  await request(token, 'POST', `/file_uploads/${up.id}/send`, form);
  return up.id as string;
}

async function syncApplications(token: string, dataSourceId: string, changedPdfs: Set<string>) {
  const variants = new Map((await db.variants.toArray()).map((v) => [v.id, v]));
  for (const a of await db.applications.toArray()) {
    const v = variants.get(a.variantId);
    const key = `app:${a.id}`;
    const pageId = await cached(key);
    const pdfName = v ? `${v.fileBase}.pdf` : undefined;
    const attach = !!(v?.pdf && pdfName && (!pageId || changedPdfs.has(`resumes/${pdfName}`)));
    const properties: Record<string, unknown> = {
      Company: { title: text(a.company) },
      Role: { rich_text: text(a.role) },
      Date: { date: { start: a.preparedAt } },
      Posting: { url: a.postingUrl },
      summit_id: { rich_text: text(a.id) },
    };
    if (attach) properties.Resume = { files: [{ type: 'file_upload', file_upload: { id: await uploadPdf(token, pdfName!, v!.pdf!) }, name: pdfName }] };
    if (pageId) await request(token, 'PATCH', `/pages/${pageId}`, { properties });
    else {
      const page = await request(token, 'POST', '/pages', { parent: { type: 'data_source_id', data_source_id: dataSourceId }, properties });
      await remember(key, page.id as string);
    }
  }
}

export const notionTarget: SyncTarget = {
  id: 'notion',
  async status() {
    const n = (await syncSettings.getValue()).notion;
    return n.token && n.rootPageId && n.dataSourceId ? 'ok' : 'needs_reconnect';
  },
  async push(changed) {
    const n = (await syncSettings.getValue()).notion;
    if (!n.token || !n.rootPageId || !n.dataSourceId) throw new SyncReconnectError('Finish connecting Notion in summit\'s settings.');
    for (const f of changed.filter((c) => c.path.startsWith('memory/'))) await syncMemoryPage(n.token, n.rootPageId, f);
    const pdfs = new Set(changed.filter((c) => c.path.startsWith('resumes/') && c.path.endsWith('.pdf')).map((c) => c.path));
    if (pdfs.size || changed.some((c) => c.path === 'applications.csv')) await syncApplications(n.token, n.dataSourceId, pdfs);
  },
};
