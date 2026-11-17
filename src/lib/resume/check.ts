// Reads a PDF back the way an ATS parser would and checks it against the skill's rules (spec §8.3).
// pdf.js, configured for both the extension (bundled worker) and Node tests (built-in fake worker).
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.mjs?url';
import { plain, type ResumeDoc } from './parse';

if (typeof window !== 'undefined' && !pdfjs.GlobalWorkerOptions.workerSrc) {
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
}

export interface PdfText {
  pages: number;
  lines: string[];
  pageSize: { width: number; height: number };
  title: string | null;
}

export interface PdfCheck {
  pages: number;
  overTarget: boolean;
  problems: string[];
  text: string;
}

interface Item {
  str: string;
  x: number;
  y: number;
  width: number;
}

/** Text items grouped into lines by page and baseline, left to right, with a space where there's a visible gap. */
export async function extractPdfText(pdf: Uint8Array): Promise<PdfText> {
  const task = pdfjs.getDocument({ data: pdf.slice(), useSystemFonts: false });
  const doc = await task.promise;
  try {
    const lines: string[] = [];
    let pageSize = { width: 0, height: 0 };
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      if (p === 1) {
        const [x0, y0, x1, y1] = page.view as [number, number, number, number];
        pageSize = { width: Math.round((x1 - x0) * 100) / 100, height: Math.round((y1 - y0) * 100) / 100 };
      }
      const content = await page.getTextContent();
      const items: Item[] = [];
      for (const it of content.items) {
        if (!('str' in it) || !it.str) continue;
        items.push({ str: it.str, x: it.transform[4] as number, y: it.transform[5] as number, width: it.width });
      }
      const rows: Item[][] = [];
      for (const it of items.sort((a, b) => b.y - a.y || a.x - b.x)) {
        const row = rows.find((r) => Math.abs(r[0]!.y - it.y) < 2);
        if (row) row.push(it);
        else rows.push([it]);
      }
      for (const row of rows) {
        row.sort((a, b) => a.x - b.x);
        let text = '';
        let end = -Infinity;
        for (const it of row) {
          if (text && it.x - end > 1 && !/\s$/.test(text) && !/^\s/.test(it.str)) text += ' ';
          text += it.str;
          end = it.x + it.width;
        }
        const clean = text.replace(/\s+/g, ' ').trim();
        if (clean) lines.push(clean);
      }
    }
    const meta = await doc.getMetadata().catch(() => null);
    const title = (meta?.info as { Title?: string } | undefined)?.Title ?? null;
    return { pages: doc.numPages, lines, pageSize, title };
  } finally {
    await task.destroy();
  }
}

export async function checkResumePdf(doc: ResumeDoc, pdf: Uint8Array, pageTarget: 1 | 2): Promise<PdfCheck> {
  const { pages, lines } = await extractPdfText(pdf);
  const problems: string[] = driftProblems(doc);

  for (const section of doc.sections) {
    for (const b of section.blocks) {
      if (b.type === 'entry') {
        const title = plain(b.title);
        if (!b.dates) {
          problems.push(`"${title} | ${plain(b.org)}" has no dates on its header line.`);
        } else {
          const dates = plain(b.dates);
          if (!lines.some((l) => l.includes(title) && l.includes(dates))) {
            problems.push(`"${title}" and its dates are not on the same line.`);
          }
        }
      } else if (b.type === 'skill') {
        const label = plain(b.label);
        const first = plain(b.value).split(',')[0]!.trim();
        if (!lines.some((l) => l.startsWith(`${label}:`) && l.includes(first))) {
          problems.push(`Skill row "${label}" doesn't read as one line with its label.`);
        }
      }
    }
  }

  return { pages, overTarget: pages > pageTarget, problems, text: lines.join('\n') };
}

const MD_LINK = /\[[^\]]+\]\([^)]+\)/;
const HTML_TAG = /<\/?[a-z][^>]*>/i;

/** Markdown outside the skill's subset prints literally in the PDF an ATS reads (skill/format.md). */
export function driftProblems(doc: ResumeDoc): string[] {
  const out: string[] = [];
  for (const c of doc.contact) {
    const t = plain(c);
    if (MD_LINK.test(t)) out.push(`"${t.match(MD_LINK)![0]}" in the contact line is a Markdown link; write the address as plain text.`);
  }
  for (const section of doc.sections) {
    const skills = section.heading.toLowerCase().includes('skill');
    for (const b of section.blocks) {
      if (b.type === 'para') {
        const t = plain(b.content);
        if (/^#{1,6}\s/.test(t)) out.push(`"${t}" is a heading level the format does not support.`);
        else if (/^\|.*\|$/.test(t)) out.push(`"${t}" looks like a table; tables are not supported.`);
        else if (MD_LINK.test(t) || HTML_TAG.test(t)) out.push(`"${t}" contains HTML or a Markdown link that will print literally.`);
      } else if (skills && b.type === 'bullet') {
        out.push(`"${plain(b.content)}" in ${section.heading} has no bold label, so it is not a skill row.`);
      } else if (b.type === 'bullet' && (MD_LINK.test(plain(b.content)) || HTML_TAG.test(plain(b.content)))) {
        out.push(`"${plain(b.content)}" contains HTML or a Markdown link that will print literally.`);
      }
    }
  }
  return out;
}
