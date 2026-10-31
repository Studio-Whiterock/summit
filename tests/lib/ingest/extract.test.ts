// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { extractText, IngestError } from '../../../src/lib/ingest/extract';

const fixture = (name: string, type: string) =>
  new File([readFileSync(`tests/fixtures/ingest/${name}`)], name, { type });

describe('extractText', () => {
  it('reads the text of a PDF resume', async () => {
    const { text } = await extractText(fixture('resume.pdf', 'application/pdf'));
    expect(text).toContain('Alex Example');
    expect(text).toContain('Senior Backend Engineer | Northwind Analytics · Full-time | Mar 2021 – Present');
  });

  it('reads the text of a Word resume', async () => {
    const { text } = await extractText(
      fixture('resume.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
    );
    expect(text).toContain('Designed a Kafka-based ingestion platform that cut end-to-end event latency from 4 minutes to 6 seconds.');
  });

  it('reads Markdown and plain text as-is', async () => {
    const md = await extractText(fixture('resume.md', 'text/markdown'));
    expect(md.text.startsWith('# Alex Example')).toBe(true);
    const txt = await extractText(new File(['Plain resume text'], 'cv.txt', { type: 'text/plain' }));
    expect(txt.text).toBe('Plain resume text');
  });

  it('recognises files by extension when the browser gives no type', async () => {
    const { text } = await extractText(new File([readFileSync('tests/fixtures/ingest/resume.pdf')], 'cv.PDF'));
    expect(text).toContain('Alex Example');
  });

  it('refuses a scanned PDF with no text in it', async () => {
    await expect(extractText(fixture('scanned.pdf', 'application/pdf'))).rejects.toMatchObject({ kind: 'no_text' });
  });

  it('refuses unsupported file types', async () => {
    const err = await extractText(fixture('scan.png', 'image/png')).catch((e) => e);
    expect(err).toBeInstanceOf(IngestError);
    expect(err.kind).toBe('unsupported');
  });

  it('refuses files over 10 MB', async () => {
    const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'huge.pdf', { type: 'application/pdf' });
    await expect(extractText(big)).rejects.toMatchObject({ kind: 'too_large' });
  });
});
