import type { ResumeDoc } from './parse';

const SPECIAL: Record<string, string> = { ı: 'i', ß: 'ss', ø: 'o', æ: 'ae', œ: 'oe', đ: 'd', ł: 'l', þ: 'th' };

/** ASCII kebab-case, e.g. "Çağrı Şahin" → "cagri-sahin". */
export function slugify(s: string): string {
  const folded = s
    .toLowerCase()
    .replace(/[ıßøæœđłþ]/g, (c) => SPECIAL[c]!)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '');
  const slug = folded.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return slug || 'x';
}

/** `<slug>-resume-<company>`, with -2, -3… when that name is already used. */
export function variantFileBase(slug: string, company: string, taken: Set<string>): string {
  const base = `${slug}-resume-${slugify(company)}`;
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

export function baseResumeFileName(lang: string): string {
  return lang === 'en' ? 'base-resume.md' : `base-resume.${lang}.md`;
}

/** The skill's default: 1 page under ~10 years of experience, otherwise 2. */
export function defaultPageTarget(doc: ResumeDoc, now: Date): 1 | 2 {
  const years: number[] = [];
  for (const section of doc.sections) {
    if (!section.heading.toLowerCase().includes('experience')) continue;
    for (const block of section.blocks) {
      if (block.type !== 'entry' || !block.dates) continue;
      const text = block.dates.map((r) => r.text).join('');
      for (const m of text.matchAll(/\b(19|20)\d{2}\b/g)) years.push(Number(m[0]));
    }
  }
  if (!years.length) return 1;
  return now.getFullYear() - Math.min(...years) >= 10 ? 2 : 1;
}
