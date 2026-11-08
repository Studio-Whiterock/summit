import { db } from '../storage/db';
import { requestSync } from '../sync/queue';
import type { BaseResume } from '../types';

export function getBaseResume(language: string): Promise<BaseResume | undefined> {
  return db.baseResumes.get(language);
}

export async function putBaseResume(r: BaseResume): Promise<void> {
  await db.baseResumes.put(r);
  requestSync('memory');
}

export async function deleteBaseResume(language: string): Promise<void> {
  await db.baseResumes.delete(language);
  requestSync('memory');
}

export function listBaseResumes(): Promise<BaseResume[]> {
  return db.baseResumes.toArray();
}

/**
 * The approved base resume in the posting's language, else the English one, else any approved one.
 * The tailored resume is written in the language of the one picked; summit never translates.
 */
export async function pickBaseResume(postingLang: string): Promise<{ resume: BaseResume; fallback: boolean } | null> {
  const exact = await db.baseResumes.get(postingLang);
  if (exact?.approved) return { resume: exact, fallback: false };
  const en = await db.baseResumes.get('en');
  if (en?.approved) return { resume: en, fallback: postingLang !== 'en' };
  const any = (await db.baseResumes.toArray()).find((r) => r.approved);
  return any ? { resume: any, fallback: true } : null;
}
