import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { config } from '../../config';
import { sync as syncItem } from '../../lib/storage/settings';
import { connectDrive } from '../../lib/sync/drive';
import { listShareablePages, setupNotion } from '../../lib/sync/notion';
import { pickObsidianFolder, reconnectObsidian } from '../../lib/sync/obsidian';
import { runSync, syncStatus, type TargetStatus } from '../../lib/sync/queue';
import type { TargetId } from '../../lib/sync/types';
import { Banner } from '../components/Banner';
import { Button } from '../components/Button';
import { Field, Select } from '../components/Field';
import { longDate } from '../format';
import { useStorageItem } from '../hooks';

function StatusLine({ s }: { s?: TargetStatus }) {
  if (!s || s.state === 'off') return null;
  if (s.state === 'ok') return <Status dot="bg-ok">{s.lastSyncAt ? `Synced ${longDate(s.lastSyncAt)}` : 'Connected'}</Status>;
  if (s.state === 'needs_reconnect') return <Status dot="bg-warn">Needs reconnecting</Status>;
  return <Status dot="bg-error">Last sync failed: {s.lastError}</Status>;
}

/** Whiterock status pattern: the colour lives in the dot, the words stay readable ink. */
function Status({ dot, children }: { dot: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11.5px] text-ink">
      <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
      <span>{children}</span>
    </span>
  );
}

function Row({ title, children, status }: { title: string; children: React.ReactNode; status?: TargetStatus }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line bg-card p-2.5">
      <div className="flex items-center gap-2">
        <h3 className="flex-1 text-[13px] font-semibold">{title}</h3>
        <StatusLine s={status} />
      </div>
      {children}
    </div>
  );
}

// Drive signs in with chrome.identity.getAuthToken, which Firefox doesn't have.
const DRIVE_NOTE = import.meta.env.BROWSER === 'firefox'
  ? 'Drive sync works in Chrome only. In Firefox, use Notion, or Export all in Settings.'
  : config.googleClientId
    ? 'Files go into a "summit" folder. summit can only see files it created.'
    : "Drive sync isn't set up in this build.";
const canDrive = import.meta.env.BROWSER !== 'firefox' && !!config.googleClientId;

/** Connect Drive, Obsidian and Notion. Shared by setup and Settings. */
export function SyncSettings() {
  // Obsidian needs the File System Access API: Chrome and Edge have it, Firefox doesn't, Brave turns it off.
  const canPickFolder = 'showDirectoryPicker' in window;
  const [settings, setSettings] = useStorageItem(syncItem);
  const [status, setStatus] = useState<Partial<Record<TargetId, TargetStatus>>>({});
  const [error, setError] = useState<string | null>(null);
  const [notionToken, setNotionToken] = useState('');
  const [pages, setPages] = useState<{ id: string; title: string }[] | null>(null);
  const [parent, setParent] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(() => void syncStatus().then(setStatus), []);
  useEffect(refresh, [refresh, settings]);

  async function run(name: string, fn: () => Promise<unknown>) {
    setBusy(name);
    setError(null);
    try {
      await fn();
      await runSync();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
      refresh();
    }
  }

  if (!settings) return null;
  const turnOff = (id: TargetId) => setSettings({ ...settings, [id]: { ...settings[id], enabled: false } });

  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-[12.5px] text-muted">
        summit copies your memory, resumes and application log to the places you choose. It overwrites its own files there, so edits you make there are replaced.
      </p>
      <Row title="Google Drive" status={status.drive}>
        {settings.drive.enabled ? (
          <Button variant="link" onClick={() => void turnOff('drive')}>
            Turn off
          </Button>
        ) : (
          <Button variant="accent" busy={busy === 'drive'} disabled={!canDrive} onClick={() => run('drive', connectDrive)}>
            Connect Google Drive
          </Button>
        )}
        <span className="text-[11.5px] text-muted">{DRIVE_NOTE}</span>
      </Row>
      <Row title="Obsidian" status={status.obsidian}>
        {settings.obsidian.enabled && <span className="text-[12.5px]">Folder: {settings.obsidian.folderName}</span>}
        <div className="flex gap-2">
          <Button variant={settings.obsidian.enabled ? 'quiet' : 'accent'} busy={busy === 'obsidian'} disabled={!canPickFolder} onClick={() => run('obsidian', pickObsidianFolder)}>
            {settings.obsidian.enabled ? 'Choose another folder' : 'Choose a folder in your vault'}
          </Button>
          {status.obsidian?.state === 'needs_reconnect' && settings.obsidian.enabled && (
            <Button variant="accent" onClick={() => run('obsidian', reconnectObsidian)}>
              Reconnect folder
            </Button>
          )}
          {settings.obsidian.enabled && (
            <Button variant="link" onClick={() => void turnOff('obsidian')}>
              Turn off
            </Button>
          )}
        </div>
        <span className="text-[11.5px] text-muted">
          {canPickFolder ? 'Your browser asks you to allow the folder again after it restarts.' : "This browser can't give summit a folder to write to. Use Chrome, or Export all in Settings."}
        </span>
      </Row>
      <Row title="Notion" status={status.notion}>
        {settings.notion.enabled ? (
          <Button variant="link" onClick={() => void turnOff('notion')}>
            Turn off
          </Button>
        ) : (
          <>
            <ol className="list-decimal pl-4 text-[12px] text-muted">
              <li>
                Create an internal integration at{' '}
                <a className="text-brand-on-subtle" href="https://www.notion.so/profile/integrations" target="_blank" rel="noreferrer">
                  notion.so/profile/integrations
                </a>{' '}
                and copy its token.
              </li>
              <li>In Notion, open the page summit should use, choose ••• → Connections, and add your integration.</li>
            </ol>
            <Field label="Notion integration token" type="password" value={notionToken} onChange={(e) => setNotionToken(e.target.value)} autoComplete="off" />
            <Button busy={busy === 'pages'} disabled={!notionToken.trim()} onClick={() => run('pages', async () => setPages(await listShareablePages(notionToken.trim())))}>
              Find pages
            </Button>
            {pages && (
              <>
                <Select label="Put summit inside" value={parent} onChange={(e) => setParent(e.target.value)}>
                  <option value="">Choose a page</option>
                  {pages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </Select>
                <Button variant="accent" busy={busy === 'notion'} disabled={!parent} onClick={() => run('notion', () => setupNotion(notionToken.trim(), parent))}>
                  Connect Notion
                </Button>
              </>
            )}
          </>
        )}
      </Row>
      {error && <Banner tone="error">{error}</Banner>}
      {(settings.drive.enabled || settings.obsidian.enabled || settings.notion.enabled) && (
        <Button busy={busy === 'sync'} onClick={() => run('sync', async () => {})}>
          Sync now
        </Button>
      )}
    </div>
  );
}
