import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseResume, plain } from '../../../src/lib/resume/parse';
import { exampleResume } from '../../../src/lib/skill';

describe('parseResume on the skill example', () => {
  const doc = parseResume(exampleResume);

  it('takes the name and contact line', () => {
    expect(doc.name).toBe('Alex Example');
    expect(doc.contact.map(plain)).toEqual([
      'alex@example.com | linkedin.com/in/alex-example | github.com/alex-example | Lisbon, Portugal (Remote)',
    ]);
  });

  it('keeps sections in order', () => {
    expect(doc.sections.map((s) => s.heading)).toEqual([
      'Professional Summary',
      'Technical Skills',
      'Experience',
      'Open Source',
      'Education',
      'Certificates & Courses',
    ]);
  });

  it('reads skill rows as label and value', () => {
    const skills = doc.sections[1]!.blocks;
    expect(skills).toHaveLength(5);
    expect(skills[0]).toEqual({ type: 'skill', label: [{ text: 'Languages' }], value: [{ text: 'Go, Python, SQL, TypeScript (basic)' }] });
  });

  it('reads a 4-part entry header with location and dates', () => {
    const first = doc.sections[2]!.blocks[0]!;
    expect(first.type).toBe('entry');
    if (first.type !== 'entry') return;
    expect(plain(first.title)).toBe('Senior Backend Engineer');
    expect(first.title[0]!.bold).toBe(true);
    expect(plain(first.org)).toBe('Northwind Analytics · Full-time');
    expect(plain(first.location!)).toBe('Remote');
    expect(plain(first.dates!)).toBe('Mar 2021 – Present');
  });

  it('reads a fully italic bullet as a technologies footnote', () => {
    const tech = doc.sections[2]!.blocks.find((b) => b.type === 'tech');
    expect(tech && plain(tech.content)).toBe('Technologies: Go, Kafka, PostgreSQL, ClickHouse, Kubernetes, Terraform');
  });

  it('reads bold runs inside normal bullets outside skill sections', () => {
    const oss = doc.sections[3]!.blocks[0]!;
    expect(oss.type).toBe('bullet');
    if (oss.type !== 'bullet') return;
    expect(oss.content[0]).toEqual({ text: 'tiny-retry', bold: true });
  });

  it('reads a 3-part header as title, org and dates without location', () => {
    const edu = doc.sections[4]!.blocks[0]!;
    expect(edu.type).toBe('entry');
    if (edu.type !== 'entry') return;
    expect(plain(edu.org)).toBe('University of Porto');
    expect(edu.location).toBeUndefined();
    expect(plain(edu.dates!)).toBe('07/2014');
  });

  it('reads other lines as paragraphs', () => {
    expect(doc.sections[5]!.blocks).toEqual([{ type: 'para', content: [{ text: 'AWS: Solutions Architect – Associate' }] }]);
  });
});

describe('parseResume on Markdown that drifted from the format', () => {
  const doc = parseResume(readFileSync('tests/fixtures/resumes/drift.md', 'utf8'));

  it('keeps unsupported constructs as literal paragraphs instead of throwing', () => {
    const summary = doc.sections[0]!.blocks.map((b) => b.type === 'para' && plain(b.content));
    expect(summary).toEqual([
      '### A sub heading the format does not support',
      '| Skill | Level |',
      'Line with a <br> tag and a [link](https://x.example.com).',
    ]);
  });

  it('keeps Markdown links literal in the contact line', () => {
    expect(plain(doc.contact[0]!)).toBe('drift@example.com | [Portfolio](https://drift.example.com)');
  });

  it('treats a skill line without a bold label as a normal bullet', () => {
    expect(doc.sections[1]!.blocks[0]!.type).toBe('bullet');
  });
});

describe('inline markup', () => {
  it('splits bold and italic runs', () => {
    const doc = parseResume('# N\n\n## S\nPlain **bold** and *italic* end');
    const b = doc.sections[0]!.blocks[0]!;
    expect(b.type === 'para' && b.content).toEqual([
      { text: 'Plain ' },
      { text: 'bold', bold: true },
      { text: ' and ' },
      { text: 'italic', italic: true },
      { text: ' end' },
    ]);
  });

  it('defaults the name when there is no # line', () => {
    expect(parseResume('## S\ntext').name).toBe('Resume');
  });
});
