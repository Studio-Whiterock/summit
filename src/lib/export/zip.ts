// "Export all" and "Delete all data" (spec §11).
import JSZip from 'jszip';
import { db } from '../storage/db';
import { buildSyncFiles } from '../sync/files';

export async function exportAll(): Promise<Blob> {
  const zip = new JSZip();
  for (const f of await buildSyncFiles()) zip.file(f.path, f.content);
  const used = new Set<string>();
  for (const d of await db.supportingDocs.toArray()) {
    const dot = d.name.lastIndexOf('.');
    const [stem, ext] = dot > 0 ? [d.name.slice(0, dot), d.name.slice(dot)] : [d.name, ''];
    let name = d.name;
    for (let n = 2; used.has(name); n++) name = `${stem}-${n}${ext}`;
    used.add(name);
    zip.file(`sources/${name}.txt`, d.text);
  }
  return zip.generateAsync({ type: 'blob', mimeType: 'application/zip' });
}

/** Removes everything summit stored on this device. */
export async function deleteAllData(): Promise<void> {
  await db.delete();
  await db.open();
  await browser.storage.local.clear();
}
