// Shared field discovery for the site adapters.
import { labelOf, labelToKey } from './labels';
import type { DetectedField, FieldKey, FieldKind } from './types';

export interface CollectOptions {
  /** A key from the site's own field id/name; undefined = not one the site defines. */
  exact?: (el: HTMLElement) => FieldKey | null | undefined;
  isCustom?: (el: HTMLElement) => boolean;
  include?: (el: HTMLElement) => boolean;
  /** Custom widgets that are not form controls, e.g. Workday's listbox buttons. */
  extra?: (root: ParentNode) => HTMLElement[];
  /** Question text for a radio/checkbox group or a widget. */
  groupLabel?: (el: HTMLElement) => string | undefined;
  /** The site's own label for any field, preferred over the generic lookup. */
  labelFor?: (el: HTMLElement) => string | undefined;
}

const SKIP_TYPES = new Set(['hidden', 'submit', 'button', 'search', 'image', 'reset']);

function kindOf(el: HTMLElement): FieldKind {
  if (el instanceof HTMLTextAreaElement) return 'textarea';
  if (el instanceof HTMLSelectElement) return 'select';
  if (!(el instanceof HTMLInputElement)) return 'custom';
  switch (el.type) {
    case 'email':
    case 'tel':
    case 'url':
    case 'file':
    case 'radio':
    case 'checkbox':
      return el.type;
    default:
      return 'text';
  }
}

export function collectFields(root: ParentNode, o: CollectOptions = {}): DetectedField[] {
  const out: DetectedField[] = [];
  const groups = new Map<string, DetectedField>();
  const elements = Array.from(root.querySelectorAll<HTMLElement>('input, select, textarea'));
  const extra = o.extra?.(root) ?? [];
  const all = [...elements, ...extra].sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));

  for (const el of all) {
    const input = el instanceof HTMLInputElement ? el : null;
    if (input && SKIP_TYPES.has(input.type)) continue;
    if (el.getAttribute('aria-hidden') === 'true' && input?.type !== 'file') continue;
    if (el.getAttribute('name') === 'g-recaptcha-response' || el.id.startsWith('g-recaptcha')) continue;
    if (o.include && !o.include(el)) continue;

    const custom = extra.includes(el) || el.getAttribute('role') === 'combobox' || !!o.isCustom?.(el);
    const kind: FieldKind = custom ? 'custom' : kindOf(el);
    const required = (el as HTMLInputElement).required || el.getAttribute('aria-required') === 'true';
    const attrs = {
      name: el.getAttribute('name') ?? undefined,
      id: el.id || undefined,
      autocomplete: el.getAttribute('autocomplete') ?? undefined,
      type: input?.type,
    };

    if (kind === 'radio' || kind === 'checkbox') {
      const groupKey = attrs.name ?? el.id;
      const existing = groups.get(groupKey);
      if (existing) {
        existing.required ||= required;
        continue;
      }
      const label =
        o.labelFor?.(el) || o.groupLabel?.(el) || el.closest('fieldset')?.querySelector('legend')?.textContent?.trim() || labelOf(el);
      const field: DetectedField = { el, label, key: labelToKey(label, {}), kind, required, confidence: 'label' };
      groups.set(groupKey, field);
      out.push(field);
      continue;
    }

    const label = o.labelFor?.(el) || (custom ? o.groupLabel?.(el) : undefined) || labelOf(el) || o.groupLabel?.(el) || '';
    const exact = o.exact?.(el);
    if (exact !== undefined) out.push({ el, label, key: exact, kind, required, confidence: 'exact' });
    else out.push({ el, label, key: labelToKey(label, attrs), kind, required, confidence: 'label' });
  }
  return out;
}
