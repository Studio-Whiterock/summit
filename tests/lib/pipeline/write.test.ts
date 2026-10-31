// @vitest-environment node
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BaseResume, Evidence, Posting, Preferences, Profile } from '../../../src/lib/types';

const callStructured = vi.fn();
const callText = vi.fn();
vi.mock('../../../src/lib/ai/structured', () => ({ callStructured, callText }));

const { setFontLoader } = await import('../../../src/lib/resume/fonts');
const { bootstrapBaseResume, extractFactsFromRequest, writeVariant, MAX_TRIM_ROUNDS } = await import('../../../src/lib/pipeline/write');

beforeAll(() => setFontLoader(async (f) => new Uint8Array(readFileSync(`public/fonts/${f}`))));
beforeEach(() => {
  callStructured.mockReset();
  callText.mockReset();
});

const usage = { inputTokens: 1, outputTokens: 1 };
const short = '# Jane Doe\njane@example.com\n\n## Experience\n\n**Engineer** | Acme | 2024 – Present\n- Built the payments API in Go.';
const long = `# Jane Doe\njane@example.com\n\n## Experience\n\n**Engineer** | Acme | 2024 – Present\n${Array.from({ length: 200 }, (_, i) => `- Shipped improvement number ${i} to the payments platform.`).join('\n')}`;
const base: BaseResume = { language: 'de', markdown: short, approved: true, updatedAt: '' };
const posting: Posting = { title: 'Backend', company: 'Acme', location: 'Berlin', language: 'de', requirements: [{ id: 'r1', tier: 'P1', text: 'Go', keywords: ['Go'] }] };
const evidence: Evidence[] = [{ requirementId: 'r1', status: 'strong', evidence: 'Go at Acme', source: 'base' }];
const profile: Profile = { firstName: 'Jane', lastName: 'Doe', email: 'jane@example.com', phone: '1', city: 'Berlin', country: 'Germany' };
const prefs: Preferences = { pageTarget: 1, paper: 'a4', slug: 'jane-doe' };
const input = { posting, evidence, base, factsMd: '# Facts ledger', docs: [], profile, prefs };

/** Route fake structured calls by the schema name the code asks for. */
function respond(byName: Record<string, (req: { messages: { content: string }[] }) => unknown>) {
  callStructured.mockImplementation(async (_s: unknown, name: string, req: { messages: { content: string }[] }) => {
    const f = byName[name];
    if (!f) throw new Error(`unexpected structured call ${name}`);
    return { data: f(req), usage };
  });
}

describe('writeVariant', () => {
  it('applies claim-check removals before rendering and reports flags', async () => {
    respond({
      variant: () => ({ markdown: `${short}\n- Led a team of 40.`, changes: ['Led with Go'] }),
      claim_check: () => ({ markdown: short, removed: ['Led a team of 40.'], flagged: ['"payments API" inferred from the Acme role'] }),
    });
    const res = await writeVariant(input);
    expect(res.markdown).toBe(short);
    expect(res.markdown).not.toContain('team of 40');
    expect(res.flagged).toEqual(['"payments API" inferred from the Acme role']);
    expect(res.changes).toEqual(['Led with Go', 'Removed unsupported: Led a team of 40.']);
    expect(res.check.pages).toBe(1);
    expect(new TextDecoder().decode(res.pdf.slice(0, 5))).toBe('%PDF-');
  });

  it("tells the model to write in the base resume's language and never translate", async () => {
    respond({ variant: () => ({ markdown: short, changes: [] }), claim_check: () => ({ markdown: short, removed: [], flagged: [] }) });
    await writeVariant(input);
    const content = callStructured.mock.calls[0]![2].messages[0].content as string;
    expect(content).toContain('Write the resume in the language of the base resume: de. Never translate.');
  });

  it('trims a draft that runs over the page target, at most twice', async () => {
    const trims: string[] = [];
    respond({
      variant: () => ({ markdown: long, changes: [] }),
      claim_check: () => ({ markdown: long, removed: [], flagged: [] }),
      trim: (req) => {
        trims.push(req.messages[0]!.content);
        return { markdown: long };
      },
    });
    const res = await writeVariant(input);
    expect(MAX_TRIM_ROUNDS).toBe(2);
    expect(trims).toHaveLength(2);
    expect(trims[0]).toContain('least relevant bullets in older roles');
    expect(res.check.overTarget).toBe(true);
  });

  it('stops trimming once the resume fits', async () => {
    respond({
      variant: () => ({ markdown: long, changes: [] }),
      claim_check: () => ({ markdown: long, removed: [], flagged: [] }),
      trim: () => ({ markdown: short }),
    });
    const res = await writeVariant(input);
    expect(callStructured.mock.calls.filter((c) => c[1] === 'trim')).toHaveLength(1);
    expect(res.check.overTarget).toBe(false);
    expect(res.markdown).toBe(short);
  });

  it('includes the previous version and the request when revising', async () => {
    respond({ variant: () => ({ markdown: short, changes: [] }), claim_check: () => ({ markdown: short, removed: [], flagged: [] }) });
    await writeVariant({ ...input, previous: '# Old version', request: 'Make the summary shorter' });
    const content = callStructured.mock.calls[0]![2].messages[0].content as string;
    expect(content).toContain('# Old version');
    expect(content).toContain('Make the summary shorter');
    expect(callStructured.mock.calls[0]![2].system).toContain('revise a tailored resume');
  });

  it('strips code fences the model wraps around the Markdown', async () => {
    respond({
      variant: () => ({ markdown: '```markdown\n' + short + '\n```', changes: [] }),
      claim_check: (req) => ({ markdown: req.messages[0]!.content.includes('```') ? 'FENCED' : short, removed: [], flagged: [] }),
    });
    const res = await writeVariant(input);
    expect(res.markdown).toBe(short);
  });
});

describe('extractFactsFromRequest', () => {
  it('returns ledger facts stated in a change request', async () => {
    respond({ request_facts: () => ({ facts: [{ kind: 'correction', text: 'Was on the team, did not lead it', role: 'Acme', topic: null }] }) });
    const facts = await extractFactsFromRequest("I didn't lead that team, I was on it", short);
    expect(facts).toEqual([{ kind: 'correction', text: 'Was on the team, did not lead it', role: 'Acme' }]);
    expect(callStructured.mock.calls[0]![2].messages[0].content).toContain("I didn't lead that team, I was on it");
  });
});

describe('bootstrapBaseResume', () => {
  it('converts extracted text into the base resume format and detects its language', async () => {
    respond({ base_resume: () => ({ markdown: short, language: 'DE' }) });
    const res = await bootstrapBaseResume('Jane Doe ... Engineer at Acme', [], profile);
    expect(res).toEqual({ markdown: short, language: 'de' });
    expect(callStructured.mock.calls[0]![2].system).toContain('convert only, keep the wording, do not tailor');
  });
});
