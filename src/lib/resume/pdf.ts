// Renders the resume with pdfmake using the layout of the skill's build_resume.py (spec §8.2).
// Real text only; no tables or columns; dates stay on the title line; hyphenated words never wrap.
import pdfMake from 'pdfmake/build/pdfmake';
import type { Content, ContentText, TDocumentDefinitions } from 'pdfmake/interfaces';
import type { Paper } from '../types';
import { ensureFonts, FONT_FAMILY } from './fonts';
import type { Block, Inline, ResumeDoc } from './parse';

const PX = 0.75; // the skill's CSS is in px; 1px prints as 0.75pt
const PAGE = { letter: { size: 'LETTER', width: 612 }, a4: { size: 'A4', width: 595.28 } } as const;
const MARGIN_X = 36; // 0.5in
const MARGIN_Y = 32.4; // 0.45in
// Letters and digits in any script: \w and \b are ASCII-only even with the u flag.
const HYPHENATED = /[\p{L}\p{N}_]+(?:-[\p{L}\p{N}_]+)+/gu;
// pdfmake's lineHeight multiplies the font's own line height; Noto Sans's is 1.362em (ascender 1069, descender 293).
const LINE_HEIGHT = 1.32 / 1.362;

/** Inline runs → pdfmake text runs, with hyphenated words as unbreakable runs (a hyphen at a wrap is lost on extraction). */
function runs(inline: Inline, extra: Partial<ContentText> = {}): ContentText[] {
  const out: ContentText[] = [];
  for (const r of inline) {
    const style = { ...extra, ...(r.bold ? { bold: true } : {}), ...(r.italic ? { italics: true } : {}) };
    let last = 0;
    for (const m of r.text.matchAll(HYPHENATED)) {
      if (m.index > last) out.push({ text: r.text.slice(last, m.index), ...style });
      out.push({ text: m[0], noWrap: true, ...style });
      last = m.index + m[0].length;
    }
    if (last < r.text.length) out.push({ text: r.text.slice(last), ...style });
  }
  return out;
}

function sectionHeading(text: string, width: number): Content {
  return {
    stack: [
      { text: text.toUpperCase(), fontSize: 10.2, bold: true, characterSpacing: 0.5 * PX },
      { canvas: [{ type: 'line', x1: 0, y1: 1, x2: width, y2: 1, lineWidth: 1.2 * PX, lineColor: '#111' }] },
    ],
    margin: [0, 9 * PX, 0, 4 * PX],
  };
}

function bullet(content: Inline): Content {
  return { ul: [{ text: runs(content) }], margin: [0, 0, 0, 1 * PX], unbreakable: true };
}

function tech(content: Inline): Content {
  return { text: runs(content), fontSize: 8.6, italics: true, color: '#444', margin: [0, 2 * PX, 0, 3 * PX] };
}

function entryHeader(b: Extract<Block, { type: 'entry' }>): Content[] {
  const head: ContentText[] = [...runs(b.title), { text: ' | ' }, ...runs(b.org)];
  if (b.dates) head.push({ text: ' | ' }, ...runs(b.dates, { bold: true }));
  const out: Content[] = [{ text: head, margin: [0, 6 * PX, 0, 0] }];
  if (b.location) out.push({ text: runs(b.location), italics: true, color: '#333' });
  return out;
}

/** One section's blocks, grouped so an entry header stays with its first bullet and a tech line with the bullet above. */
function sectionBody(blocks: Block[]): Content[] {
  const out: Content[] = [];
  let i = 0;
  while (i < blocks.length) {
    const b = blocks[i]!;
    if (b.type === 'entry') {
      const group: Content[] = entryHeader(b);
      const next = blocks[i + 1];
      if (next && (next.type === 'bullet' || next.type === 'tech')) {
        group.push(next.type === 'bullet' ? bullet(next.content) : tech(next.content));
        i++;
      }
      out.push({ stack: group, unbreakable: true });
    } else if (b.type === 'bullet' && blocks[i + 1]?.type === 'tech') {
      const t = blocks[i + 1] as Extract<Block, { type: 'tech' }>;
      out.push({ stack: [bullet(b.content), tech(t.content)], unbreakable: true });
      i++;
    } else if (b.type === 'bullet') {
      out.push(bullet(b.content));
    } else if (b.type === 'tech') {
      out.push(tech(b.content));
    } else if (b.type === 'skill') {
      out.push({ text: [...runs(b.label, { bold: true }), { text: ': ', bold: true }, ...runs(b.value)], margin: [0, 0, 0, 1 * PX] });
    } else {
      out.push({ text: runs(b.content), margin: [0, 0, 0, 3 * PX] });
    }
    i++;
  }
  return out;
}

export function resumeDocDefinition(doc: ResumeDoc, opts: { paper: Paper }): TDocumentDefinitions {
  const page = PAGE[opts.paper];
  const width = page.width - 2 * MARGIN_X;
  const content: Content[] = [{ text: runs([{ text: doc.name }]), fontSize: 19, bold: true, margin: [0, 0, 0, 2 * PX] }];
  for (const line of doc.contact) content.push({ text: runs(line), fontSize: 8.8, color: '#333' });
  if (doc.contact.length) (content[content.length - 1] as ContentText).margin = [0, 0, 0, 6 * PX];

  for (const section of doc.sections) {
    const body = sectionBody(section.blocks);
    // A heading is never left alone at the bottom of a page.
    content.push({ stack: [sectionHeading(section.heading, width), ...body.slice(0, 1)], unbreakable: true }, ...body.slice(1));
  }

  return {
    info: { title: `${doc.name} - Resume` },
    pageSize: page.size,
    pageMargins: [MARGIN_X, MARGIN_Y, MARGIN_X, MARGIN_Y],
    content,
    defaultStyle: { font: FONT_FAMILY, fontSize: 9.4, lineHeight: LINE_HEIGHT, color: '#111' },
  };
}

export async function renderResumePdf(doc: ResumeDoc, opts: { paper: Paper }): Promise<Uint8Array> {
  await ensureFonts();
  const buffer = await pdfMake.createPdf(resumeDocDefinition(doc, opts)).getBuffer();
  return new Uint8Array(buffer);
}
