// Google Drive with the drive.file scope: summit can only see the files it created, in a "summit" folder.
import { netFetch } from '../net';
import { db } from '../storage/db';
import { sync as syncSettings } from '../storage/settings';
import { SyncReconnectError, type SyncFile, type SyncTarget } from './types';

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER = 'application/vnd.google-apps.folder';
const ROOT = 'summit';

async function token(interactive = false): Promise<string> {
  let reason = '';
  try {
    const res = (await browser.identity.getAuthToken({ interactive })) as { token?: string } | string | undefined;
    const t = typeof res === 'string' ? res : res?.token;
    if (t) return t;
  } catch (e) {
    // Chrome's reason (a bad OAuth client id, a declined sign-in) makes this diagnosable. It never holds a token.
    reason = ` Chrome said: ${e instanceof Error ? e.message : String(e)}`;
  }
  throw new SyncReconnectError(`Sign in to Google Drive again in summit's settings.${reason}`);
}

/** Signs in (with Chrome's account picker) and turns Drive sync on. Call from a click. */
export async function connectDrive(): Promise<void> {
  await token(true);
  const s = await syncSettings.getValue();
  await syncSettings.setValue({ ...s, drive: { enabled: true } });
}

class DriveHttpError extends Error {
  constructor(readonly status: number) {
    super(`Google Drive returned ${status}.`);
  }
}

/** One authorized request; a 401 refreshes Chrome's cached token once. */
async function call(url: string, init: { method: string; headers?: Record<string, string>; body?: BodyInit }): Promise<unknown> {
  let t = await token();
  for (let attempt = 0; ; attempt++) {
    const res = await netFetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${t}` } });
    if (res.status === 401 && attempt === 0) {
      await browser.identity.removeCachedAuthToken({ token: t });
      t = await token();
      continue;
    }
    if (res.status === 401) throw new SyncReconnectError('Google Drive signed summit out. Connect Drive again.');
    if (!res.ok) throw new DriveHttpError(res.status);
    return res.json().catch(() => ({}));
  }
}

async function remoteId(path: string): Promise<string | undefined> {
  return (await db.syncState.get(['drive', path]))?.remoteId;
}

async function setRemoteId(path: string, id: string): Promise<void> {
  const row = await db.syncState.get(['drive', path]);
  await db.syncState.put({ hash: '', syncedAt: '', ...row, target: 'drive', path, remoteId: id });
}

async function ensureFolder(path: string): Promise<string> {
  const key = `__folder:${path}`;
  const known = await remoteId(key);
  if (known) return known;
  const slash = path.lastIndexOf('/');
  const parent = slash < 0 ? 'root' : await ensureFolder(path.slice(0, slash));
  const created = (await call(`${API}?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: path.slice(slash + 1), mimeType: FOLDER, parents: [parent] }),
  })) as { id: string };
  await setRemoteId(key, created.id);
  return created.id;
}

const folderOf = (f: SyncFile) => [ROOT, ...f.path.split('/').slice(0, -1)].join('/');

async function create(f: SyncFile): Promise<void> {
  const parent = await ensureFolder(folderOf(f));
  const boundary = `summit-${crypto.randomUUID()}`;
  const meta = JSON.stringify({ name: f.path.split('/').pop(), parents: [parent], mimeType: f.mime });
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n`,
    `--${boundary}\r\nContent-Type: ${f.mime}\r\n\r\n`,
    f.content as BlobPart,
    `\r\n--${boundary}--`,
  ]);
  const created = (await call(`${UPLOAD}?uploadType=multipart&fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  })) as { id: string };
  await setRemoteId(f.path, created.id);
}

async function upload(f: SyncFile): Promise<void> {
  const id = await remoteId(f.path);
  if (id) {
    try {
      await call(`${UPLOAD}/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': f.mime }, body: new Blob([f.content as BlobPart]) });
      return;
    } catch (e) {
      // The user deleted it in Drive: upload it again.
      if (!(e instanceof DriveHttpError && e.status === 404)) throw e;
    }
  }
  await create(f);
}

export const driveTarget: SyncTarget = {
  id: 'drive',
  async status() {
    try {
      await token();
      return 'ok';
    } catch {
      return 'needs_reconnect';
    }
  },
  async push(changed) {
    // Folders first, in the order files need them, then the files.
    for (const folder of [...new Set(changed.map(folderOf))]) await ensureFolder(folder);
    for (const f of changed) await upload(f);
  },
};
