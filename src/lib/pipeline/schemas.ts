// What the model returns at each step. Arrays are wrapped in objects because strict modes need an object at the root.
import { z } from 'zod';

const Tier = z.enum(['P1', 'P2', 'P3']);
const FactKind = z.enum(['preference', 'correction', 'confirmed', 'never_claim']);

export const FactDraftOut = z.object({
  kind: FactKind,
  text: z.string(),
  role: z.string().nullable(),
  topic: z.string().nullable(),
});

export const PostingOut = z.object({
  title: z.string(),
  company: z.string(),
  location: z.string(),
  language: z.string().describe('ISO 639-1 code of the language the posting is written in, e.g. "en", "de", "tr"'),
  requirements: z.array(z.object({ tier: Tier, text: z.string(), keywords: z.array(z.string()) })),
});

export const EvidenceOut = z.object({
  items: z.array(
    z.object({
      requirementId: z.string(),
      status: z.enum(['strong', 'partial', 'gap']),
      evidence: z.string(),
      source: z.enum(['base', 'facts', 'none']),
    }),
  ),
});

export const QuestionsOut = z.object({
  questions: z.array(
    z.object({
      topic: z.string().describe('Short lowercase-able topic, e.g. "Rust" or "Kafka in production"'),
      requirementId: z.string().nullable(),
      kind: z.enum(['gap', 'inferred']),
      text: z.string(),
      options: z.array(z.object({ label: z.string(), fact: FactDraftOut.nullable() })),
    }),
  ),
});

export const AnswerFactOut = z.object({ fact: FactDraftOut.nullable() });

export const FactsOut = z.object({ facts: z.array(FactDraftOut) });

export const VariantOut = z.object({
  markdown: z.string().describe('The complete resume in the base resume Markdown format'),
  changes: z.array(z.string()).describe('A few short lines on what was emphasized, reordered or trimmed for this posting'),
});

export const ClaimCheckOut = z.object({
  markdown: z.string().describe('The resume with every unsupported claim removed or softened back to what the sources say'),
  removed: z.array(z.string()),
  flagged: z.array(z.string()).describe('Reasonable inferences kept in the resume that the person should confirm'),
});

export const TrimOut = z.object({ markdown: z.string() });

export const BaseResumeOut = z.object({
  markdown: z.string(),
  language: z.string().describe('ISO 639-1 code of the language the resume is written in'),
});
