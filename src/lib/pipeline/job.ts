// One job from reading the posting to an approved resume, persisted after every step (spec §5.2, §7.3).
import { liveQuery } from 'dexie';
import { today } from '../dates';
import { pickBaseResume } from '../memory/baseResumes';
import { addFact, knownTopics, ledgerMd as currentFactsMd } from '../memory/facts';
import { defaultPageTarget, slugify, variantFileBase } from '../resume/naming';
import { parseResume } from '../resume/parse';
import { jobKeyFor } from '../sites/detect';
import { MIN_TEXT, type ReadResult } from '../sites/readers';
import { db } from '../storage/db';
import { preferences, profile as profileItem } from '../storage/settings';
import { requestSync } from '../sync/queue';
import type { Application, FactEntry, GapQuestion, JobContext, JobStep, SiteId, Variant } from '../types';
import { answerToFact, extractPosting, generateQuestions, mapEvidence } from './steps';
export { freezeJob } from './freeze';
import { extractFactsFromRequest, writeVariant } from './write';

export class JobError extends Error {
  constructor(
    readonly kind: string,
    message: string,
  ) {
    super(message);
    this.name = 'JobError';
  }
}

const now = () => new Date().toISOString();
const MIN_PASTED = 30;

async function load(jobKey: string): Promise<JobContext> {
  const ctx = await db.jobs.get(jobKey);
  if (!ctx) throw new JobError('no_job', 'This job is no longer open in summit.');
  return ctx;
}

async function save(ctx: JobContext): Promise<JobContext> {
  const next = { ...ctx, updatedAt: now() };
  await db.jobs.put(next);
  return next;
}

export { ledgerMd as currentFactsMd } from '../memory/facts';

export async function openJob(r: { url: string; site: SiteId; read: ReadResult }): Promise<JobContext> {
  const jobKey = jobKeyFor(r.url, r.site);
  const existing = await db.jobs.get(jobKey);
  if (existing) {
    // A re-read only replaces the text while nothing has been extracted from it yet (and never a pasted posting).
    const reread = existing.step === 'read' && !existing.pasted && r.read.text.length > existing.pageText.length;
    // Opening the job again is a fresh attempt: an earlier error (no base resume yet, page still loading) is cleared.
    const { error: _old, ...rest } = existing;
    return save({ ...rest, url: r.url, pageText: reread ? r.read.text : existing.pageText });
  }
  return save({ jobKey, url: r.url, site: r.site, pageText: r.read.text, answered: [], step: 'read', updatedAt: now() });
}

export async function pastePosting(jobKey: string, text: string): Promise<JobContext> {
  const ctx = await load(jobKey);
  return save({ jobKey, url: ctx.url, site: ctx.site, pageText: text, pasted: true, answered: [], step: 'read', updatedAt: now() });
}

const NEXT: Partial<Record<JobStep, JobStep>> = { read: 'extracted', extracted: 'mapped', mapped: 'questions' };

/** Runs the next analysis step. On failure the step stays where it was and the error is recorded for a retry. */
export async function advance(jobKey: string): Promise<JobContext> {
  const ctx = await load(jobKey);
  const next = NEXT[ctx.step];
  if (!next) return ctx;
  try {
    const { error: _cleared, ...clean } = ctx;
    if (ctx.step === 'read') {
      if (ctx.pageText.trim().length < (ctx.pasted ? MIN_PASTED : MIN_TEXT)) {
        throw new JobError('too_short', "summit couldn't find a job posting on this page. Paste the posting text instead.");
      }
      return save({ ...clean, posting: await extractPosting(ctx.pageText), step: next });
    }
    const posting = ctx.posting!;
    const picked = await pickBaseResume(posting.language);
    if (!picked) throw new JobError('no_base_resume', 'You have no approved base resume yet. Add one in Memory (Settings link above), then try again.');
    if (ctx.step === 'extracted') {
      const docs = await db.supportingDocs.toArray();
      return save({ ...clean, evidence: await mapEvidence(posting, picked.resume, await currentFactsMd(), docs), step: next });
    }
    const questions = await generateQuestions(posting, ctx.evidence!, await currentFactsMd(), await knownTopics());
    return save({ ...clean, questions, step: next });
  } catch (e) {
    const err = e as { kind?: string; message?: string };
    return save({ ...ctx, error: { step: ctx.step, kind: err.kind ?? 'other', message: err.message ?? String(e) } });
  }
}

export function openQuestions(ctx: JobContext): GapQuestion[] {
  return (ctx.questions ?? []).filter((q) => !ctx.answered.includes(q.id));
}

export async function answerQuestion(
  jobKey: string,
  questionId: string,
  answer: { optionIndex: number } | { freeText: string } | 'skip',
): Promise<{ ctx: JobContext; saved: FactEntry | null }> {
  const ctx = await load(jobKey);
  const q = ctx.questions?.find((x) => x.id === questionId);
  if (!q) throw new JobError('no_question', 'That question is no longer open.');
  let draft = null;
  if (answer !== 'skip') draft = 'optionIndex' in answer ? (q.options[answer.optionIndex]?.fact ?? null) : await answerToFact(q, answer.freeText);
  const saved = draft ? await addFact({ ...draft, topic: q.topic }, 'question') : null;
  const next = await save({ ...ctx, answered: [...new Set([...ctx.answered, questionId])] });
  return { ctx: next, saved };
}

