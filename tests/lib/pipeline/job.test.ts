import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BaseResume, Evidence, GapQuestion, Posting } from '../../../src/lib/types';

const steps = {
  extractPosting: vi.fn(),
  mapEvidence: vi.fn(),
  generateQuestions: vi.fn(),
  answerToFact: vi.fn(),
};
const writer = { writeVariant: vi.fn(), extractFactsFromRequest: vi.fn() };
const requestSync = vi.fn();
vi.mock('../../../src/lib/pipeline/steps', () => steps);
vi.mock('../../../src/lib/pipeline/write', () => writer);
vi.mock('../../../src/lib/sync/queue', () => ({ requestSync }));

const { db } = await import('../../../src/lib/storage/db');
const { preferences, profile } = await import('../../../src/lib/storage/settings');
const { AiError } = await import('../../../src/lib/ai/errors');
const { putBaseResume } = await import('../../../src/lib/memory/baseResumes');
const { addFact, listFacts } = await import('../../../src/lib/memory/facts');

const loadJob = () => import('../../../src/lib/pipeline/job');

const URL_ = 'https://job-boards.greenhouse.io/acme/jobs/123';
const KEY = 'greenhouse:123';
const read = { title: 'Backend', company: 'Acme', text: 'x'.repeat(800), status: 'ok' as const };
const posting: Posting = { title: 'Backend Engineer', company: 'Acme', location: 'Berlin', language: 'de', requirements: [{ id: 'r1', tier: 'P1', text: 'Rust', keywords: ['Rust'] }] };
const evidence: Evidence[] = [{ requirementId: 'r1', status: 'gap', evidence: '', source: 'none' }];
const questions: GapQuestion[] = [
  { id: 'q1', topic: 'Rust', requirementId: 'r1', kind: 'gap', text: 'Have you used Rust?', options: [{ label: 'Side projects', fact: { kind: 'confirmed', text: 'Rust in side projects', topic: 'Rust' } }, { label: 'No', fact: { kind: 'never_claim', text: 'No Rust', topic: 'Rust' } }] },
  { id: 'q2', topic: 'Kafka', requirementId: 'r1', kind: 'gap', text: 'Kafka?', options: [] },
];
const base: BaseResume = { language: 'en', markdown: '# Jane', approved: true, updatedAt: '' };
const writeResult = (markdown = '# Jane Doe\n## Experience') => ({
  markdown,
  pdf: new Uint8Array([37, 80, 68, 70]),
  check: { pages: 1, overTarget: false, problems: [], text: 'Jane Doe' },
  flagged: ['inferred thing'],
  changes: ['Led with Rust'],
});

beforeEach(async () => {
  vi.resetModules();
  for (const f of [...Object.values(steps), ...Object.values(writer), requestSync]) f.mockReset();
  await Promise.all([db.jobs.clear(), db.variants.clear(), db.applications.clear(), db.facts.clear(), db.baseResumes.clear()]);
  await putBaseResume(base);
  await profile.setValue({ firstName: 'Jane', lastName: 'Doe', email: 'j@x.io', phone: '1', city: 'Berlin', country: 'Germany' });
  await preferences.setValue({ pageTarget: 1, paper: 'a4', slug: 'jane-doe' });
  steps.extractPosting.mockResolvedValue(posting);
  steps.mapEvidence.mockResolvedValue(evidence);
  steps.generateQuestions.mockResolvedValue(questions);
  writer.writeVariant.mockResolvedValue(writeResult());
  writer.extractFactsFromRequest.mockResolvedValue([]);
});

async function toQuestions() {
  const job = await loadJob();
  await job.openJob({ url: URL_, site: 'greenhouse', read });
  await job.advance(KEY);
  await job.advance(KEY);
  return job.advance(KEY);
}

