// The analysis steps of the pipeline (spec §6.2 steps 1–3) and turning answers into ledger facts.
import { z } from 'zod';
import { callStructured } from '../ai/structured';
import type { BaseResume, Evidence, FactDraft, GapQuestion, Posting, SupportingDoc } from '../types';
import { buildSystemPrompt, sourcesBlock } from './prompts';
import { AnswerFactOut, EvidenceOut, FactDraftOut, PostingOut, QuestionsOut } from './schemas';

export const MAX_PAGE_CHARS = 60_000;
export const MAX_QUESTIONS = 5;

/** Model output (null role/topic) → FactDraft (absent role/topic). */
export function toFactDraft(f: z.infer<typeof FactDraftOut>): FactDraft {
  return { kind: f.kind, text: f.text, ...(f.role ? { role: f.role } : {}), ...(f.topic ? { topic: f.topic } : {}) };
}

const postingBlock = (p: Posting) =>
  `<posting title="${p.title}" company="${p.company}">\n${p.requirements.map((r) => `${r.id} [${r.tier}] ${r.text}`).join('\n')}\n</posting>`;

export async function extractPosting(pageText: string): Promise<Posting> {
  const { data } = await callStructured(PostingOut, 'posting', {
    system: buildSystemPrompt('analyze'),
    messages: [
      {
        role: 'user',
        content:
          'Read this job posting page. Give the job title, company, location and the language the posting is written in. ' +
          'List its requirements, each tiered P1 (must-have), P2 (strongly desired) or P3 (nice-to-have), with the exact keywords the posting uses. ' +
          `Ignore navigation, cookie banners and other page chrome.\n\n<page>\n${pageText.slice(0, MAX_PAGE_CHARS)}\n</page>`,
      },
    ],
  });
  return { ...data, language: data.language.toLowerCase().slice(0, 2), requirements: data.requirements.map((r, i) => ({ ...r, id: `r${i + 1}` })) };
}

export async function mapEvidence(posting: Posting, base: BaseResume, factsMd: string, docs: SupportingDoc[]): Promise<Evidence[]> {
  const { data } = await callStructured(EvidenceOut, 'evidence', {
    system: buildSystemPrompt('analyze'),
    messages: [
      {
        role: 'user',
        content:
          'For each requirement, find real evidence in the sources and mark it strong, partial or gap. ' +
          'Quote or closely paraphrase the evidence and say whether it came from the base resume or the facts ledger. ' +
          `Use "gap" with empty evidence when the sources don't show it.\n\n${postingBlock(posting)}\n\n${sourcesBlock(base, factsMd, docs)}`,
      },
    ],
  });
  const byId = new Map(data.items.map((e) => [e.requirementId, e]));
  return posting.requirements.map(
    (r) => byId.get(r.id) ?? { requirementId: r.id, status: 'gap' as const, evidence: '', source: 'none' as const },
  );
}

export async function generateQuestions(
  posting: Posting,
  evidence: Evidence[],
  factsMd: string,
  known: Set<string>,
): Promise<GapQuestion[]> {
  const { data } = await callStructured(QuestionsOut, 'questions', {
    system: buildSystemPrompt('analyze'),
    messages: [
      {
        role: 'user',
        content:
          'Ask the person short, specific questions that could close P1 and P2 gaps or partial matches, or confirm claims you would have to infer. ' +
          'Never ask about something the facts ledger already settles. Give each question one-tap answer options; ' +
          'each option carries the ledger fact to save if chosen (kind "confirmed", "never_claim" or "correction", in plain words, with the role if it belongs to one), or null for no fact. ' +
          `Ask at most ${MAX_QUESTIONS}, most important first.\n\n${postingBlock(posting)}\n\n<evidence>\n${evidence
            .map((e) => `${e.requirementId}: ${e.status}${e.evidence ? ` — ${e.evidence}` : ''}`)
            .join('\n')}\n</evidence>\n\n<facts_ledger>\n${factsMd}\n</facts_ledger>`,
      },
    ],
  });

  const tier = new Map(posting.requirements.map((r) => [r.id, r.tier]));
  const status = new Map(evidence.map((e) => [e.requirementId, e.status]));
  return data.questions
    .filter((q) => !known.has(q.topic.toLowerCase()))
    .filter((q) => {
      if (q.kind === 'inferred') return true;
      if (!q.requirementId) return false;
      return tier.get(q.requirementId) !== 'P3' && status.get(q.requirementId) !== 'strong';
    })
    .slice(0, MAX_QUESTIONS)
    .map((q, i) => ({
      id: `q${i + 1}`,
      topic: q.topic,
      requirementId: q.requirementId,
      kind: q.kind,
      text: q.text,
      options: q.options.map((o) => ({ label: o.label, fact: o.fact ? toFactDraft(o.fact) : null })),
    }));
}

export async function answerToFact(q: GapQuestion, freeText: string): Promise<FactDraft | null> {
  const { data } = await callStructured(AnswerFactOut, 'answer_fact', {
    system: buildSystemPrompt('analyze'),
    messages: [
      {
        role: 'user',
        content:
          'Turn the person\'s answer into one facts-ledger entry, in their words, without strengthening it. ' +
          'Use "never_claim" for things they say they have not done. Return null if the answer contains no usable fact.\n\n' +
          `<question>${q.text}</question>\n<answer>${freeText}</answer>`,
      },
    ],
  });
  return data.fact ? { ...toFactDraft(data.fact), topic: q.topic } : null;
}
