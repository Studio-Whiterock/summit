// How the side panel talks to the open job page (script injection) and to the background (runtime messages).
// Only posting text, the profile and the resume PDF cross into the page; API keys never do.
import { canFill, detectSite } from './sites/detect';
import type { ReadResult } from './sites/readers';
import { profile as profileItem } from './storage/settings';
import type { FieldReport } from './fill/types';
import type { SiteId } from './types';

export type BackgroundMessage =
  | { type: 'job-opened'; tabId: number; jobKey: string }
  | { type: 'carry-offer'; tabId: number; url: string }
  | { type: 'job-carried'; fromJobKey: string; tabId: number; newJobKey: string };

export type PageMessage = { type: 'workday-step' };

export function sendToBackground<T = unknown>(msg: BackgroundMessage): Promise<T> {
  return browser.runtime.sendMessage(msg) as Promise<T>;
}

/**
 * tabUrl is the tab's own address; url and site belong to the frame the posting was read from (e.g. an embedded board).
 * fillable: some frame is on a site summit fills, e.g. a Greenhouse form embedded in a company careers page (spec §5.3).
 */
export type ActiveRead =
  | { tabId: number; tabUrl: string; frameId: number; url: string; site: SiteId; read: ReadResult; fillable: boolean }
  | { needsPermission: string; tabId: number; tabUrl: string }
  | { notAPage: true; tabId?: number; tabUrl?: string };

async function activeTab() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab;
}

interface FrameResult<T> {
  frameId: number;
  result?: T;
}

export async function readActiveTab(): Promise<ActiveRead> {
  const tab = await activeTab();
  if (!tab?.id || !tab.url || !/^https?:/.test(tab.url)) return { notAPage: true, ...(tab?.id !== undefined ? { tabId: tab.id, tabUrl: tab.url ?? '' } : {}) };
  const where = { tabId: tab.id, tabUrl: tab.url };
  let results: FrameResult<{ url: string; site: SiteId; read: ReadResult }>[];
  try {
    results = (await browser.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: ['/reader.js'] })) as typeof results;
  } catch {
    return { needsPermission: new URL(tab.url).origin, ...where };
  }
  const best = results
    .filter((r) => r.result?.read)
    .sort((a, b) => b.result!.read.text.length - a.result!.read.text.length)[0];
  const fillable = results.some((r) => r.result && canFill(r.result.site));
  if (!best?.result) {
    const site = detectSite(tab.url);
    return { ...where, frameId: 0, url: tab.url, site, read: { text: '', status: 'too_short' }, fillable: fillable || canFill(site) };
  }
  return { ...where, frameId: best.frameId, url: best.result.url, site: best.result.site, read: best.result.read, fillable };
}

/** Must be called from a click handler: Chrome only shows the permission prompt for a user gesture. */
export function requestOriginPermission(origin: string): Promise<boolean> {
  return browser.permissions.request({ origins: [`${origin}/*`] });
}

type FillerMethod = 'count' | 'fill' | 'replace' | 'focus' | 'clear';
type Outcome<T> = { ok: true; value: T } | { ok: false; error: string };

async function callFiller<T>(tabId: number, frameIds: number[] | 'all', method: FillerMethod, args: unknown[] = []): Promise<FrameResult<T>[]> {
  const target = frameIds === 'all' ? { tabId, allFrames: true } : { tabId, frameIds };
  return (await browser.scripting.executeScript({
    target,
    func: (m: string, a: unknown[]) => (globalThis as unknown as { __summitFiller: Record<string, (...x: unknown[]) => unknown> }).__summitFiller?.[m]?.(...a),
    args: [method, args],
  })) as FrameResult<T>[];
}

function unwrap<T>(r: FrameResult<Outcome<T>> | undefined): T {
  if (!r?.result) throw new Error('summit lost contact with the page. Reload it and try again.');
  if (!r.result.ok) throw new Error(r.result.error);
  return r.result.value;
}

export async function fillActiveTab(tabId: number, pdf: Uint8Array, fileName: string): Promise<{ frameId: number; reports: FieldReport[] }> {
  await browser.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['/filler.js'] });
  const counts = await callFiller<number>(tabId, 'all', 'count');
  const best = counts.filter((c) => (c.result ?? 0) > 0).sort((a, b) => b.result! - a.result!)[0];
  if (!best) throw new Error("summit couldn't find the application form on this page. Open the application and try again.");
  const person = await profileItem.getValue();
  if (!person) throw new Error('Fill in your profile in summit first.');
  const [res] = await callFiller<Outcome<FieldReport[]>>(tabId, [best.frameId], 'fill', [person, Array.from(pdf), fileName]);
  return { frameId: best.frameId, reports: unwrap(res) };
}

export async function replaceResumeInTab(tabId: number, frameId: number, pdf: Uint8Array, fileName: string): Promise<boolean> {
  const [res] = await callFiller<Outcome<boolean>>(tabId, [frameId], 'replace', [Array.from(pdf), fileName]);
  return unwrap(res);
}

export async function focusFieldInTab(tabId: number, frameId: number, index: number): Promise<void> {
  await callFiller(tabId, [frameId], 'focus', [index]);
}

export async function clearMarksInTab(tabId: number): Promise<void> {
  await callFiller(tabId, 'all', 'clear').catch(() => {});
}

/** Calls back with the tab the user is looking at, in the panel's own window, whenever it changes or finishes loading. */
export function onActiveJobChange(cb: (tab: { tabId: number; url: string }) => void): () => void {
  const windowId = browser.windows.getCurrent().then((w) => w.id).catch(() => undefined);
  const mine = async (id: number | undefined) => {
    const own = await windowId;
    return own === undefined || id === undefined || id === own;
  };
  const activated = async ({ tabId, windowId: w }: { tabId: number; windowId?: number }) => {
    if (!(await mine(w))) return;
    const t = await browser.tabs.get(tabId);
    cb({ tabId, url: t.url ?? '' });
  };
  const updated = async (tabId: number, info: { url?: string; status?: string }, t: { active?: boolean; url?: string; windowId?: number }) => {
    if (t.active && t.url && (info.url || info.status === 'complete') && (await mine(t.windowId))) cb({ tabId, url: t.url });
  };
  browser.tabs.onActivated.addListener(activated);
  browser.tabs.onUpdated.addListener(updated);
  return () => {
    browser.tabs.onActivated.removeListener(activated);
    browser.tabs.onUpdated.removeListener(updated);
  };
}

export function onWorkdayStep(cb: (tabId: number) => void): () => void {
  const listener = (msg: unknown, sender: { tab?: { id?: number } }) => {
    if ((msg as PageMessage)?.type === 'workday-step' && sender.tab?.id !== undefined) cb(sender.tab.id);
  };
  browser.runtime.onMessage.addListener(listener);
  return () => browser.runtime.onMessage.removeListener(listener);
}
