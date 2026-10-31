// Parses the skill's resume Markdown subset (skill/format.md), mirroring to_html() in the skill's build_resume.py.

export type Inline = { text: string; bold?: boolean; italic?: boolean }[];

export type Block =
  | { type: 'skill'; label: Inline; value: Inline }
  | { type: 'entry'; title: Inline; org: Inline; location?: Inline; dates?: Inline }
  | { type: 'bullet'; content: Inline }
  | { type: 'tech'; content: Inline }
  | { type: 'para'; content: Inline };

export interface ResumeDoc {
  name: string;
  contact: Inline[];
  sections: { heading: string; blocks: Block[] }[];
}

const SKILL_ROW = /^- \*\*(.+?)\*\*:\s*(.*)$/;
const TECH_LINE = /^- \*[^*].*\*$/;

export function parseInline(s: string): Inline {
  const runs: Inline = [];
  const re = /\*\*(.+?)\*\*|\*([^*]+?)\*/g;
  let last = 0;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    if (m.index > last) runs.push({ text: s.slice(last, m.index) });
    runs.push(m[1] !== undefined ? { text: m[1], bold: true } : { text: m[2]!, italic: true });
    last = re.lastIndex;
  }
  if (last < s.length) runs.push({ text: s.slice(last) });
  return runs;
}

export function plain(runs: Inline): string {
  return runs.map((r) => r.text).join('');
}

export function parseResume(md: string): ResumeDoc {
  const doc: ResumeDoc = { name: 'Resume', contact: [], sections: [] };
  let named = false;
  let section: ResumeDoc['sections'][number] | null = null;

  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (line.startsWith('# ')) {
      if (!named) {
        doc.name = line.slice(2).trim();
        named = true;
      }
    } else if (line.startsWith('## ')) {
      section = { heading: line.slice(3).trim(), blocks: [] };
      doc.sections.push(section);
    } else if (!line.trim()) {
      continue;
    } else if (!section) {
      doc.contact.push(parseInline(line));
    } else if (section.heading.toLowerCase().includes('skill') && SKILL_ROW.test(line)) {
      const [, label, value] = line.match(SKILL_ROW)!;
      section.blocks.push({ type: 'skill', label: parseInline(label!), value: parseInline(value!) });
    } else if (TECH_LINE.test(line)) {
      section.blocks.push({ type: 'tech', content: parseInline(line.slice(2)) });
    } else if (line.startsWith('- ')) {
      section.blocks.push({ type: 'bullet', content: parseInline(line.slice(2)) });
    } else if (line.startsWith('**') && line.includes(' | ')) {
      const parts = line.split(' | ').map((p) => p.trim());
      section.blocks.push({
        type: 'entry',
        title: parseInline(parts[0]!),
        org: parseInline(parts[1] ?? ''),
        ...(parts.length >= 4 ? { location: parseInline(parts[2]!) } : {}),
        ...(parts.length >= 3 ? { dates: parseInline(parts[parts.length - 1]!) } : {}),
      });
    } else {
      section.blocks.push({ type: 'para', content: parseInline(line) });
    }
  }
  return doc;
}
