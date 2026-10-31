import { describe, expect, it } from 'vitest';
import { baseResumeFileName, defaultPageTarget, slugify, variantFileBase } from '../../../src/lib/resume/naming';
import { parseResume } from '../../../src/lib/resume/parse';

describe('slugify', () => {
  it.each([
    ['Çağrı Şahin', 'cagri-sahin'],
    ['İlkay Öztürk', 'ilkay-ozturk'],
    ['  ACME, Inc. ', 'acme-inc'],
    ['Zoë  -- Müller', 'zoe-muller'],
    ['Straße Café', 'strasse-cafe'],
  ])('%s → %s', (input, want) => {
    expect(slugify(input)).toBe(want);
  });

  it('never returns an empty slug', () => {
    expect(slugify('株式会社')).toBe('x');
  });
});

describe('variantFileBase', () => {
  it('uses the skill naming pattern', () => {
    expect(variantFileBase('jane-doe', 'Northwind Analytics', new Set())).toBe('jane-doe-resume-northwind-analytics');
  });

  it('adds a counter when the same company comes up again', () => {
    const taken = new Set(['jane-doe-resume-acme', 'jane-doe-resume-acme-2']);
    expect(variantFileBase('jane-doe', 'Acme', taken)).toBe('jane-doe-resume-acme-3');
  });
});

describe('baseResumeFileName', () => {
  it('keeps the skill name for English and adds the language otherwise', () => {
    expect(baseResumeFileName('en')).toBe('base-resume.md');
    expect(baseResumeFileName('de')).toBe('base-resume.de.md');
  });
});

describe('defaultPageTarget', () => {
  const now = new Date('2026-10-23T12:00:00Z');
  const resume = (dates: string[]) =>
    parseResume(['# N', '## Experience', ...dates.map((d, i) => `**Role ${i}** | Org | ${d}`)].join('\n'));

  it('gives 2 pages for 10+ years of experience', () => {
    expect(defaultPageTarget(resume(['Mar 2021 – Present', 'Jan 2012 – Feb 2021']), now)).toBe(2);
  });

  it('gives 1 page under 10 years', () => {
    expect(defaultPageTarget(resume(['Mar 2021 – Present']), now)).toBe(1);
  });

  it('reads numeric dates too', () => {
    expect(defaultPageTarget(resume(['06/2015 – 05/2017']), now)).toBe(2);
  });

  it('gives 1 page when no dates can be read', () => {
    expect(defaultPageTarget(parseResume('# N\n## Experience\n- something'), now)).toBe(1);
  });
});
