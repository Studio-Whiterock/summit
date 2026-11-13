// Which tab holds which job, so the background can freeze a resume as "sent" when the user leaves the job (spec §7.3),
// and offer to carry a LinkedIn (or other unfillable) job over to the company's ATS tab (spec §5.3). State lives in storage.session
// because the service worker can restart at any time.
import { storage } from 'wxt/utils/storage';
import { canFill, detectSite, jobKeyFor } from './sites/detect';
import type { SiteId } from './types';

const CARRY_WINDOW_MS = 10 * 60_000;

interface State {
  tabs: Record<string, string>; // tabId → jobKey
  opened: Record<string, { fromJobKey: string; at: number }>; // new tabId → job of the tab that opened it
}

const stateItem = storage.defineItem<State>('session:lifecycle', { fallback: { tabs: {}, opened: {} } });

export function createLifecycle(deps: { freezeJob: (jobKey: string) => Promise<void>; now?: () => number }) {
  const now = deps.now ?? Date.now;

  async function update(fn: (s: State) => void): Promise<State> {
    const s = structuredClone(await stateItem.getValue());
    fn(s);
    await stateItem.setValue(s);
    return s;
  }

  async function leave(tabId: number, jobKey: string) {
    const s = await update((st) => {
      delete st.tabs[tabId];
    });
    if (!Object.values(s.tabs).includes(jobKey)) await deps.freezeJob(jobKey);
  }

  return {
    async jobOpened(tabId: number, jobKey: string) {
      await update((s) => {
        s.tabs[tabId] = jobKey;
      });
    },

    async tabUpdated(tabId: number, url: string) {
      const jobKey = (await stateItem.getValue()).tabs[tabId];
      if (!jobKey) return;
      let next: string;
      try {
        next = jobKeyFor(url, detectSite(url));
      } catch {
        next = '';
      }
      if (next !== jobKey) await leave(tabId, jobKey);
    },

    async tabRemoved(tabId: number) {
      const s = await stateItem.getValue();
      const jobKey = s.tabs[tabId];
      await update((st) => {
        delete st.opened[tabId];
      });
      if (jobKey) await leave(tabId, jobKey);
    },

    async tabCreated(tab: { id?: number; openerTabId?: number }) {
      if (tab.id === undefined || tab.openerTabId === undefined) return;
      const fromJobKey = (await stateItem.getValue()).tabs[tab.openerTabId];
      if (!fromJobKey) return;
      await update((s) => {
        s.opened[tab.id!] = { fromJobKey, at: now() };
      });
    },

    /** A job summit can't fill (LinkedIn, Indeed, a generic page such as my.greenhouse.io) whose tab opened this one, if it just landed on an ATS summit can fill. */
    async carryOffer(tabId: number, url: string): Promise<{ fromJobKey: string } | null> {
      const o = (await stateItem.getValue()).opened[tabId];
      if (!o || now() - o.at > CARRY_WINDOW_MS) return null;
      const fromSite = o.fromJobKey.split(':')[0] as SiteId;
      if (canFill(fromSite) || !canFill(detectSite(url))) return null;
      return { fromJobKey: o.fromJobKey };
    },

    /** The user accepted the carry-over: the job now lives in the new tab under its new key. */
    async jobCarried(fromJobKey: string, tabId: number, newJobKey: string) {
      await update((s) => {
        for (const [t, k] of Object.entries(s.tabs)) if (k === fromJobKey) delete s.tabs[t];
        s.tabs[tabId] = newJobKey;
        delete s.opened[tabId];
      });
    },
  };
}

export type Lifecycle = ReturnType<typeof createLifecycle>;
