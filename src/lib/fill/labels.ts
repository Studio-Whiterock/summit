// Matching form fields to profile values by their labels and attributes (English-first).
import type { Profile } from '../types';
import type { FieldKey } from './types';

const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').replace(/\s*\*\s*$/, '').trim();

const GENERIC = /^(attach|upload|browse|choose( a)? file|select( a)? file|drop files?)\b/i;

/** The visible label of a form control. */
export function labelOf(el: HTMLElement): string {
  const own = ownLabel(el);
  if (own && !GENERIC.test(own)) return own;
  // "Attach" buttons inside an upload widget: the widget's group label names the field.
  const group = el.parentElement?.closest('[aria-labelledby]');
  const groupLabel = group ? ownLabel(group as HTMLElement) : '';
  return groupLabel || own;
}

function ownLabel(el: HTMLElement): string {
  const doc = el.ownerDocument;
  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const t = labelledBy
      .split(/\s+/)
      .map((id) => doc.getElementById(id)?.textContent ?? '')
      .join(' ');
    if (clean(t)) return clean(t);
  }
  if (el.id) {
    const forLabel = doc.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (forLabel && clean(forLabel.textContent)) return clean(forLabel.textContent);
  }
  const wrapping = el.closest('label');
  if (wrapping) {
    const copy = wrapping.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('input, select, textarea').forEach((c) => c.remove());
    if (clean(copy.textContent)) return clean(copy.textContent);
  }
  return clean(el.getAttribute('aria-label') ?? el.getAttribute('placeholder') ?? el.getAttribute('title') ?? '');
}

const AUTOCOMPLETE: Record<string, FieldKey> = {
  'given-name': 'firstName',
  'family-name': 'lastName',
  name: 'fullName',
  email: 'email',
  tel: 'phone',
  'tel-national': 'phone',
  'address-level2': 'city',
  country: 'country',
  'country-name': 'country',
};

// Order matters: specific patterns before general ones.
const PATTERNS: [RegExp, FieldKey][] = [
  [/authori[sz]ed to work|legally (authori[sz]ed|eligible)|right to work|eligible to work|work permit/i, 'workAuth'],
  [/sponsor/i, 'sponsorship'],
  [/linked\s?in/i, 'linkedin'],
  [/git\s?hub/i, 'github'],
  [/portfolio|personal (web)?site|^website\b|^web ?site|blog/i, 'portfolio'],
  [/e-?mail/i, 'email'],
  [/phone|mobile|telephone|cell/i, 'phone'],
  [/\b(first|given)\s*name|^vorname|^prénom/i, 'firstName'],
  [/\b(last|family)\s*name|surname|^nachname/i, 'lastName'],
  [/^(current |your )?country( of residence)?$/i, 'country'],
  [/^(current |your )?(city|town)$/i, 'city'],
  [/^(current |your |preferred )?location$|^where (are you|do you) (based|located|live)\??$/i, 'location'],
  [/^(full |legal |your )?name$/i, 'fullName'],
];

export function labelToKey(
  label: string,
  attrs: { name?: string; id?: string; autocomplete?: string; type?: string },
): FieldKey | null {
  const text = clean(label);
  if (attrs.type === 'file') return /resume|\bcv\b|curriculum/i.test(`${text} ${attrs.name ?? ''} ${attrs.id ?? ''}`) ? 'resume' : null;
  const ac = attrs.autocomplete?.toLowerCase().split(/\s+/).at(-1);
  if (ac && AUTOCOMPLETE[ac]) return AUTOCOMPLETE[ac]!;
  if (attrs.type === 'email') return 'email';
  if (attrs.type === 'tel') return 'phone';
  // Long labels are questions; only the work-authorization patterns are worded as questions.
  const patterns = text.length > 60 ? PATTERNS.slice(0, 2) : PATTERNS;
  for (const [re, key] of patterns) if (re.test(text)) return key;
  const id = `${attrs.name ?? ''} ${attrs.id ?? ''}`;
  if (/first_?name|fname/i.test(id)) return 'firstName';
  if (/last_?name|lname/i.test(id)) return 'lastName';
  return null;
}

export function valueFor(key: FieldKey, p: Profile): string | null {
  switch (key) {
    case 'firstName':
      return p.firstName || null;
    case 'lastName':
      return p.lastName || null;
    case 'fullName':
      return `${p.firstName} ${p.lastName}`.trim() || null;
    case 'email':
      return p.email || null;
    case 'phone':
      return p.phone || null;
    case 'location':
      return [p.city, p.country].filter(Boolean).join(', ') || null;
    case 'city':
      return p.city || null;
    case 'country':
      return p.country || null;
    case 'linkedin':
      return p.linkedin || null;
    case 'github':
      return p.github || null;
    case 'portfolio':
      return p.portfolio || null;
    case 'workAuth':
    case 'sponsorship':
      // Depends on which country the question asks about: see authAnswer.
      return null;
    case 'resume':
      return null;
  }
}

const ALIASES: Record<string, string[]> = {
  'united states': ['united states', 'united states of america', 'usa', 'u.s.a.', 'us', 'u.s.'],
  'united kingdom': ['united kingdom', 'uk', 'u.k.', 'great britain', 'britain'],
};

function namesCountry(label: string, country: string): boolean {
  const c = country.trim().toLowerCase();
  const names = ALIASES[c] ?? Object.values(ALIASES).find((a) => a.includes(c)) ?? [c];
  const text = ` ${label.toLowerCase().replace(/[?!,;:()]/g, ' ')} `;
  return names.some((n) => text.includes(` ${n} `) || text.includes(` the ${n} `));
}

/**
 * Work-authorization and sponsorship answers, given only when the question names a country the person listed.
 * Anything else is left for the person: a wrong answer here is a false statement to an employer.
 */
export function authAnswer(key: 'workAuth' | 'sponsorship', label: string, p: Profile): string | null {
  const wa = p.workAuthorization;
  if (!wa || !wa.authorizedIn.some((c) => namesCountry(label, c))) return null;
  if (key === 'workAuth') return 'Yes';
  return wa.needsSponsorship ? 'Yes' : 'No';
}
