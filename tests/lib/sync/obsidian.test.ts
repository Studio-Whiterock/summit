import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../../src/lib/storage/db';
import { obsidianTarget } from '../../../src/lib/sync/obsidian';
import { SyncReconnectError } from '../../../src/lib/sync/types';

/** A minimal in-memory File System Access directory. */
class FakeDir {
  dirs = new Map<string, FakeDir>();
  files = new Map<string, string | Uint8Array>();
  constructor(readonly name: string, private perm: PermissionState = 'granted') {}
  async queryPermission() {
    return this.perm;
  }
  async requestPermission() {
    return this.perm;
  }
  async getDirectoryHandle(name: string, o?: { create?: boolean }) {
    if (!this.dirs.has(name)) {
      if (!o?.create) throw new DOMException('not found', 'NotFoundError');
      this.dirs.set(name, new FakeDir(name, this.perm));
    }
    return this.dirs.get(name)!;
  }
  async getFileHandle(name: string) {
    return {
      createWritable: async () => {
        let data: string | Uint8Array = '';
        return { write: async (d: string | Uint8Array) => void (data = d), close: async () => void this.files.set(name, data) };
      },
    };
  }
}

// Real FileSystemDirectoryHandles survive IndexedDB's structured clone; this fake would lose its methods, so hand it back directly.
const useHandle = (root: FakeDir) =>
  vi.spyOn(db.handles, 'get').mockResolvedValue({ name: 'obsidian', handle: root as unknown as FileSystemDirectoryHandle } as never);

beforeEach(() => db.handles.clear());
afterEach(() => vi.restoreAllMocks());

describe('obsidianTarget', () => {
  it('writes nested files into the chosen vault folder', async () => {
    const root = new FakeDir('Vault/summit');
    useHandle(root);
    await obsidianTarget.push([
      { path: 'memory/facts.md', content: '# Facts', mime: 'text/markdown' },
      { path: 'resumes/a.pdf', content: new Uint8Array([1, 2]), mime: 'application/pdf' },
      { path: 'applications.csv', content: 'x', mime: 'text/csv' },
    ], []);
    expect(root.dirs.get('memory')!.files.get('facts.md')).toBe('# Facts');
    expect(root.dirs.get('resumes')!.files.get('a.pdf')).toEqual(new Uint8Array([1, 2]));
    expect(root.files.get('applications.csv')).toBe('x');
  });

  it('asks to reconnect instead of writing when Chrome needs the permission again', async () => {
    const root = new FakeDir('Vault/summit', 'prompt');
    useHandle(root);
    await expect(obsidianTarget.push([{ path: 'memory/facts.md', content: 'x', mime: 'text/markdown' }], [])).rejects.toBeInstanceOf(SyncReconnectError);
    expect(root.dirs.size + root.files.size).toBe(0);
    expect(await obsidianTarget.status()).toBe('needs_reconnect');
  });

  it('needs a folder first', async () => {
    expect(await obsidianTarget.status()).toBe('needs_reconnect');
  });
});
