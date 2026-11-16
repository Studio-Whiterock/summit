import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { JobContext, JobStep } from '../../src/lib/types';

// ---- fake browser tabs, as summit's messaging module sees them ----
let active: { tabId: number; url: string } = { tabId: 1, url: 'https://job-boards.greenhouse.io/a/jobs/1' };
let tabListener: ((t: { tabId: number; url: string }) => void) | null = null;
const readDelays = new Map<string, Promise<void>>();
const messaging = {
  readActiveTab: vi.fn(async () => {
    const t = { ...active };
    await readDelays.get(t.url);
    if (!t.url.startsWith('https://')) return { notAPage: true as const, tabId: t.tabId, tabUrl: t.url };
    return { tabId: t.tabId, tabUrl: t.url, frameId: 0, url: t.url, site: 'greenhouse' as const, read: { text: 'posting '.repeat(100) }, fillable: true };
  }),
  sendToBackground: vi.fn(async () => null),
  onActiveJobChange: vi.fn((cb: (t: { tabId: number; url: string }) => void) => {
    tabListener = cb;
    return () => (tabListener = null);
  }),
  onWorkdayStep: vi.fn(() => () => {}),
  fillActiveTab: vi.fn(async () => ({ frameId: 3, reports: [{ index: 0, label: 'Email', status: 'filled' as const, value: 'j@x.io' }] })),
  replaceResumeInTab: vi.fn(async () => true),
  focusFieldInTab: vi.fn(),
  clearMarksInTab: vi.fn(),
  requestOriginPermission: vi.fn(),
};
vi.mock('../../src/lib/messaging', () => messaging);

// ---- fake job store with the real module's shape ----
const store = new Map<string, JobContext>();
const subs = new Map<string, Set<(c: JobContext | undefined) => void>>();
const emit = (k: string) => subs.get(k)?.forEach((cb) => cb(store.get(k)));
const NEXT: Partial<Record<JobStep, JobStep>> = { read: 'extracted', extracted: 'mapped', mapped: 'questions' };
const advanceGate = new Map<string, Promise<void>>();
const job = {
  openJob: vi.fn(async ({ url, site, read }: { url: string; site: 'greenhouse'; read: { text: string } }) => {
    const jobKey = `k:${url}`;
    const c = store.get(jobKey) ?? { jobKey, url, site, pageText: read.text, answered: [], step: 'read' as const, updatedAt: '' };
    store.set(jobKey, c);
    return c;
  }),
  advance: vi.fn(async (k: string) => {
    await advanceGate.get(k);
    const c = store.get(k)!;
    const next = NEXT[c.step];
    if (next) store.set(k, { ...c, step: next, questions: next === 'questions' ? [] : c.questions });
    emit(k);
    return store.get(k)!;
  }),
  subscribe: vi.fn((k: string, cb: (c: JobContext | undefined) => void) => {
    if (!subs.has(k)) subs.set(k, new Set());
    subs.get(k)!.add(cb);
    cb(store.get(k));
    return () => subs.get(k)!.delete(cb);
  }),
  saveFill: vi.fn(async (k: string, fill: JobContext['fill']) => {
    store.set(k, { ...store.get(k)!, fill });
    emit(k);
  }),
  write: vi.fn(async (k: string) => ({ variant: { id: 'v1', jobKey: k, status: 'approved', pdf: new Uint8Array([37]), fileBase: 'jane-doe-resume-a', markdown: '#' }, savedFacts: [] })),
  approve: vi.fn(async (k: string) => {
    store.set(k, { ...store.get(k)!, step: 'approved', variantId: 'v1' });
    emit(k);
    return { variant: { id: 'v1', jobKey: k, status: 'approved', pdf: new Uint8Array([37]), fileBase: 'jane-doe-resume-a', markdown: '#' }, application: {} };
  }),
  propagateCorrection: vi.fn(async () => []),
  pastePosting: vi.fn(),
  answerQuestion: vi.fn(),
  skipQuestions: vi.fn(),
  carryOver: vi.fn(),
};
vi.mock('../../src/lib/pipeline/job', () => job);
const freezeJob = vi.fn(async () => {});
vi.mock('../../src/lib/pipeline/freeze', () => ({ freezeJob }));

const { useJob } = await import('../../src/ui/job/useJob');
const { license } = await import('../../src/lib/storage/settings');

const A = 'https://job-boards.greenhouse.io/a/jobs/1';
const B = 'https://job-boards.greenhouse.io/b/jobs/2';
const keyOf = (url: string) => `k:${url}`;
const goTo = async (tabId: number, url: string) => {
  active = { tabId, url };
  await act(async () => tabListener?.({ tabId, url }));
};
const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
};

