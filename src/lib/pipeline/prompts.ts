// System prompts are assembled from the vendored skill so its honesty rules travel with every call (spec §6.3).
import { skill } from '../skill';
import type { BaseResume, SupportingDoc } from '../types';

export type PromptTask = 'analyze' | 'write' | 'check' | 'revise' | 'bootstrap';

const ROLE =
  'You are summit, an assistant that tailors one person\'s resume to a job posting. ' +
  'Your sources are their base resume, their facts ledger (which wins where the two disagree) and any supporting documents they provided. ' +
  'Accuracy is the point: a tailored resume that overstates experience can cost them an offer.';

const TASK: Record<PromptTask, string> = {
  analyze: 'Your job now is to analyze a job posting and map its requirements to evidence in the sources. Report gaps; never cover them up.',
  write: 'Your job now is to write a tailored resume variant from the base resume for this posting.',
  revise: 'Your job now is to revise a tailored resume variant following the person\'s change request, without breaking any rule above.',
  check: 'Your job now is to check a tailored resume against its sources, claim by claim.',
  bootstrap:
    'Your job now is to turn an existing resume into the base resume format: convert only, keep the wording, do not tailor.',
};

export function buildSystemPrompt(task: PromptTask): string {
  const parts = [ROLE, skill.honestyRules];
  if (task === 'analyze' || task === 'write' || task === 'revise') parts.push(skill.workflow);
  if (task === 'write' || task === 'revise' || task === 'bootstrap') parts.push(skill.format);
  if (task === 'bootstrap') parts.push(skill.bootstrap);
  parts.push(TASK[task]);
  return parts.join('\n\n');
}

export function sourcesBlock(base: BaseResume, factsMd: string, docs: SupportingDoc[]): string {
  const blocks = [`<base_resume language="${base.language}">\n${base.markdown}\n</base_resume>`, `<facts_ledger>\n${factsMd}\n</facts_ledger>`];
  for (const d of docs) blocks.push(`<supporting_document name="${d.name}">\n${d.text}\n</supporting_document>`);
  return blocks.join('\n\n');
}
