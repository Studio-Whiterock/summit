import { beforeEach, describe, expect, it } from 'vitest';
import { getBaseResume, pickBaseResume, putBaseResume } from '../../../src/lib/memory/baseResumes';
import { addFact, deleteFact, knownTopics, listFacts, renderFactsMd, updateFact } from '../../../src/lib/memory/facts';
import { db } from '../../../src/lib/storage/db';
import type { Preferences } from '../../../src/lib/types';

const prefs: Preferences = { pageTarget: 'auto', paper: 'a4', slug: 'jane-doe', contactLine: 'jane@example.com | Berlin' };

beforeEach(async () => {
  await db.facts.clear();
  await db.baseResumes.clear();
});

describe('facts ledger', () => {
  it('renders a confirmed fact without a role as "no specific role"', async () => {
    await addFact({ kind: 'confirmed', text: 'Hands-on with Terraform' }, 'question', '2026-10-23');
    const md = renderFactsMd(await listFacts(), prefs, []);
    expect(md).toContain('## Confirmed facts missing from the base resume\n\n- 2026-10-23 (no specific role): Hands-on with Terraform\n');
  });

  it('renders a correction with its role', async () => {
    await addFact({ kind: 'correction', text: 'Was on the team, did not lead it', role: 'Acme' }, 'revision', '2026-10-20');
    const md = renderFactsMd(await listFacts(), prefs, []);
    expect(md).toContain('## Corrections (the base resume is wrong or out of date)\n\n- 2026-10-20 (Acme): Was on the team, did not lead it\n');
  });

  it('renders never-claim and preference facts with their dates', async () => {
    await addFact({ kind: 'never_claim', text: 'No Kubernetes operators, only Helm charts' }, 'question', '2026-10-21');
    await addFact({ kind: 'preference', text: 'Prefer "Backend Engineer" over "Software Engineer"' }, 'manual', '2026-10-22');
    const md = renderFactsMd(await listFacts(), prefs, []);
    expect(md).toContain('## Never claim\n\n- 2026-10-21: No Kubernetes operators, only Helm charts\n');
    expect(md).toContain('- 2026-10-22: Prefer "Backend Engineer" over "Software Engineer"');
  });

  it('renders preferences and already-sent files in the skill template layout', () => {
    const md = renderFactsMd([], prefs, ['jane-doe-resume-acme.md']);
    expect(md.startsWith('# Facts ledger\n')).toBe(true);
    expect(md).toContain('## Preferences\n\n- Contact line: `jane@example.com | Berlin`\n- Page target: auto\n- Paper: a4\n- File slug: `jane-doe`\n');
    expect(md).toContain("## Already sent (don't modify)\n\n- jane-doe-resume-acme.md\n");
    const headings = md.split('\n').filter((l) => l.startsWith('#'));
    expect(headings).toEqual([
      '# Facts ledger',
      '## Preferences',
      '## Corrections (the base resume is wrong or out of date)',
      '## Confirmed facts missing from the base resume',
      '## Never claim',
      "## Already sent (don't modify)",
    ]);
  });

  it('removes deleted facts and applies edits', async () => {
    const a = await addFact({ kind: 'confirmed', text: 'Used Rust' }, 'question', '2026-10-23');
    const b = await addFact({ kind: 'confirmed', text: 'Used Go' }, 'question', '2026-10-23');
    await deleteFact(a.id);
    await updateFact(b.id, { text: 'Used Go daily' });
    const md = renderFactsMd(await listFacts(), prefs, []);
    expect(md).not.toContain('Used Rust');
    expect(md).toContain('Used Go daily');
  });

  it('tracks answered topics case-insensitively', async () => {
    await addFact({ kind: 'confirmed', text: 'Side projects only', topic: 'Rust' }, 'question');
    expect(await knownTopics()).toEqual(new Set(['rust']));
  });

  it("dates a new fact with today's date by default", async () => {
    const f = await addFact({ kind: 'confirmed', text: 'x' }, 'manual');
    expect(f.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('base resumes', () => {
  const resume = (language: string, approved = true) => ({ language, markdown: `# ${language}`, approved, updatedAt: '2026-10-23' });

  it('uses the base resume in the posting language', async () => {
    await putBaseResume(resume('en'));
    await putBaseResume(resume('de'));
    expect(await pickBaseResume('de')).toEqual({ resume: resume('de'), fallback: false });
  });

  it('falls back to English when there is no resume in that language', async () => {
    await putBaseResume(resume('en'));
    expect(await pickBaseResume('tr')).toEqual({ resume: resume('en'), fallback: true });
  });

  it('uses any approved base resume when there is neither a matching nor an English one', async () => {
    await putBaseResume(resume('tr'));
    expect(await pickBaseResume('en')).toEqual({ resume: resume('tr'), fallback: true });
  });

  it('ignores base resumes the user has not approved', async () => {
    await putBaseResume(resume('en', false));
    expect(await pickBaseResume('en')).toBeNull();
    expect(await getBaseResume('en')).toEqual(resume('en', false));
  });
});
