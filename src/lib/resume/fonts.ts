// Noto Sans (OFL, public/fonts) covers Latin incl. Turkish, Cyrillic and Greek (spec §8.2).
import pdfMake from 'pdfmake/build/pdfmake';
import type { TVirtualFileSystem } from 'pdfmake/interfaces';

export const FONT_FAMILY = 'NotoSans';

const FILES = {
  normal: 'NotoSans-Regular.ttf',
  bold: 'NotoSans-Bold.ttf',
  italics: 'NotoSans-Italic.ttf',
  bolditalics: 'NotoSans-BoldItalic.ttf',
} as const;

type FontLoader = (file: string) => Promise<Uint8Array>;

// Packaged extension files, not network: chrome-extension:// URLs never leave the machine.
let loader: FontLoader = async (file) =>
  new Uint8Array(await (await fetch(browser.runtime.getURL(`/fonts/${file}` as '/'))).arrayBuffer());

let ready: Promise<void> | null = null;

export function setFontLoader(next: FontLoader): void {
  loader = next;
  ready = null;
}

export function ensureFonts(): Promise<void> {
  ready ??= (async () => {
    // pdfmake's VFS takes { data } entries as raw bytes (its Buffer ignores the encoding for byte arrays), so no base64 round trip.
    const vfs: Record<string, { data: Uint8Array }> = {};
    for (const file of Object.values(FILES)) vfs[file] = { data: await loader(file) };
    pdfMake.addVirtualFileSystem(vfs as unknown as TVirtualFileSystem);
    pdfMake.setFonts({ [FONT_FAMILY]: { ...FILES } });
  })();
  return ready;
}