describe('job pipeline persistence', () => {
  it('resumes after the panel reloads without redoing finished steps', async () => {
    const first = await loadJob();
    await first.openJob({ url: URL_, site: 'greenhouse', read });
    await first.advance(KEY);
    const mapped = await first.advance(KEY);
    expect(mapped.step).toBe('mapped');

    vi.resetModules();
    const reloaded = await loadJob();
    const reopened = await reloaded.openJob({ url: `${URL_}#app`, site: 'greenhouse', read });
    expect(reopened.step).toBe('mapped');
    const ctx = await reloaded.advance(KEY);
    expect(ctx.step).toBe('questions');
    expect(steps.extractPosting).toHaveBeenCalledTimes(1);
    expect(steps.mapEvidence).toHaveBeenCalledTimes(1);
  });

  it('keeps the step and records the error when the AI call fails', async () => {
    const job = await loadJob();
    await job.openJob({ url: URL_, site: 'greenhouse', read });
    await job.advance(KEY);
    steps.mapEvidence.mockRejectedValueOnce(new AiError('rate_limit', 'Slow down'));
    const ctx = await job.advance(KEY);
    expect(ctx.step).toBe('extracted');
    expect(ctx.error).toEqual({ step: 'extracted', kind: 'rate_limit', message: 'Slow down' });
    const retried = await job.advance(KEY);
    expect(retried.step).toBe('mapped');
    expect(retried.error).toBeUndefined();
  });

  it('refuses to analyze a page with too little text and asks for a paste instead', async () => {
    const job = await loadJob();
    await job.openJob({ url: URL_, site: 'greenhouse', read: { text: 'Sign in to see this job', status: 'too_short' } });
    const ctx = await job.advance(KEY);
    expect(ctx.error?.kind).toBe('too_short');
    expect(steps.extractPosting).not.toHaveBeenCalled();
    await job.pastePosting(KEY, 'Pasted posting text '.repeat(40));
    expect((await job.advance(KEY)).step).toBe('extracted');
  });

  it('accepts a short pasted posting that would be too short as page text', async () => {
    const job = await loadJob();
    await job.openJob({ url: URL_, site: 'greenhouse', read: { text: '', status: 'too_short' } });
    await job.pastePosting(KEY, 'Backend Engineer at Acme. Requirements: Go.');
    expect((await job.advance(KEY)).step).toBe('extracted');
  });

  it('stops with no_base_resume when there is no approved base resume', async () => {
    await db.baseResumes.clear();
    const job = await loadJob();
    await job.openJob({ url: URL_, site: 'greenhouse', read });
    await job.advance(KEY);
    expect((await job.advance(KEY)).error?.kind).toBe('no_base_resume');
  });

  it('clears an earlier error when the job is opened again, so it can continue', async () => {
    await db.baseResumes.clear();
    const job = await loadJob();
    await job.openJob({ url: URL_, site: 'greenhouse', read });
    await job.advance(KEY);
    await job.advance(KEY);
    await putBaseResume(base);
    const reopened = await job.openJob({ url: URL_, site: 'greenhouse', read });
    expect(reopened.error).toBeUndefined();
    expect((await job.advance(KEY)).step).toBe('mapped');
  });

  it('uses a re-read that found the posting after a too-short first read', async () => {
    const job = await loadJob();
    await job.openJob({ url: URL_, site: 'greenhouse', read: { text: 'Loading…', status: 'too_short' } });
    await job.advance(KEY);
    const reread = await job.openJob({ url: URL_, site: 'greenhouse', read });
    expect(reread.error).toBeUndefined();
    expect(reread.pageText).toBe(read.text);
  });
});

describe('questions', () => {
  it('saves the chosen option as a fact and never shows an answered question again', async () => {
    await toQuestions();
    const job = await loadJob();
    const { saved } = await job.answerQuestion(KEY, 'q1', { optionIndex: 0 });
    expect(saved).toMatchObject({ kind: 'confirmed', text: 'Rust in side projects', topic: 'Rust', origin: 'question' });

    vi.resetModules();
    const reloaded = await loadJob();
    expect(reloaded.openQuestions((await db.jobs.get(KEY))!).map((q) => q.id)).toEqual(['q2']);
  });

  it('turns free-text answers into facts through the model', async () => {
    await toQuestions();
    steps.answerToFact.mockResolvedValue({ kind: 'confirmed', text: 'About a year of Rust', topic: 'Rust' });
    const job = await loadJob();
    await job.answerQuestion(KEY, 'q1', { freeText: 'about a year, hobby' });
    expect(steps.answerToFact).toHaveBeenCalledWith(questions[0], 'about a year, hobby');
    expect((await listFacts()).map((f) => f.text)).toEqual(['About a year of Rust']);
  });

  it('skipping saves nothing', async () => {
    await toQuestions();
    const job = await loadJob();
    await job.answerQuestion(KEY, 'q1', 'skip');
    await job.skipQuestions(KEY);
    expect(await listFacts()).toEqual([]);
    expect(job.openQuestions((await db.jobs.get(KEY))!)).toEqual([]);
  });
});

