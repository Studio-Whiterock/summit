import { describe, expect, it } from 'vitest';
import { mdToNotionBlocks } from '../../../src/lib/sync/mdToNotion';
import { exampleResume } from '../../../src/lib/skill';

describe('mdToNotionBlocks', () => {
  it('maps headings, bullets and bold runs', () => {
    const blocks = mdToNotionBlocks(exampleResume) as { type: string; [k: string]: unknown }[];
    expect(blocks[0]).toEqual({ object: 'block', type: 'heading_1', heading_1: { rich_text: [{ type: 'text', text: { content: 'Alex Example' } }] } });
    expect(blocks.filter((b) => b.type === 'heading_2').length).toBe(6);
    const skill = blocks.find((b) => b.type === 'bulleted_list_item') as unknown as { bulleted_list_item: { rich_text: unknown[] } };
    expect(skill.bulleted_list_item.rich_text).toEqual([
      { type: 'text', text: { content: 'Languages' }, annotations: { bold: true } },
      { type: 'text', text: { content: ': Go, Python, SQL, TypeScript (basic)' } },
    ]);
    expect(blocks.some((b) => b.type === 'paragraph')).toBe(true);
  });

  it('splits text over 2,000 characters into several rich text items', () => {
    const [block] = mdToNotionBlocks('x'.repeat(4500)) as { paragraph: { rich_text: { text: { content: string } }[] } }[];
    expect(block!.paragraph.rich_text.map((r) => r.text.content.length)).toEqual([2000, 2000, 500]);
  });

  it('skips blank lines', () => {
    expect(mdToNotionBlocks('a\n\n\nb')).toHaveLength(2);
  });
});
