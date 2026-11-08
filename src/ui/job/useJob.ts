// Everything the job page does: follow the active tab, run the pipeline step by step, fill the form.
import { liveQuery } from 'dexie';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { config } from '../../config';
import { gate as gateFor, validate } from '../../lib/license/lemon';
import { pickBaseResume } from '../../lib/memory/baseResumes';
import {
  clearMarksInTab,
  fillActiveTab,
  focusFieldInTab,
  onActiveJobChange,
  onWorkdayStep,
  readActiveTab,
  replaceResumeInTab,
  requestOriginPermission,
  sendToBackground,
  type ActiveRead,
} from '../../lib/messaging';
import * as job from '../../lib/pipeline/job';
import { isReadOnly } from '../../lib/sites/detect';
import { db } from '../../lib/storage/db';
import { license as licenseItem } from '../../lib/storage/settings';
import type { JobContext, Variant } from '../../lib/types';
import { languageName } from '../format';
import { useStorageItem } from '../hooks';
import type { JobActions, JobViewProps } from './JobView';

type Tab = Extract<ActiveRead, { frameId: number }>;
export type PageState =
  | { kind: 'loading' }
  | { kind: 'notAPage' }
  | { kind: 'needsPermission'; origin: string }
  | { kind: 'carry'; tab: Tab; from: JobContext }
  | { kind: 'closed' }
  | { kind: 'job'; tab: Tab };

const fileName = (v: Variant) => `${v.fileBase}.pdf`;
const canFill = (t: Tab) => !isReadOnly(t.site) && t.site !== 'generic';

