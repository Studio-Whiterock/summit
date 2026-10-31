// The facts ledger: the skill's facts.md, stored as entries and rendered back for prompts and sync (spec §7.2).
import { today } from '../dates';
import { db } from '../storage/db';
import { preferences } from '../storage/settings';
import { requestSync } from '../sync/queue';
import type { FactDraft, FactEntry, FactKind, Preferences } from '../types';

export async function addFact(d: FactDraft, origin: FactEntry['origin'], date: string = today()): Promise<FactEntry> {
  const entry: FactEntry = { id: crypto.randomUUID(), ...d, date, origin };
  await db.facts.put(entry);
  requestSync('memory');
  return entry;
}

export async function updateFact(id: string, patch: Partial<Omit<FactEntry, 'id'>>): Promise<void> {
  await db.facts.update(id, patch);
  requestSync('memory');
}

export async function deleteFact(id: string): Promise<void> {
  await db.facts.delete(id);
  requestSync('memory');
}

export async function listFacts(): Promise<FactEntry[]> {
  return (await db.facts.toArray()).sort((a, b) => a.date.localeCompare(b.date));
}

export async function knownTopics(): Promise<Set<string>> {
  const facts = await db.facts.toArray();
  return new Set(facts.flatMap((f) => (f.topic ? [f.topic.toLowerCase()] : [])));
}

function line(f: FactEntry): string {
  if (f.role) return `- ${f.date} (${f.role}): ${f.text}`;
  if (f.kind === 'confirmed') return `- ${f.date} (no specific role): ${f.text}`;
  return `- ${f.date}: ${f.text}`;
}

function list(facts: FactEntry[], kind: FactKind): string[] {
  return facts.filter((f) => f.kind === kind).map(line);
}

/** facts.md in the layout of skill/facts-template.md. */
export function renderFactsMd(facts: FactEntry[], prefs: Preferences, sentFiles: string[]): string {
  const preferences = [
    ...(prefs.contactLine ? [`- Contact line: \`${prefs.contactLine}\``] : []),
    `- Page target: ${prefs.pageTarget}`,
    `- Paper: ${prefs.paper}`,
    ...(prefs.slug ? [`- File slug: \`${prefs.slug}\``] : []),
    ...list(facts, 'preference'),
  ];
  const section = (heading: string, lines: string[]) => [`## ${heading}`, '', ...lines, ''];
  return [
    '# Facts ledger',
    '',
    'Read this before tailoring a resume. Where this file and the base resume disagree, this file wins.',
    '',
    ...section('Preferences', preferences),
    ...section('Corrections (the base resume is wrong or out of date)', list(facts, 'correction')),
    ...section('Confirmed facts missing from the base resume', list(facts, 'confirmed')),
    ...section('Never claim', list(facts, 'never_claim')),
    ...section("Already sent (don't modify)", sentFiles.map((f) => `- ${f}`)),
  ].join('\n');
}

/** facts.md as prompts and destinations see it: the ledger plus the resumes already sent. */
export async function ledgerMd(): Promise<string> {
  const sent = await db.variants.where('status').equals('sent').toArray();
  return renderFactsMd(await listFacts(), await preferences.getValue(), sent.map((v) => `${v.fileBase}.md`));
}