export async function skipQuestions(jobKey: string): Promise<JobContext> {
  const ctx = await load(jobKey);
  return save({ ...ctx, answered: (ctx.questions ?? []).map((q) => q.id) });
}

export async function write(jobKey: string, request?: string): Promise<{ variant: Variant; savedFacts: FactEntry[] }> {
  const ctx = await load(jobKey);
  if (!ctx.posting || !ctx.evidence) throw new JobError('not_ready', 'summit has not finished reading this posting yet.');
  const picked = await pickBaseResume(ctx.posting.language);
  if (!picked) throw new JobError('no_base_resume', 'Add and approve a base resume in summit first.');
  const prefs = await preferences.getValue();
  const person = await profileItem.getValue();
  if (!person) throw new JobError('no_profile', 'Fill in your profile in summit first.');
  const existing = ctx.variantId ? await db.variants.get(ctx.variantId) : undefined;

  const savedFacts: FactEntry[] = [];
  if (request) {
    for (const f of await extractFactsFromRequest(request, existing?.markdown ?? '')) savedFacts.push(await addFact(f, 'revision'));
  }

  const result = await writeVariant({
    posting: ctx.posting,
    evidence: ctx.evidence,
    base: picked.resume,
    factsMd: await currentFactsMd(),
    docs: await db.supportingDocs.toArray(),
    profile: person,
    prefs,
    ...(request !== undefined ? { request, previous: existing?.markdown ?? '' } : {}),
  });

  let variant: Variant;
  // A sent resume is frozen: changes after that start a new variant.
  if (existing && existing.status !== 'sent') {
    variant = { ...existing, markdown: result.markdown, pdf: result.pdf, version: existing.version + 1, updatedAt: now() };
  } else {
    const taken = new Set((await db.variants.toArray()).map((v) => v.fileBase));
    const slug = prefs.slug || slugify(`${person.firstName} ${person.lastName}`);
    variant = {
      id: crypto.randomUUID(),
      jobKey,
      applicationId: null,
      language: picked.resume.language,
      markdown: result.markdown,
      pdf: result.pdf,
      version: 1,
      status: 'draft',
      fileBase: variantFileBase(slug, ctx.posting.company, taken),
      createdAt: now(),
      updatedAt: now(),
    };
  }
  await db.variants.put(variant);
  if (variant.status === 'approved') requestSync('revision');

  const pageTarget = prefs.pageTarget === 'auto' ? defaultPageTarget(parseResume(picked.resume.markdown), new Date()) : prefs.pageTarget;
  await save({
    ...ctx,
    variantId: variant.id,
    step: ctx.step === 'approved' && variant.status === 'approved' ? 'approved' : 'written',
    review: {
      flagged: result.flagged,
      changes: result.changes,
      pages: result.check.pages,
      pageTarget,
      overTarget: result.check.overTarget,
      problems: result.check.problems,
      atsText: result.check.text,
      fallbackLanguage: picked.fallback,
    },
  });
  return { variant, savedFacts };
}

export async function approve(jobKey: string): Promise<{ variant: Variant; application: Application }> {
  const ctx = await load(jobKey);
  const v = ctx.variantId ? await db.variants.get(ctx.variantId) : undefined;
  if (!v || !ctx.posting) throw new JobError('not_ready', 'There is no resume to approve yet.');
  const application: Application = {
    id: v.applicationId ?? crypto.randomUUID(),
    company: ctx.posting.company,
    role: ctx.posting.title,
    preparedAt: today(),
    postingUrl: ctx.url,
    site: ctx.site,
    variantId: v.id,
  };
  const variant: Variant = { ...v, status: v.status === 'sent' ? 'sent' : 'approved', applicationId: application.id, updatedAt: now() };
  await db.transaction('rw', db.variants, db.applications, async () => {
    await db.variants.put(variant);
    await db.applications.put(application);
  });
  await save({ ...ctx, step: 'approved' });
  requestSync('approve');
  return { variant, application };
}

/** Other approved-but-unsent resumes a new correction could also fix; the UI asks before rewriting them. */
export async function propagateCorrection(jobKey: string, _fact: FactEntry): Promise<string[]> {
  const approved = await db.variants.where('status').equals('approved').toArray();
  return approved.filter((v) => v.jobKey !== jobKey).map((v) => v.id);
}

export async function saveFill(jobKey: string, fill: JobContext['fill']): Promise<void> {
  const ctx = await load(jobKey);
  await save({ ...ctx, fill });
}

/** The user followed "Apply on company website": the job continues on the ATS page under that page's key. */
export async function carryOver(fromJobKey: string, url: string, site: SiteId): Promise<JobContext> {
  const ctx = await load(fromJobKey);
  const jobKey = jobKeyFor(url, site);
  const moved: JobContext = { ...ctx, jobKey, url, site, updatedAt: now() };
  await db.transaction('rw', db.jobs, db.variants, async () => {
    await db.jobs.delete(fromJobKey);
    await db.jobs.put(moved);
    if (ctx.variantId) await db.variants.update(ctx.variantId, { jobKey });
  });
  return moved;
}

export function subscribe(jobKey: string, cb: (ctx: JobContext | undefined) => void): () => void {
  const sub = liveQuery(() => db.jobs.get(jobKey)).subscribe({ next: cb });
  return () => sub.unsubscribe();
}