beforeEach(async () => {
  vi.clearAllMocks();
  store.clear();
  subs.clear();
  advanceGate.clear();
  readDelays.clear();
  active = { tabId: 1, url: A };
  await license.setValue({ key: 'k', instanceId: 'i', kind: 'paid', expiresAt: null, lastValidatedAt: new Date().toISOString(), status: 'active' });
});

describe('useJob', () => {
  it('analyzes the job the panel was opened on without being asked', async () => {
    const { result } = renderHook(() => useJob());
    await waitFor(() => expect(result.current.view?.ctx.step).toBe('questions'));
    expect(job.advance).toHaveBeenCalledWith(keyOf(A));
  });

  it('does not spend AI calls on postings it only follows; it waits for "Analyze this posting"', async () => {
    const { result } = renderHook(() => useJob());
    await waitFor(() => expect(result.current.view?.ctx.step).toBe('questions'));
    job.advance.mockClear();
    await goTo(2, B);
    await waitFor(() => expect(result.current.view?.ctx.jobKey).toBe(keyOf(B)));
    expect(result.current.view?.needsStart).toBe(true);
    expect(job.advance).not.toHaveBeenCalled();
    await act(async () => result.current.view!.actions.analyze!());
    await waitFor(() => expect(result.current.view?.ctx.step).toBe('questions'));
    expect(job.advance).toHaveBeenCalledWith(keyOf(B));
  });

  it('keeps going on another job while a step for the previous one is still running', async () => {
    store.set(keyOf(B), { jobKey: keyOf(B), url: B, site: 'greenhouse', pageText: 'x', answered: [], step: 'extracted', updatedAt: '' });
    const slowA = deferred();
    advanceGate.set(keyOf(A), slowA.promise);
    const { result } = renderHook(() => useJob());
    await waitFor(() => expect(job.advance).toHaveBeenCalledWith(keyOf(A)));
    await goTo(2, B);
    await waitFor(() => expect(result.current.view?.ctx.step).toBe('questions'));
    expect(result.current.view?.ctx.jobKey).toBe(keyOf(B));
    slowA.resolve();
  });

  it('comes back to the job after visiting a page summit cannot read', async () => {
    const { result } = renderHook(() => useJob());
    await waitFor(() => expect(result.current.view?.ctx.jobKey).toBe(keyOf(A)));
    await goTo(2, 'chrome://newtab/');
    await waitFor(() => expect(result.current.page.kind).toBe('notAPage'));
    await goTo(1, A);
    await waitFor(() => expect(result.current.view?.ctx.jobKey).toBe(keyOf(A)));
  });

  it('ignores a slow earlier read that finishes after a newer one', async () => {
    const slow = deferred();
    readDelays.set(A, slow.promise);
    const { result } = renderHook(() => useJob());
    await goTo(2, B);
    await waitFor(() => expect(result.current.view?.ctx.jobKey).toBe(keyOf(B)));
    await act(async () => slow.resolve());
    await new Promise((r) => setTimeout(r, 20));
    expect(result.current.view?.ctx.jobKey).toBe(keyOf(B));
  });

  it('freezes the previous job when the panel opens a different one', async () => {
    const { result } = renderHook(() => useJob());
    await waitFor(() => expect(result.current.view?.ctx.jobKey).toBe(keyOf(A)));
    await goTo(2, B);
    await waitFor(() => expect(result.current.view?.ctx.jobKey).toBe(keyOf(B)));
    expect(freezeJob).toHaveBeenCalledWith(keyOf(A));
  });

  it('remembers the filled form across a panel reopen, so a revision re-attaches the new PDF', async () => {
    const first = renderHook(() => useJob());
    await waitFor(() => expect(first.result.current.view?.ctx.step).toBe('questions'));
    await act(async () => first.result.current.view!.actions.approve());
    await waitFor(() => expect(first.result.current.view?.fill?.reports).toHaveLength(1));
    expect(job.saveFill).toHaveBeenCalledWith(keyOf(A), expect.objectContaining({ frameId: 3, tabId: 1 }));
    first.unmount();

    const second = renderHook(() => useJob());
    await waitFor(() => expect(second.result.current.view?.fill?.reports).toHaveLength(1));
    await act(async () => second.result.current.view!.actions.write('shorter summary'));
    await waitFor(() => expect(messaging.replaceResumeInTab).toHaveBeenCalledWith(1, 3, expect.any(Uint8Array), 'jane-doe-resume-a.pdf'));
  });
});
