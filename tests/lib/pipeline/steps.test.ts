import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BaseResume, Evidence, GapQuestion, Posting } from '../../../src/lib/types';

const callStructured = vi.fn();
vi.mock('../../../src/lib/ai/structured', () => ({ callStructured, callText: vi.fn() }));

const { buildSystemPrompt } = await import('../../../src/lib/pipeline/prompts');
const { answerToFact, extractPosting, generateQuestions, mapEvidence, MAX_PAGE_CHARS } = await import('../../../src/lib/pipeline/steps');

const usage = { inputTokens: 1, outputTokens: 1 };
const base: BaseResume = { language: 'en', markdown: '# Jane\n## Skills\n- **Langs**: Go', approved: true, updatedAt: '' };
const posting: Posting = {
  title: 'Backend Engineer',
  company: 'Acme',
  location: 'Remote',
  language: 'en',
  requirements: [
    { id: 'r1', tier: 'P1', text: 'Go', keywords: ['Go'] },
    { id: 'r2', tier: 'P1', text: 'Rust', keywords: ['Rust'] },
    { id: 'r3', tier: 'P2', text: 'Kafka', keywords: ['Kafka'] },
    { id: 'r4', tier: 'P3', text: 'Elixir', keywords: ['Elixir'] },
  ],
};

beforeEach(() => callStructured.mockReset());

describe('buildSystemPrompt', () => {
  it.each(['analyze', 'write', 'check', 'revise', 'bootstrap'] as const)('%s always carries the honesty rules', (task) => {
    const p = buildSystemPrompt(task);
    expect(p).toContain('Never invent');
    expect(p).toContain('Rewording is fine; strengthening is not');
  });

  it('gives writing tasks the workflow and the Markdown format', () => {
    expect(buildSystemPrompt('write')).toContain('Analyze the posting');
    expect(buildSystemPrompt('revise')).toContain('Entry headers');
    expect(buildSystemPrompt('check')).not.toContain('Entry headers');
  });

  it('tells the bootstrap step to convert without tailoring', () => {
    const p = buildSystemPrompt('bootstrap');
    expect(p).toContain('convert only, keep the wording, do not tailor');
    expect(p).toContain('Entry headers');
  });
});

describe('extractPosting', () => {
  it('numbers requirements r1…rn', async () => {
    callStructured.mockResolvedValue({
      data: { ...posting, requirements: posting.requirements.slice(0, 2).map(({ id: _id, ...r }) => r) },
      usage,
    });
    const p = await extractPosting('Backend Engineer at Acme. Must know Go and Rust.');
    expect(p.requirements.map((r) => r.id)).toEqual(['r1', 'r2']);
    expect(p.company).toBe('Acme');
  });

  it('sends at most 60,000 characters of page text', async () => {
    callStructured.mockResolvedValue({ data: { ...posting, requirements: [] }, usage });
    await extractPosting('x'.repeat(100_000));
    const message = callStructured.mock.calls[0]![2].messages[0].content as string;
    expect(MAX_PAGE_CHARS).toBe(60_000);
    expect(message.match(/x{1000,}/)![0].length).toBe(60_000);
  });
});

describe('mapEvidence', () => {
  it('returns one entry per requirement, filling missing ones as gaps and dropping unknown ids', async () => {
    callStructured.mockResolvedValue({
      data: {
        items: [
          { requirementId: 'r1', status: 'strong', evidence: 'Go at Acme', source: 'base' },
          { requirementId: 'r9', status: 'strong', evidence: 'made up', source: 'base' },
          { requirementId: 'r3', status: 'partial', evidence: 'NATS', source: 'base' },
        ],
      },
      usage,
    });
    const ev = await mapEvidence(posting, base, '# Facts ledger', []);
    expect(ev).toEqual([
      { requirementId: 'r1', status: 'strong', evidence: 'Go at Acme', source: 'base' },
      { requirementId: 'r2', status: 'gap', evidence: '', source: 'none' },
      { requirementId: 'r3', status: 'partial', evidence: 'NATS', source: 'base' },
      { requirementId: 'r4', status: 'gap', evidence: '', source: 'none' },
    ]);
  });

  it('gives the model the base resume, the ledger and supporting documents', async () => {
    callStructured.mockResolvedValue({ data: { items: [] }, usage });
    await mapEvidence(posting, base, '# Facts ledger\n- 2026-10-01: Used Rust', [{ id: 'd1', name: 'github.md', text: 'tiny-retry' }]);
    const content = callStructured.mock.calls[0]![2].messages[0].content as string;
    expect(content).toContain('## Skills');
    expect(content).toContain('Used Rust');
    expect(content).toContain('tiny-retry');
  });
});

describe('generateQuestions', () => {
  const evidence: Evidence[] = [
    { requirementId: 'r1', status: 'strong', evidence: 'Go', source: 'base' },
    { requirementId: 'r2', status: 'gap', evidence: '', source: 'none' },
    { requirementId: 'r3', status: 'partial', evidence: 'NATS', source: 'base' },
    { requirementId: 'r4', status: 'gap', evidence: '', source: 'none' },
  ];
  const q = (topic: string, requirementId: string | null, kind: 'gap' | 'inferred' = 'gap') => ({
    topic,
    requirementId,
    kind,
    text: `Have you used ${topic}?`,
    options: [{ label: 'At work', fact: { kind: 'confirmed', text: `Used ${topic} at work`, role: null, topic } }, { label: 'Skip', fact: null }],
  });

  it('drops topics the ledger already answers, P3 and strong requirements, and caps at 5', async () => {
    callStructured.mockResolvedValue({
      data: {
        questions: [q('Rust', 'r2'), q('Go', 'r1'), q('Elixir', 'r4'), q('Kafka', 'r3'), q('Led team', null, 'inferred'), q('A', 'r2'), q('B', 'r2'), q('C', 'r3'), q('D', 'r3')],
      },
      usage,
    });
    const qs = await generateQuestions(posting, evidence, '# Facts ledger', new Set(['rust']));
    expect(qs.map((x) => x.topic)).toEqual(['Kafka', 'Led team', 'A', 'B', 'C']);
    expect(qs.map((x) => x.id)).toEqual(['q1', 'q2', 'q3', 'q4', 'q5']);
  });

  it('turns null roles from the model into absent roles', async () => {
    callStructured.mockResolvedValue({ data: { questions: [q('Kafka', 'r3')] }, usage });
    const [first] = await generateQuestions(posting, evidence, '', new Set());
    expect(first!.options[0]!.fact).toEqual({ kind: 'confirmed', text: 'Used Kafka at work', topic: 'Kafka' });
  });
});

describe('answerToFact', () => {
  const question: GapQuestion = { id: 'q1', topic: 'Rust', requirementId: 'r2', kind: 'gap', text: 'Have you used Rust?', options: [] };

  it('passes the question and the answer to the model and keeps the topic', async () => {
    callStructured.mockResolvedValue({ data: { fact: { kind: 'confirmed', text: 'Rust in side projects for a year', role: null, topic: 'rust lang' } }, usage });
    const fact = await answerToFact(question, 'Only side projects, about a year');
    const content = callStructured.mock.calls[0]![2].messages[0].content as string;
    expect(content).toContain('Have you used Rust?');
    expect(content).toContain('Only side projects, about a year');
    expect(fact).toEqual({ kind: 'confirmed', text: 'Rust in side projects for a year', topic: 'Rust' });
  });

  it('returns null when the answer holds no fact', async () => {
    callStructured.mockResolvedValue({ data: { fact: null }, usage });
    expect(await answerToFact(question, 'not sure')).toBeNull();
  });
});
