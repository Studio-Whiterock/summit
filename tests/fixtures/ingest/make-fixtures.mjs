// Regenerates the ingestion fixtures (they're committed, so docx isn't a dependency). Run from the repo root:
// pnpm add -D docx && node tests/fixtures/ingest/make-fixtures.mjs && pnpm remove docx
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import pdfMake from 'pdfmake/build/pdfmake.js';

const dir = 'tests/fixtures/ingest';
const md = readFileSync('skill/example-resume.md', 'utf8');

// resume.pdf: summit's own rendering of the skill example (text PDF).
copyFileSync('tests/fixtures/resumes/example.pdf', `${dir}/resume.pdf`);

// resume.md: the skill example as-is.
writeFileSync(`${dir}/resume.md`, md);

// resume.docx: the example's lines as Word paragraphs.
const doc = new Document({
  sections: [{ children: md.split('\n').map((l) => new Paragraph({ children: [new TextRun(l.replace(/\*/g, ''))] })) }],
});
writeFileSync(`${dir}/resume.docx`, await Packer.toBuffer(doc));

// scanned.pdf: a page that is only an image of a resume, like a scan.
const png = readFileSync(`${dir}/scan.png`).toString('base64');
const pdf = pdfMake.createPdf({ content: [{ image: `data:image/png;base64,${png}`, width: 500 }] });
writeFileSync(`${dir}/scanned.pdf`, Buffer.from(await pdf.getBuffer()));
console.log('fixtures written');