describe('writing, approving and freezing', () => {
  it('bumps the version of one variant on revision and saves facts from the request first', async () => {
    await toQuestions();
    const job = await loadJob();
    const v1 = await job.write(KEY);
    writer.extractFactsFromRequest.mockResolvedValue([{ kind: 'correction', text: 'Was on the team, not the lead', role: 'Acme' }]);
    writer.writeVariant.mockResolvedValue(writeResult('# Jane Doe v2'));
    const v2 = await job.write(KEY, "I didn't lead that team");
    expect(v2.variant.id).toBe(v1.variant.id);
    expect(v2.variant.version).toBe(2);
    expect(v2.variant.markdown).toBe('# Jane Doe v2');
    expect(v2.savedFacts.map((f) => f.origin)).toEqual(['revision']);
    const lastInput = writer.writeVariant.mock.calls[1]![0];
    expect(lastInput.factsMd).toContain('Was on the team, not the lead');
    expect(lastInput.previous).toBe('# Jane Doe\n## Experience');
    expect(lastInput.request).toBe("I didn't lead that team");
  });

  it('names the variant after the person and company and records the review', async () => {
    await toQuestions();
    const job = await loadJob();
    const { variant } = await job.write(KEY);
    expect(variant.fileBase).toBe('jane-doe-resume-acme');
    expect(variant.language).toBe('en');
    const ctx = (await db.jobs.get(KEY))!;
    expect(ctx.step).toBe('written');
    expect(ctx.review).toMatchObject({ flagged: ['inferred thing'], changes: ['Led with Rust'], pages: 1, overTarget: false, fallbackLanguage: true });
  });

  it('creates one application on approval and updates it after a later revision', async () => {
    await toQuestions();
    const job = await loadJob();
    await job.write(KEY);
    const { application, variant } = await job.approve(KEY);
    expect(application).toMatchObject({ company: 'Acme', role: 'Backend Engineer', postingUrl: URL_, site: 'greenhouse', variantId: variant.id });
    expect(application.preparedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(requestSync).toHaveBeenCalledWith('approve');
    const revised = await job.write(KEY, 'shorter summary');
    expect(revised.variant.status).toBe('approved');
    await job.approve(KEY);
    expect(await db.applications.count()).toBe(1);
  });

  it('freezes an approved variant as sent', async () => {
    await toQuestions();
    const job = await loadJob();
    await job.write(KEY);
    await job.approve(KEY);
    await job.freezeJob(KEY);
    const ctx = (await db.jobs.get(KEY))!;
    expect((await db.variants.get(ctx.variantId!))!.status).toBe('sent');
  });

  it('starts a new variant instead of changing one that was already sent', async () => {
    await toQuestions();
    const job = await loadJob();
    const first = await job.write(KEY);
    await job.approve(KEY);
    await job.freezeJob(KEY);
    writer.writeVariant.mockResolvedValue(writeResult('# Jane Doe later'));
    const later = await job.write(KEY, 'one more change');
    expect(later.variant.id).not.toBe(first.variant.id);
    expect(later.variant.status).toBe('draft');
    expect(later.variant.fileBase).toBe('jane-doe-resume-acme-2');
    const sent = (await db.variants.get(first.variant.id))!;
    expect(sent.status).toBe('sent');
    expect(sent.markdown).toBe('# Jane Doe\n## Experience');
  });

  it('lists other unsent approved variants a correction could also fix', async () => {
    await toQuestions();
    const job = await loadJob();
    await job.write(KEY);
    await job.approve(KEY);
    await db.variants.bulkPut([
      { id: 'other', jobKey: 'lever:x', applicationId: null, language: 'en', markdown: '', pdf: null, version: 1, status: 'approved', fileBase: 'a', createdAt: '', updatedAt: '' },
      { id: 'sent', jobKey: 'lever:y', applicationId: null, language: 'en', markdown: '', pdf: null, version: 1, status: 'sent', fileBase: 'b', createdAt: '', updatedAt: '' },
    ]);
    const fact = await addFact({ kind: 'correction', text: 'x' }, 'revision');
    expect(await job.propagateCorrection(KEY, fact)).toEqual(['other']);
  });
});

describe('carry-over from LinkedIn', () => {
  it('moves the job and its resume to the company ATS page under the new key', async () => {
    const job = await loadJob();
    const li = 'https://www.linkedin.com/jobs/view/4437671367';
    await job.openJob({ url: li, site: 'linkedin', read });
    await job.advance('linkedin:4437671367');
    await job.advance('linkedin:4437671367');
    await job.advance('linkedin:4437671367');
    const { variant } = await job.write('linkedin:4437671367');

    const moved = await job.carryOver('linkedin:4437671367', 'https://job-boards.greenhouse.io/nebius/jobs/55', 'greenhouse');
    expect(moved).toMatchObject({ jobKey: 'greenhouse:55', site: 'greenhouse', url: 'https://job-boards.greenhouse.io/nebius/jobs/55', step: 'written', variantId: variant.id });
    expect(moved.posting).toEqual(posting);
    expect(await db.jobs.get('linkedin:4437671367')).toBeUndefined();
    expect((await db.variants.get(variant.id))!.jobKey).toBe('greenhouse:55');
  });
});

