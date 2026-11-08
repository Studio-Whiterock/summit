// The files summit keeps in each destination (spec §9). One-way: summit's local data is the source of truth.
import { ledgerMd } from '../memory/facts';
import { baseResumeFileName, slugify } from '../resume/naming';
import { db } from '../storage/db';
import type { Application, Variant } from '../types';
import type { SyncFile } from './types';

const MD = 'text/markdown';

/** RFC 4180 CSV with CRLF line endings. */
export function toCsv(rows: string[][]): string {
  const cell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return rows.map((r) => r.map(cell).join(',') + '\r\n').join('');
}

export async function buildSyncFiles(): Promise<SyncFile[]> {
  const files: SyncFile[] = [];
  for (const r of await db.baseResumes.toArray()) {
    if (r.approved) files.push({ path: `memory/${baseResumeFileName(r.language)}`, content: r.markdown, mime: MD });
  }
  files.push({ path: 'memory/facts.md', content: await ledgerMd(), mime: MD });

  const variants = (await db.variants.toArray()).filter((v) => v.status !== 'draft');
  for (const v of variants) {
    files.push({ path: `resumes/${v.fileBase}.md`, content: v.markdown, mime: MD });
    if (v.pdf) files.push({ path: `resumes/${v.fileBase}.pdf`, content: v.pdf, mime: 'application/pdf' });
  }

  const byId = new Map(variants.map((v) => [v.id, v]));
  const apps = (await db.applications.orderBy('preparedAt').toArray()) as Application[];
  const rows = apps.map((a) => [a.company, a.role, a.preparedAt, a.postingUrl, byId.get(a.variantId) ? `${byId.get(a.variantId)!.fileBase}.pdf` : '']);
  files.push({ path: 'applications.csv', content: toCsv([['company', 'role', 'date', 'posting_url', 'resume_file'], ...rows]), mime: 'text/csv' });
  return files;
}

const yamlString = (s: string) => JSON.stringify(s);

/** One note per application with properties, so Obsidian can list and query them. */
export function buildObsidianNotes(apps: Application[], variants: Variant[]): SyncFile[] {
  const byId = new Map(variants.map((v) => [v.id, v]));
  return apps.map((a) => {
    const v = byId.get(a.variantId);
    const props = [
      `company: ${yamlString(a.company)}`,
      `role: ${yamlString(a.role)}`,
      `date: ${a.preparedAt}`,
      `url: ${yamlString(a.postingUrl)}`,
      ...(v ? [`resume: ${yamlString(`[[${v.fileBase}.pdf]]`)}`] : []),
    ];
    return {
      // Named after the resume (unique per application, stable when re-approved on another day).
      path: `applications/${v ? v.fileBase : `${slugify(a.company)}-${slugify(a.role)}-${a.id.slice(0, 8)}`}.md`,
      content: `---\n${props.join('\n')}\n---\n\n# ${a.role} at ${a.company}\n`,
      mime: MD,
    };
  });
}
