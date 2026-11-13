// Fills a supported application form from the profile and the approved resume (spec §8.4).
// Never clicks, never submits; every touched field is marked for the user to review.
import { isReadOnly } from '../sites/detect';
import type { Profile, SiteId } from '../types';
import { ashby } from './adapters/ashby';
import { greenhouse } from './adapters/greenhouse';
import { lever } from './adapters/lever';
import { workday } from './adapters/workday';
import { mark, setFieldValue, setFileInput, setSelectValue } from './dom';
import { authAnswer, valueFor } from './labels';
import type { DetectedField, FieldReport, FieldStatus } from './types';

export { watchWorkdaySteps } from './adapters/workday';

export interface FormAdapter {
  site: SiteId;
  findFields(doc: Document): DetectedField[];
}

export class ReadOnlySiteError extends Error {
  constructor(site: SiteId) {
    super(site === 'generic' ? "summit doesn't fill forms on this site." : 'summit only reads postings on this site; it never fills its forms.');
    this.name = 'ReadOnlySiteError';
  }
}

const ADAPTERS: Partial<Record<SiteId, FormAdapter>> = { greenhouse, lever, ashby, workday };

function adapterFor(site: SiteId): FormAdapter {
  const a = ADAPTERS[site];
  if (!a || isReadOnly(site)) throw new ReadOnlySiteError(site);
  return a;
}

export function findFields(doc: Document, site: SiteId): DetectedField[] {
  return adapterFor(site).findFields(doc);
}

/** Hidden inputs (styled upload widgets) are marked on their nearest visible container. */
function markTarget(el: HTMLElement): HTMLElement {
  let cur: HTMLElement | null = el;
  while (cur && cur !== el.ownerDocument.body) {
    const r = cur.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return cur;
    cur = cur.parentElement;
  }
  return el;
}

function fillOne(f: DetectedField, profile: Profile, resume: File): { status: FieldStatus; value?: string } {
  if (f.key === 'resume' && f.kind === 'file') {
    setFileInput(f.el as HTMLInputElement, resume);
    return { status: f.confidence === 'exact' ? 'filled' : 'check', value: resume.name };
  }
  if (f.key === 'resume') {
    // A file the site already shows as attached (a chip, not an input). Removing it takes a click, which summit never does.
    const attached = f.el.textContent?.trim();
    if (attached === resume.name) return { status: 'filled', value: attached };
    return { status: 'you', ...(attached ? { value: `Remove ${attached}, then Fill again` } : {}) };
  }
  if (f.key === null || f.kind === 'custom' || f.kind === 'checkbox') return { status: 'you' };
  // Locked by the site (MyGreenhouse fixes the account email): leave it, but show the user what it says.
  if ((f.el as HTMLInputElement).disabled) return { status: 'check', ...((f.el as HTMLInputElement).value ? { value: (f.el as HTMLInputElement).value } : {}) };
  const value = f.key === 'workAuth' || f.key === 'sponsorship' ? authAnswer(f.key, f.label, profile) : valueFor(f.key, profile);
  if (!value) return { status: 'you' };
  // Answers summit can't be sure about, and free-form places, are always for the user to look at.
  const sure = f.confidence === 'exact' && !['location', 'city', 'workAuth', 'sponsorship'].includes(f.key);

  if (f.kind === 'radio') {
    const radios = Array.from(f.el.ownerDocument.querySelectorAll<HTMLInputElement>(`input[type="radio"][name="${CSS.escape((f.el as HTMLInputElement).name)}"]`));
    const match = radios.find((r) => (r.labels?.[0]?.textContent ?? r.value).trim().toLowerCase() === value.toLowerCase());
    if (!match) return { status: 'you' };
    match.checked = true;
    match.dispatchEvent(new Event('change', { bubbles: true }));
    return { status: 'check', value };
  }
  if (f.kind === 'select') {
    return setSelectValue(f.el as HTMLSelectElement, value) ? { status: sure ? 'filled' : 'check', value } : { status: 'you' };
  }
  const input = f.el as HTMLInputElement | HTMLTextAreaElement;
  if (input.value && input.value !== value) return { status: 'check', value: input.value };
  setFieldValue(input, value);
  return { status: sure ? 'filled' : 'check', value };
}

export function fillForm(doc: Document, site: SiteId, profile: Profile, resume: File): FieldReport[] {
  const fields = findFields(doc, site);
  return fields.map((f, index) => {
    const r = fillOne(f, profile, resume);
    mark(markTarget(f.el), r.status);
    return { index, label: f.label, status: r.status, ...(r.value !== undefined ? { value: r.value } : {}) };
  });
}

export function replaceResume(doc: Document, site: SiteId, resume: File): boolean {
  const field = findFields(doc, site).find((f) => f.key === 'resume' && f.kind === 'file');
  if (!field) return false;
  setFileInput(field.el as HTMLInputElement, resume);
  return true;
}
