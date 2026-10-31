// Pushes changed files to every enabled destination: shortly after a change, and on a retry alarm (spec §9).
import { storage } from 'wxt/utils/storage';
import { db } from '../storage/db';
import { sync as syncSettings } from '../storage/settings';
import { SyncReconnectError, type SyncFile, type SyncTarget, type TargetId, type TargetState } from './types';

export interface TargetStatus {
  state: TargetState;
  lastError?: string;
  lastSyncAt?: string;
}

const statusItem = storage.defineItem<Partial<Record<TargetId, TargetStatus>>>('local:syncStatus', { fallback: {} });
const DEBOUNCE_MS = 5000;
let timer: ReturnType<typeof setTimeout> | undefined;
let running: Promise<void> | null = null;

/** Debounced: a burst of changes becomes one sync. */
export function requestSync(_reason: string): void {
  clearTimeout(timer);
  timer = setTimeout(() => void runSync().catch(() => {}), DEBOUNCE_MS);
}

async function defaultTargets(): Promise<SyncTarget[]> {
  const [{ driveTarget }, { obsidianTarget }, { notionTarget }] = await Promise.all([import('./drive'), import('./obsidian'), import('./notion')]);
  return [driveTarget, obsidianTarget, notionTarget];
}

async function sha256(content: string | Uint8Array): Promise<string> {
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function setStatus(id: TargetId, s: TargetStatus) {
  await statusItem.setValue({ ...(await statusItem.getValue()), [id]: s });
}

async function syncTarget(target: SyncTarget, base: SyncFile[]) {
  const all = [...base, ...((await target.extraFiles?.()) ?? [])];
  const hashed = await Promise.all(all.map(async (f) => ({ f, hash: await sha256(f.content) })));
  const known = new Map((await db.syncState.where('[target+path]').between([target.id, ''], [target.id, '￿']).toArray()).map((r) => [r.path, r]));
  const changed = hashed.filter(({ f, hash }) => known.get(f.path)?.hash !== hash);
  const previous = (await statusItem.getValue())[target.id];
  try {
    if (changed.length) await target.push(changed.map((c) => c.f), all);
    const at = new Date().toISOString();
    for (const { f, hash } of changed) {
      const row = await db.syncState.get([target.id, f.path]);
      await db.syncState.put({ ...row, target: target.id, path: f.path, hash, syncedAt: at });
    }
    await setStatus(target.id, { state: 'ok', lastSyncAt: changed.length ? at : previous?.lastSyncAt ?? at });
  } catch (e) {
    const state: TargetState = e instanceof SyncReconnectError || (e as Error).name === 'SyncReconnectError' ? 'needs_reconnect' : 'error';
    await setStatus(target.id, { state, lastError: (e as Error).message, ...(previous?.lastSyncAt ? { lastSyncAt: previous.lastSyncAt } : {}) });
  }
}

export async function runSync(targets?: SyncTarget[]): Promise<void> {
  if (running) await running.catch(() => {});
  running = (async () => {
    const settings = await syncSettings.getValue();
    const enabled = (targets ?? (await defaultTargets())).filter((t) => settings[t.id]?.enabled);
    if (!enabled.length) return;
    const { buildSyncFiles } = await import('./files');
    const base = await buildSyncFiles();
    for (const t of enabled) await syncTarget(t, base);
  })();
  try {
    await running;
  } finally {
    running = null;
  }
}

export async function syncStatus(): Promise<Record<TargetId, TargetStatus>> {
  const settings = await syncSettings.getValue();
  const stored = await statusItem.getValue();
  const out = {} as Record<TargetId, TargetStatus>;
  for (const id of ['drive', 'obsidian', 'notion'] as const) out[id] = settings[id].enabled ? (stored[id] ?? { state: 'ok' }) : { state: 'off' };
  return out;
}
