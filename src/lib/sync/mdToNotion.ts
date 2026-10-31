// Markdown → Notion blocks, enough for resumes and the facts ledger: headings, bullets, paragraphs, bold and italic.
import { parseInline } from '../resume/parse';

const MAX_TEXT = 2000;

type RichText = { type: 'text'; text: { content: string }; annotations?: { bold?: boolean; italic?: boolean } };

function richText(s: string): RichText[] {
  const out: RichText[] = [];
  for (const run of parseInline(s)) {
    const annotations = run.bold || run.italic ? { ...(run.bold ? { bold: true } : {}), ...(run.italic ? { italic: true } : {}) } : undefined;
    for (let i = 0; i < run.text.length; i += MAX_TEXT) {
      out.push({ type: 'text', text: { content: run.text.slice(i, i + MAX_TEXT) }, ...(annotations ? { annotations } : {}) });
    }
  }
  return out;
}

const block = (type: string, text: string) => ({ object: 'block', type, [type]: { rich_text: richText(text) } });

export function mdToNotionBlocks(md: string): object[] {
  const blocks: object[] = [];
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (!line.trim()) continue;
    const h = line.match(/^(#{1,3}) (.*)$/);
    if (h) blocks.push(block(`heading_${h[1]!.length}`, h[2]!));
    else if (line.startsWith('- ')) blocks.push(block('bulleted_list_item', line.slice(2)));
    else blocks.push(block('paragraph', line));
  }
  return blocks;
}
