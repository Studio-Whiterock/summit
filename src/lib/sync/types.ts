import { db } from '../storage/db';

export interface SyncFile {
  /** Relative to the destination's summit folder, e.g. "memory/facts.md". */
  path: string;
  content: string | Uint8Array;
  mime: string;
}

export type TargetId = 'drive' | 'obsidian' | 'notion';
export type TargetState = 'ok' | 'needs_reconnect' | 'error' | 'off';

export interface SyncTarget {
  id: TargetId;
  /** changed = files whose content differs from the last successful sync. */
  push(changed: SyncFile[]): Promise<void>;
  /** Extra files only this destination gets (e.g. one Obsidian note per application). */
  extraFiles?(): Promise<SyncFile[]>;
}

/** The remote id (Drive file, Notion page) summit recorded for a path at a destination. */
export async function remoteId(target: TargetId, path: string): Promise<string | undefined> {
  return (await db.syncState.get([target, path]))?.remoteId;
}

export async function setRemoteId(target: TargetId, path: string, id: string): Promise<void> {
  const row = await db.syncState.get([target, path]);
  await db.syncState.put({ hash: '', syncedAt: '', ...row, target, path, remoteId: id });
}

/** The destination needs the user to act (sign in again, re-allow a folder) before summit can write. */
export class SyncReconnectError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SyncReconnectError';
  }
}
