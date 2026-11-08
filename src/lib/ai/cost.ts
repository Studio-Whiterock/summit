import type { CompletionResult } from './types';

// USD per million tokens, from each vendor's pricing page on 2026-10-23.
// Gemini 3.8 Flash doubles to $1.50 / $7.50 on 2027-01-01.
const PRICES: Record<string, { input: number; output: number }> = {
  'gpt-6.1-sol': { input: 2, output: 10 },
  'claude-sonnet-5-5': { input: 2, output: 10 },
  'gemini-3.8-flash': { input: 0.75, output: 3.75 },
  'grok-4.7': { input: 2, output: 6 },
};

/** Rough token use of one application: about seven calls carrying the resume, ledger and posting. */
export const TYPICAL_APPLICATION_USAGE: CompletionResult['usage'] = { inputTokens: 40_000, outputTokens: 8_000 };

const round = (n: number) => Math.round(n * 1000) / 1000;

/** A rough range (applications vary), or null when summit doesn't know the model's price. */
export function estimateCost(model: string, usage: CompletionResult['usage']): { low: number; high: number } | null {
  const p = PRICES[model];
  if (!p) return null;
  const cost = (usage.inputTokens * p.input + usage.outputTokens * p.output) / 1_000_000;
  return { low: round(cost * 0.8), high: round(cost * 1.5) };
}
