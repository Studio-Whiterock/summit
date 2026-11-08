// Turns an uploaded resume or supporting document into plain text (spec §5.1 step 4).
import mammoth from 'mammoth';
import { extractPdfText } from '../resume/check';

export class IngestError extends Error {
  constructor(
    readonly kind: 'unsupported' | 'no_text' | 'too_large',
    message: string,
  ) {
    super(message);
    this.name = 'IngestError';
  }
}

const MAX_BYTES = 10 * 1024 * 1024;
const MIN_CHARS = 40;

function kindOf(file: File): 'pdf' | 'docx' | 'text' | null {
  const name = file.name.toLowerCase();
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (file.type.includes('wordprocessingml') || name.endsWith('.docx')) return 'docx';
  if (file.type.startsWith('text/') || /\.(md|markdown|txt)$/.test(name)) return 'text';
  return null;
}

export async function extractText(file: File): Promise<{ text: string }> {
  const kind = kindOf(file);
  if (!kind) throw new IngestError('unsupported', 'summit reads PDF, Word (.docx), Markdown and plain text files.');
  if (file.size > MAX_BYTES) throw new IngestError('too_large', 'That file is over 10 MB.');

  const buf = await file.arrayBuffer();
  let text: string;
  if (kind === 'pdf') {
    text = (await extractPdfText(new Uint8Array(buf))).lines.join('\n');
  } else if (kind === 'docx') {
    // Node's mammoth build reads `buffer`, the browser build reads `arrayBuffer`.
    const input = { arrayBuffer: buf, buffer: buf } as unknown as Parameters<typeof mammoth.extractRawText>[0];
    text = (await mammoth.extractRawText(input)).value;
  } else {
    text = new TextDecoder().decode(buf);
  }

  if (kind !== 'text' && text.replace(/\s/g, '').length < MIN_CHARS) {
    throw new IngestError('no_text', 'This file has no readable text (it may be a scan). Try a Word, Markdown or text version.');
  }
  return { text: text.trim() };
}
