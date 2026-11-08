// Obsidian: plain files in a folder of the user's vault, written through the File System Access API.
import { db } from '../storage/db';
import { sync as syncSettings } from '../storage/settings';
import { buildObsidianNotes } from './files';
import { SyncReconnectError, type SyncTarget } from './types';

type Handle = FileSystemDirectoryHandle & {
  queryPermission(o: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission(o: { mode: 'readwrite' }): Promise<PermissionState>;
};

async function handle(): Promise<Handle | null> {
  return ((await db.handles.get('obsidian'))?.handle as Handle | undefined) ?? null;
}

/** Opens the folder picker. Must be called from a click in an extension page. */
export async function pickObsidianFolder(): Promise<string> {
  const picker = (window as unknown as { showDirectoryPicker(o: object): Promise<Handle> }).showDirectoryPicker;
  const h = await picker({ mode: 'readwrite', id: 'summit-obsidian' });
  await db.handles.put({ name: 'obsidian', handle: h });
  const s = await syncSettings.getValue();
  await syncSettings.setValue({ ...s, obsidian: { enabled: true, folderName: h.name } });
  return h.name;
}

/** Chrome forgets folder access after restarts; this asks again. Must be called from a click. */
export async function reconnectObsidian(): Promise<boolean> {
  const h = await handle();
  return !!h && (await h.requestPermission({ mode: 'readwrite' })) === 'granted';
}

export const obsidianTarget: SyncTarget = {
  id: 'obsidian',
  async status() {
    const h = await handle();
    if (!h) return 'needs_reconnect';
    return (await h.queryPermission({ mode: 'readwrite' })) === 'granted' ? 'ok' : 'needs_reconnect';
  },
  async extraFiles() {
    return buildObsidianNotes(await db.applications.toArray(), await db.variants.toArray());
  },
  async push(changed) {
    const root = await handle();
    if (!root || (await root.queryPermission({ mode: 'readwrite' })) !== 'granted') {
      throw new SyncReconnectError('Chrome needs your permission again to write to your Obsidian folder.');
    }
    for (const f of changed) {
      const parts = f.path.split('/');
      const name = parts.pop()!;
      let dir: FileSystemDirectoryHandle = root;
      for (const p of parts) dir = await dir.getDirectoryHandle(p, { create: true });
      const file = await dir.getFileHandle(name, { create: true });
      const w = await file.createWritable();
      await w.write(f.content as FileSystemWriteChunkType);
      await w.close();
    }
  },
};
