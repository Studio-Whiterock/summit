import { revalidateIfDue } from '../lib/license/lemon';
import { createLifecycle } from '../lib/lifecycle';
import type { BackgroundMessage } from '../lib/messaging';
import { freezeAllApproved, freezeJob } from '../lib/pipeline/freeze';
import { runSync } from '../lib/sync/queue';

export default defineBackground(() => {
  browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

  const lifecycle = createLifecycle({ freezeJob });

  // Tabs from the last session aren't tracked any more, so the jobs in them count as left.
  browser.runtime.onStartup.addListener(() => void freezeAllApproved());

  // The license is re-validated every 7 days; a daily alarm checks whether that's due.
  browser.alarms.create('license-check', { periodInMinutes: 24 * 60, delayInMinutes: 1 });
  // Sync retries for destinations that failed or were offline. Obsidian never prompts from here; it waits for a click.
  browser.alarms.create('sync-retry', { periodInMinutes: 15 });
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === 'license-check') void revalidateIfDue(new Date());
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
