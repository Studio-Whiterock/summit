// Kept apart from job.ts so the background service worker doesn't load the PDF and AI code.
import { db } from '../storage/db';
import { requestSync } from '../sync/queue';

/** The user left the job: an approved resume is now considered sent and never changes again. */
export async function freezeJob(jobKey: string): Promise<void> {
  const ctx = await db.jobs.get(jobKey);
  if (!ctx?.variantId) return;
  const v = await db.variants.get(ctx.variantId);
  if (v?.status === 'approved') {
    await db.variants.put({ ...v, status: 'sent', updatedAt: new Date().toISOString() });
    requestSync('sent');
  }
}

/**
 * After a browser restart no job is open in any tab, so every approved resume counts as sent (spec §7.3).
 * Returns how many were frozen.
 */
export async function freezeAllApproved(): Promise<number> {
  const approved = await db.variants.where('status').equals('approved').toArray();
  if (!approved.length) return 0;
  const at = new Date().toISOString();
  await db.variants.bulkPut(approved.map((v) => ({ ...v, status: 'sent' as const, updatedAt: at })));
  requestSync('sent');
  return approved.length;
}
