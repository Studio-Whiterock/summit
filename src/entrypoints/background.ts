import * as lifecycle from '../lib/lifecycle';
import type { BackgroundMessage } from '../lib/messaging';
import { freezeAllApproved } from '../lib/pipeline/freeze';
import { runSync } from '../lib/sync/queue';

export default defineBackground(() => {
  if (import.meta.env.BROWSER === 'firefox') {
    // Firefox has no side panel API. The same page is its sidebar, and the toolbar button toggles it.
    const { sidebarAction } = browser as unknown as { sidebarAction: { toggle(): Promise<void> } };
    browser.action.onClicked.addListener(() => void sidebarAction.toggle());
  } else {
    browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  }

  // Tabs from the last session aren't tracked any more, so the jobs in them count as left.
  browser.runtime.onStartup.addListener(() => void freezeAllApproved());

  // Sync retries for destinations that failed or were offline. Obsidian never prompts from here; it waits for a click.
  browser.alarms.create('sync-retry', { periodInMinutes: 15 });
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === 'sync-retry') void runSync().catch(() => {});
  });

  browser.tabs.onUpdated.addListener((tabId, info) => {
    if (info.url) void lifecycle.tabUpdated(tabId, info.url);
  });
  browser.tabs.onRemoved.addListener((tabId) => void lifecycle.tabRemoved(tabId));
  browser.tabs.onCreated.addListener((tab) => void lifecycle.tabCreated(tab));

  browser.runtime.onMessage.addListener((raw, _sender, sendResponse) => {
    const msg = raw as BackgroundMessage;
    if (msg?.type === 'job-opened') lifecycle.jobOpened(msg.tabId, msg.jobKey).then(() => sendResponse(true));
    else if (msg?.type === 'carry-offer') lifecycle.carryOffer(msg.tabId, msg.url).then(sendResponse);
    else if (msg?.type === 'job-carried') lifecycle.jobCarried(msg.fromJobKey, msg.tabId, msg.newJobKey).then(() => sendResponse(true));
    else return false;
    return true;
  });
});