export function useJob() {
  const [page, setPage] = useState<PageState>({ kind: 'loading' });
  const [jobKey, setJobKey] = useState<string | null>(null);
  const [ctx, setCtx] = useState<JobContext | undefined>();
  const [variant, setVariant] = useState<Variant | undefined>();
  const [busy, setBusy] = useState<JobViewProps['busy']>(null);
  const [error, setError] = useState<string | null>(null);
  const [others, setOthers] = useState<string[]>([]);
  const [savedFacts, setSavedFacts] = useState<string[]>([]);
  const [workdayStep, setWorkdayStep] = useState(false);
  const [fallback, setFallback] = useState<{ missing: string; used: string } | null>(null);
  const [baseMarkdown, setBaseMarkdown] = useState<string | undefined>();
  const [tick, setTick] = useState(0);
  const [license, setLicense] = useStorageItem(licenseItem);
  const gate = useMemo(() => gateFor(license ?? null, new Date()), [license]);

  /** The tab the panel last looked at (the tab's own URL, not an embedded frame's). */
  const current = useRef<{ tabId: number; url: string } | null>(null);
  /** Only the newest load may change what the panel shows. */
  const loadSeq = useRef(0);
  /** The job shown before, so it can be frozen when the panel opens a different one (spec §7.3). */
  const previousKey = useRef<string | null>(null);
  /** Jobs the user asked summit to analyze. The job the panel was opened on counts; jobs only followed by switching tabs don't. */
  const started = useRef(new Set<string>());
  const openedOnFirstJob = useRef(false);
  /** Steps in flight, per job, so a slow step on one job never blocks another. */
  const inFlight = useRef(new Set<string>());

  const tab = page.kind === 'job' ? page.tab : null;
  const fill = ctx?.fill ?? null;

  const showJob = useCallback((t: Tab, c: JobContext) => {
    if (previousKey.current && previousKey.current !== c.jobKey) void job.freezeJob(previousKey.current);
    previousKey.current = c.jobKey;
    if (!openedOnFirstJob.current) {
      openedOnFirstJob.current = true;
      started.current.add(c.jobKey);
    }
    void sendToBackground({ type: 'job-opened', tabId: t.tabId, jobKey: c.jobKey }).catch(() => {});
    setJobKey(c.jobKey);
    setCtx(c);
    setPage({ kind: 'job', tab: t });
  }, []);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    const stale = () => seq !== loadSeq.current;
    setError(null);
    setWorkdayStep(false);
    setOthers([]);
    setSavedFacts([]);
    const r = await readActiveTab();
    if (stale()) return;
    if (r.tabId !== undefined) current.current = { tabId: r.tabId, url: r.tabUrl ?? '' };
    if ('notAPage' in r) return setPage({ kind: 'notAPage' });
    if ('needsPermission' in r) return setPage({ kind: 'needsPermission', origin: r.needsPermission });
    const offer = await sendToBackground<{ fromJobKey: string } | null>({ type: 'carry-offer', tabId: r.tabId, url: r.url }).catch(() => null);
    const from = offer ? await db.jobs.get(offer.fromJobKey) : undefined;
    if (stale()) return;
    if (from) return setPage({ kind: 'carry', tab: r, from });
    const opened = await job.openJob({ url: r.url, site: r.site, read: r.read });
    if (stale()) return;
    showJob(r, opened);
  }, [showJob]);

  useEffect(() => {
    const report = (e: unknown) => setError((e as Error).message);
    void load().catch(report);
    return onActiveJobChange(({ tabId, url }) => {
      const c = current.current;
      if (!c || c.tabId !== tabId || c.url !== url) void load().catch(report);
    });
  }, [load]);

  useEffect(() => (jobKey ? job.subscribe(jobKey, setCtx) : undefined), [jobKey]);

  useEffect(() => {
    if (!ctx?.variantId) return setVariant(undefined);
    const sub = liveQuery(() => db.variants.get(ctx.variantId!)).subscribe({ next: setVariant });
    return () => sub.unsubscribe();
  }, [ctx?.variantId]);

  useEffect(() => {
    if (!ctx?.posting) return setFallback(null);
    const lang = ctx.posting.language;
    void pickBaseResume(lang).then((p) => {
      setFallback(p?.fallback ? { missing: languageName(lang), used: languageName(p.resume.language) } : null);
      setBaseMarkdown(p?.resume.markdown);
    });
  }, [ctx?.posting]);

  useEffect(() => (tab ? onWorkdayStep((id) => id === tab.tabId && setWorkdayStep(true)) : undefined), [tab]);

  // Runs the analysis steps one after another; each finished step re-renders (through the subscription or the tick) and triggers the next.
  useEffect(() => {
    if (!ctx || !jobKey || ctx.jobKey !== jobKey || ctx.error || !gate.canTailor) return;
    if (ctx.step !== 'read' && ctx.step !== 'extracted' && ctx.step !== 'mapped') return;
    if (ctx.step === 'read' && !started.current.has(jobKey)) return;
    if (inFlight.current.has(jobKey)) return;
    inFlight.current.add(jobKey);
    void job.advance(jobKey).finally(() => {
      inFlight.current.delete(jobKey);
      setTick((t) => t + 1);
    });
  }, [ctx, jobKey, gate.canTailor, tick]);

  const run = useCallback(async (kind: JobViewProps['busy'], fn: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }, []);

  const doFill = useCallback(async (key: string, t: Tab, v: Variant) => {
    if (!v.pdf) return;
    setBusy('filling');
    const res = await fillActiveTab(t.tabId, v.pdf, fileName(v));
    await job.saveFill(key, { tabId: t.tabId, ...res });
    setWorkdayStep(false);
  }, []);

  const actions: JobActions = {
    advance: () => jobKey && void job.advance(jobKey),
    analyze: () => {
      if (!jobKey) return;
      started.current.add(jobKey);
      setTick((t) => t + 1);
    },
    paste: (text) =>
      jobKey &&
      void run(null, async () => {
        started.current.add(jobKey);
        await job.pastePosting(jobKey, text);
      }),
    answer: (id, a) => jobKey && void run('answering', async () => void (await job.answerQuestion(jobKey, id, a))),
    skipQuestions: () => jobKey && void job.skipQuestions(jobKey),
    write: (request) =>
      jobKey &&
      void run('writing', async () => {
        const res = await job.write(jobKey, request);
        setSavedFacts(res.savedFacts.map((f) => f.text));
        const ids = new Set<string>();
        for (const f of res.savedFacts.filter((x) => x.kind === 'correction')) for (const id of await job.propagateCorrection(jobKey, f)) ids.add(id);
        setOthers([...ids]);
        if (res.variant.status !== 'approved' || !res.variant.pdf || !tab || !canFill(tab)) return;
        // Each change re-attaches the new PDF to the form that was filled (spec §7.3).
        const replaced = fill ? await replaceResumeInTab(fill.tabId, fill.frameId, res.variant.pdf, fileName(res.variant)).catch(() => false) : false;
        // Some sites (Greenhouse) swap the file input for a file chip once a file is attached.
        if (!replaced) setError('The form still has the previous resume attached. Remove that file on the page, then choose Fill again to attach the new one.');
      }),
    approve: () =>
      jobKey &&
      void run('approving', async () => {
        const { variant: v } = await job.approve(jobKey);
        if (tab && canFill(tab)) await doFill(jobKey, tab, v);
      }),
    fillAgain: () => jobKey && tab && variant && void run('filling', () => doFill(jobKey, tab, variant)),
    focus: (i) => fill && void focusFieldInTab(fill.tabId, fill.frameId, i),
    download: () => {
      if (!variant?.pdf) return;
      const url = URL.createObjectURL(new Blob([variant.pdf as BlobPart], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName(variant);
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    },
    copyText: () => variant && void navigator.clipboard.writeText(variant.markdown),
    updateOthers: () =>
      void run('writing', async () => {
        for (const id of others) {
          const v = await db.variants.get(id);
          if (v && v.status === 'approved') await job.write(v.jobKey);
        }
        setOthers([]);
      }),
    dismissOthers: () => setOthers([]),
    buy: config.buyUrl ? () => void window.open(config.buyUrl, '_blank', 'noreferrer') : undefined,
    recheck: () => license && void run(null, async () => setLicense(await validate(license))),
    closeJob: () =>
      jobKey &&
      void run(null, async () => {
        await job.freezeJob(jobKey);
        if (tab) await clearMarksInTab(tab.tabId);
        previousKey.current = null;
        setJobKey(null);
        setCtx(undefined);
        setPage({ kind: 'closed' });
      }),
    openSettings: () => void browser.tabs.create({ url: browser.runtime.getURL('/app.html?tab=settings') }),
  };

  const allowSite = async (origin: string) => {
    if (await requestOriginPermission(origin)) await load();
  };

  const acceptCarry = async (t: Tab, from: JobContext) => {
    const moved = await job.carryOver(from.jobKey, t.url, t.site);
    await sendToBackground({ type: 'job-carried', fromJobKey: from.jobKey, tabId: t.tabId, newJobKey: moved.jobKey }).catch(() => {});
    previousKey.current = moved.jobKey;
    started.current.add(moved.jobKey);
    showJob(t, moved);
  };

  const declineCarry = async (t: Tab) => showJob(t, await job.openJob({ url: t.url, site: t.site, read: t.read }));

  const needsStart = !!ctx && !!jobKey && ctx.step === 'read' && !ctx.error && !started.current.has(jobKey);

  return {
    page,
    view:
      ctx && page.kind === 'job'
        ? { ctx, variant, gate, actions, busy, error, fill, fallback, baseMarkdown, othersToUpdate: others.length, savedFacts, workdayStep, needsStart }
        : null,
    error,
    reload: load,
    allowSite,
    acceptCarry,
    declineCarry: (t: Tab) => void declineCarry(t),
    openSettings: actions.openSettings!,
  };
}
