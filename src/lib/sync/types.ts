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
  /** changed = files whose content differs from the last successful sync; all = the full set. */
  push(changed: SyncFile[], all: SyncFile[]): Promise<void>;
  status(): Promise<TargetState>;
  /** Extra files only this destination gets (e.g. one Obsidian note per application). */
  extraFiles?(): Promise<SyncFile[]>;
}

/** The destination needs the user to act (sign in again, re-allow a folder) before summit can write. */
export class SyncReconnectError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SyncReconnectError';
  }
}
