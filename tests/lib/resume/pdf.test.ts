// @vitest-environment node
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { checkResumePdf, extractPdfText } from '../../../src/lib/resume/check';
import { setFontLoader } from '../../../src/lib/resume/fonts';
import { parseResume } from '../../../src/lib/resume/parse';
import { renderResumePdf } from '../../../src/lib/resume/pdf';
import { exampleResume } from '../../../src/lib/skill';

beforeAll(() => {
  setFontLoader(async (file) => new Uint8Array(readFileSync(`public/fonts/${file}`)));
});

const example = parseResume(exampleResume);

describe('renderResumePdf', () => {
  it('produces a PDF whose role headers keep title, org and dates on one line', async () => {
    const pdf = await renderResumePdf(example, { paper: 'letter' });
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe('%PDF-');
    const { lines } = await extractPdfText(pdf);
    expect(lines).toContain('Senior Backend Engineer | Northwind Analytics · Full-time | Mar 2021 – Present');
    expect(lines).toContain('Backend Engineer | Contoso Retail · Full-time | Jun 2016 – Feb 2021');
    expect(lines).toContain('B.Sc. in Computer Science | University of Porto | 07/2014');
  });

  it('renders each skill row as a single line starting with its label', async () => {
    const { lines } = await extractPdfText(await renderResumePdf(example, { paper: 'letter' }));
    expect(lines).toContain('Languages: Go, Python, SQL, TypeScript (basic)');
    expect(lines).toContain('Cloud & Infrastructure: AWS (Amazon Web Services), Terraform, Docker, Kubernetes (K8s)');
  });

  it('never breaks a hyphenated word across lines', async () => {
    // Shift "high-throughput" along the line so that, in one of these bullets, it lands on the wrap point.
    const bullets = Array.from({ length: 40 }, (_, i) => `- ${'word '.repeat(10 + i)}high-throughput pipeline ${'tail '.repeat(10)}`);
    const md = ['# Hy Phen', 'a@b.c', '## Experience', '**Engineer** | Org | 2020 – 2021', ...bullets].join('\n');
    const { lines } = await extractPdfText(await renderResumePdf(parseResume(md), { paper: 'letter' }));
    const all = lines.join('\n');
    expect(all).not.toMatch(/high-\n/);
    expect(all).not.toMatch(/highthroughput/);
    expect(all.match(/high-throughput/g)).toHaveLength(40);
  });

  it('never breaks non-ASCII hyphenated words across lines', async () => {
    const bullets = Array.from({ length: 40 }, (_, i) => `- ${'word '.repeat(10 + i)}Qualitäts-sicherung und Ünal-Şahin ${'tail '.repeat(10)}`);
    const md = ['# Hy Phen', 'a@b.c', '## Experience', '**Engineer** | Org | 2020 – 2021', ...bullets].join('\n');
    const { lines } = await extractPdfText(await renderResumePdf(parseResume(md), { paper: 'letter' }));
    const all = lines.join('\n');
    expect(all).not.toMatch(/(Qualitäts|Ünal)-\n/);
    expect(all.match(/Qualitäts-sicherung/g)).toHaveLength(40);
    expect(all.match(/Ünal-Şahin/g)).toHaveLength(40);
  });

  it('keeps Turkish, Cyrillic and Greek text intact', async () => {
    const md = '# Çağrı Şahin\nİstanbul | Москва | Αθήνα\n## Summary\nÜnal — ğüşıöç ĞÜŞİÖÇ';
    const { lines } = await extractPdfText(await renderResumePdf(parseResume(md), { paper: 'a4' }));
    expect(lines).toContain('Çağrı Şahin');
    expect(lines).toContain('İstanbul | Москва | Αθήνα');
    expect(lines).toContain('Ünal — ğüşıöç ĞÜŞİÖÇ');
  });

  it('uses A4 or Letter page size', async () => {
    const a4 = await extractPdfText(await renderResumePdf(example, { paper: 'a4' }));
    const letter = await extractPdfText(await renderResumePdf(example, { paper: 'letter' }));
    expect(a4.pageSize).toEqual({ width: 595.28, height: 841.89 });
    expect(letter.pageSize).toEqual({ width: 612, height: 792 });
  });

  it('sets the PDF title to the name', async () => {
    const { title } = await extractPdfText(await renderResumePdf(example, { paper: 'letter' }));
    expect(title).toBe('Alex Example - Resume');
  });
});

describe('checkResumePdf', () => {
  it('passes the skill example at its 2-page target', async () => {
    const pdf = await renderResumePdf(example, { paper: 'letter' });
    const check = await checkResumePdf(example, pdf, 2);
    expect(check.pages).toBe(1);
    expect(check.overTarget).toBe(false);
    expect(check.problems).toEqual([]);
    expect(check.text).toContain('Languages: Go, Python');
  });

  it('flags a resume that runs past the page target', async () => {
    const bullets = Array.from({ length: 160 }, (_, i) => `- Delivered result number ${i} for the team.`);
    const doc = parseResume(['# Long Person', '## Experience', '**Engineer** | Org | 2010 – 2024', ...bullets].join('\n'));
    const check = await checkResumePdf(doc, await renderResumePdf(doc, { paper: 'letter' }), 2);
    expect(check.pages).toBeGreaterThan(2);
    expect(check.overTarget).toBe(true);
  });

  it('flags an entry header without dates', async () => {
    const doc = parseResume('# N\n## Experience\n**Engineer** | Acme\n- Did things');
    const check = await checkResumePdf(doc, await renderResumePdf(doc, { paper: 'letter' }), 1);
    expect(check.problems).toEqual(['"Engineer | Acme" has no dates on its header line.']);
  });

  it('flags Markdown the format does not support, which would print as literal characters', async () => {
    const doc = parseResume(readFileSync('tests/fixtures/resumes/drift.md', 'utf8'));
    const check = await checkResumePdf(doc, await renderResumePdf(doc, { paper: 'letter' }), 1);
    expect(check.problems).toEqual([
      '"[Portfolio](https://drift.example.com)" in the contact line is a Markdown link; write the address as plain text.',
      '"### A sub heading the format does not support" is a heading level the format does not support.',
      '"| Skill | Level |" looks like a table; tables are not supported.',
      '"Line with a <br> tag and a [link](https://x.example.com)." contains HTML or a Markdown link that will print literally.',
      '"Kafka without a label" in Technical Skills has no bold label, so it is not a skill row.',
    ]);
  });

  it('flags a role header whose dates wrapped onto another line', async () => {
    const longOrg = 'Very Long Organisation Name '.repeat(5).trim();
    const doc = parseResume(`# N\n## Experience\n**Principal Staff Engineer** | ${longOrg} | Remote | Jan 2020 – Present\n- x`);
    const check = await checkResumePdf(doc, await renderResumePdf(doc, { paper: 'letter' }), 1);
    expect(check.problems).toEqual(['"Principal Staff Engineer" and its dates are not on the same line.']);
  });
});
