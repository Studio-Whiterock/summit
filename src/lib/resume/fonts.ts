// Noto Sans (OFL, public/fonts) covers Latin incl. Turkish, Cyrillic and Greek (spec §8.2).
import pdfMake from 'pdfmake/build/pdfmake';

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

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function ensureFonts(): Promise<void> {
  ready ??= (async () => {
    const vfs: Record<string, string> = {};
    for (const file of Object.values(FILES)) vfs[file] = toBase64(await loader(file));
    pdfMake.addVirtualFileSystem(vfs);
    pdfMake.setFonts({ [FONT_FAMILY]: { ...FILES } });
  })();
  return ready;
}
