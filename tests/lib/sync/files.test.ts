import { beforeEach, describe, expect, it } from 'vitest';
import { putBaseResume } from '../../../src/lib/memory/baseResumes';
import { db } from '../../../src/lib/storage/db';
import { preferences } from '../../../src/lib/storage/settings';
import { buildObsidianNotes, buildSyncFiles, toCsv } from '../../../src/lib/sync/files';
import type { Application, Variant } from '../../../src/lib/types';

const variant = (id: string, status: Variant['status'], fileBase: string): Variant => ({
  id,
  jobKey: `k:${id}`,
  applicationId: `a-${id}`,
  language: 'en',
  markdown: `# ${fileBase}`,
  pdf: new Uint8Array([37, 80, 68, 70]),
  version: 1,
  status,
  fileBase,
  createdAt: '',
  updatedAt: '',
});

beforeEach(async () => {
  await Promise.all([db.facts.clear(), db.baseResumes.clear(), db.variants.clear(), db.applications.clear()]);
  await preferences.setValue({ pageTarget: 'auto', paper: 'letter', slug: 'jane-doe' });
});

describe('toCsv', () => {
  it('quotes commas, quotes and newlines (RFC 4180)', () => {
    expect(toCsv([['company', 'role'], ['Acme, "Inc"', 'Line\nbreak'], ['Plain', 'x']])).toBe(
      'company,role\r\n"Acme, ""Inc""","Line\nbreak"\r\nPlain,x\r\n',
    );
  });
});

describe('buildSyncFiles', () => {
  it('includes memory, approved and sent resumes, and the application log, but not drafts', async () => {
    await putBaseResume({ language: 'en', markdown: '# Jane', approved: true, updatedAt: '' });
    await putBaseResume({ language: 'de', markdown: '# Jane DE', approved: true, updatedAt: '' });
    await db.variants.bulkPut([variant('1', 'approved', 'jane-doe-resume-acme'), variant('2', 'sent', 'jane-doe-resume-globex'), variant('3', 'draft', 'jane-doe-resume-initech')]);
    await db.applications.put({ id: 'a-1', company: 'Acme, Inc', role: 'Backend', preparedAt: '2026-10-23', postingUrl: 'https://x/1', site: 'lever', variantId: '1' });

    const files = await buildSyncFiles();
    expect(files.map((f) => f.path).sort()).toEqual([
      'applications.csv',
      'memory/base-resume.de.md',
      'memory/base-resume.md',
      'memory/facts.md',
      'resumes/jane-doe-resume-acme.md',
      'resumes/jane-doe-resume-acme.pdf',
      'resumes/jane-doe-resume-globex.md',
      'resumes/jane-doe-resume-globex.pdf',
    ]);
    const csv = files.find((f) => f.path === 'applications.csv')!;
    expect(csv.content).toBe('company,role,date,posting_url,resume_file\r\n"Acme, Inc",Backend,2026-10-23,https://x/1,jane-doe-resume-acme.pdf\r\n');
    expect(files.find((f) => f.path === 'memory/facts.md')!.content).toContain('- jane-doe-resume-globex.md');
    expect(files.find((f) => f.path.endsWith('.pdf'))!.mime).toBe('application/pdf');
  });
});

describe('buildObsidianNotes', () => {
  it('writes one note per application with properties Obsidian can query', () => {
    const apps: Application[] = [{ id: 'a', company: 'Acme', role: 'Backend Engineer', preparedAt: '2026-10-23', postingUrl: 'https://jobs.lever.co/acme/1', site: 'lever', variantId: '1' }];
    const [note] = buildObsidianNotes(apps, [variant('1', 'approved', 'jane-doe-resume-acme')]);
    expect(note!.path).toBe('applications/jane-doe-resume-acme.md');
    expect(note!.content).toBe(
      '---\ncompany: "Acme"\nrole: "Backend Engineer"\ndate: 2026-10-23\nurl: "https://jobs.lever.co/acme/1"\nresume: "[[jane-doe-resume-acme.pdf]]"\n---\n\n# Backend Engineer at Acme\n',
    );
  });
});

describe('buildObsidianNotes naming', () => {
  it('gives two same-day applications to one company their own notes, stable across re-approval', () => {
    const a = (id: string, variantId: string, preparedAt: string): Application => ({ id, company: 'Acme', role: 'Software Engineer', preparedAt, postingUrl: `https://x/${id}`, site: 'lever', variantId });
    const v1 = variant('1', 'approved', 'jane-doe-resume-acme');
    const v2 = variant('2', 'approved', 'jane-doe-resume-acme-2');
    const paths = buildObsidianNotes([a('a1', '1', '2026-10-23'), a('a2', '2', '2026-10-23')], [v1, v2]).map((n) => n.path);
    expect(new Set(paths).size).toBe(2);
    const later = buildObsidianNotes([a('a1', '1', '2026-10-25')], [v1]).map((n) => n.path);
    expect(later[0]).toBe(paths[0]);
  });
});

