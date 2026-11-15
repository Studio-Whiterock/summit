// Writing, checking and trimming a tailored resume (spec §6.2 steps 4–7) and the base-resume bootstrap.
import { callStructured } from '../ai/structured';
import { checkResumePdf, type PdfCheck } from '../resume/check';
import { defaultPageTarget } from '../resume/naming';
import { parseResume } from '../resume/parse';
import { renderResumePdf } from '../resume/pdf';
import { skill } from '../skill';
import type { BaseResume, Evidence, FactDraft, Posting, Preferences, Profile, SupportingDoc } from '../types';
import { buildSystemPrompt, sourcesBlock } from './prompts';
import { BaseResumeOut, ClaimCheckOut, FactsOut, TrimOut, VariantOut } from './schemas';
import { toFactDraft } from './steps';

export const MAX_TRIM_ROUNDS = 2;

export interface WriteInput {
  posting: Posting;
  evidence: Evidence[];
  base: BaseResume;
  factsMd: string;
  docs: SupportingDoc[];
  profile: Profile;
  prefs: Preferences;
  request?: string;
  previous?: string;
}

export interface WriteResult {
  markdown: string;
  pdf: Uint8Array;
  check: PdfCheck;
  pageTarget: 1 | 2;
  flagged: string[];
  changes: string[];
}

/** Models sometimes wrap the Markdown in a code fence; the resume format never contains one. */
function unfence(md: string): string {
  const m = md.trim().match(/^```[a-z]*\n([\s\S]*?)\n```$/i);
  return (m ? m[1]! : md).trim();
}

function coverage(posting: Posting, evidence: Evidence[]): string {
  const ev = new Map(evidence.map((e) => [e.requirementId, e]));
  const lines = posting.requirements.map((r) => {
    const e = ev.get(r.id);
    return `${r.id} [${r.tier}] ${r.text} (keywords: ${r.keywords.join(', ')}) → ${e?.status ?? 'gap'}${e?.evidence ? `: ${e.evidence}` : ''}`;
  });
  return `<posting title="${posting.title}" company="${posting.company}" location="${posting.location}">\n${lines.join('\n')}\n</posting>`;
}

function contactNote(profile: Profile, prefs: Preferences): string {
  if (prefs.contactLine) return `Use this contact line exactly: ${prefs.contactLine}`;
  const links = [profile.email, profile.linkedin, profile.github, profile.portfolio, `${profile.city}, ${profile.country}`].filter(Boolean);
  return `Contact details on file: ${links.join(' | ')}. Keep the base resume's contact line unless it is missing details.`;
}

export async function writeVariant(input: WriteInput): Promise<WriteResult> {
  const { posting, evidence, base, factsMd, docs, profile, prefs, request, previous } = input;
  const revising = request !== undefined;
  const sources = sourcesBlock(base, factsMd, docs);

  const draft = await callStructured(VariantOut, 'variant', {
    system: buildSystemPrompt(revising ? 'revise' : 'write'),
    messages: [
      {
        role: 'user',
        content: [
          revising
            ? 'Revise the current tailored resume below following the change request. Keep everything else as it is.'
            : 'Write the tailored resume variant for this posting, starting from the base resume and applying every facts-ledger entry.',
          `Write the resume in the language of the base resume: ${base.language}. Never translate.`,
          contactNote(profile, prefs),
          coverage(posting, evidence),
          sources,
          ...(revising ? [`<current_variant>\n${previous ?? ''}\n</current_variant>`, `<change_request>\n${request}\n</change_request>`] : []),
        ].join('\n\n'),
      },
    ],
  });

  const checked = await callStructured(ClaimCheckOut, 'claim_check', {
    system: buildSystemPrompt('check'),
    messages: [
      {
        role: 'user',
        content:
          'Check every bullet, skill and summary claim in this tailored resume against the sources. ' +
          'Remove anything the sources do not support, undo any strengthening, and list what you removed. ' +
          'List reasonable inferences you kept as flagged so the person can confirm them. Return the full corrected Markdown.\n\n' +
          `<tailored_resume>\n${unfence(draft.data.markdown)}\n</tailored_resume>\n\n${sources}`,
      },
    ],
  });

  const pageTarget = prefs.pageTarget === 'auto' ? defaultPageTarget(parseResume(base.markdown), new Date()) : prefs.pageTarget;
  let markdown = unfence(checked.data.markdown);
  let doc = parseResume(markdown);
  let pdf = await renderResumePdf(doc, { paper: prefs.paper });
  let check = await checkResumePdf(doc, pdf, pageTarget);

  for (let round = 0; round < MAX_TRIM_ROUNDS && check.overTarget; round++) {
    const trimmed = await callStructured(TrimOut, 'trim', {
      system: buildSystemPrompt('revise'),
      messages: [
        {
          role: 'user',
          content:
            `This resume renders to ${check.pages} pages; the target is ${pageTarget}. Trim it to fit without adding anything new. ` +
            `Follow this order:\n\n${skill.trimOrder}\n\nReturn the full Markdown.\n\n<tailored_resume>\n${markdown}\n</tailored_resume>`,
        },
      ],
    });
    markdown = unfence(trimmed.data.markdown);
    doc = parseResume(markdown);
    pdf = await renderResumePdf(doc, { paper: prefs.paper });
    check = await checkResumePdf(doc, pdf, pageTarget);
  }

  return {
    markdown,
    pdf,
    check,
    pageTarget,
    flagged: checked.data.flagged,
    changes: [...draft.data.changes, ...checked.data.removed.map((r) => `Removed unsupported: ${r}`)],
  };
}

export async function extractFactsFromRequest(request: string, markdown: string): Promise<FactDraft[]> {
  const { data } = await callStructured(FactsOut, 'request_facts', {
    system: buildSystemPrompt('analyze'),
    messages: [
      {
        role: 'user',
        content:
          'The person asked for a change to their tailored resume. If the request corrects or confirms something about their experience, ' +
          'return it as facts-ledger entries ("correction" when the resume or base resume is wrong, "confirmed" for new facts, "never_claim" for things they have not done), ' +
          'with the role if it belongs to one. Style or wording requests ("shorter summary") contain no facts: return an empty list.\n\n' +
          `<change_request>\n${request}\n</change_request>\n\n<tailored_resume>\n${markdown}\n</tailored_resume>`,
      },
    ],
  });
  return data.facts.map(toFactDraft);
}

export async function bootstrapBaseResume(
  text: string,
  docs: SupportingDoc[],
  profile: Profile,
): Promise<{ markdown: string; language: string }> {
  const { data } = await callStructured(BaseResumeOut, 'base_resume', {
    system: buildSystemPrompt('bootstrap'),
    messages: [
      {
        role: 'user',
        content:
          'Convert this resume into the base resume Markdown format, keeping its wording. Use supporting documents only to recover structure (dates, titles) the resume text lost, never to add claims. ' +
          `The person's name is ${profile.firstName} ${profile.lastName}.\n\n<resume_text>\n${text}\n</resume_text>` +
          docs.map((d) => `\n\n<supporting_document name="${d.name}">\n${d.text}\n</supporting_document>`).join(''),
      },
    ],
  });
  return { markdown: unfence(data.markdown), language: data.language.toLowerCase().slice(0, 2) };
}
