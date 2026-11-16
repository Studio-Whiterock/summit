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
  if (el instanceof HTMLSelectElement) return 'select';
  if (el instanceof HTMLTextAreaElement) return 'text';
  if (!(el instanceof HTMLInputElement)) return 'custom';
  return el.type === 'file' || el.type === 'radio' || el.type === 'checkbox' ? el.type : 'text';
}

export function collectFields(root: ParentNode, o: CollectOptions = {}): DetectedField[] {
  const out: DetectedField[] = [];
  const groups = new Set<string>();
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
    const attrs = {
      name: el.getAttribute('name') ?? undefined,
      id: el.id || undefined,
      autocomplete: el.getAttribute('autocomplete') ?? undefined,
      type: input?.type,
    };

    if (kind === 'radio' || kind === 'checkbox') {
      const groupKey = attrs.name ?? el.id;
      if (groups.has(groupKey)) continue;
      groups.add(groupKey);
      const label =
        o.labelFor?.(el) || o.groupLabel?.(el) || el.closest('fieldset')?.querySelector('legend')?.textContent?.trim() || labelOf(el);
      out.push({ el, label, key: labelToKey(label, {}), kind, confidence: 'label' });
      continue;
    }

    const label = o.labelFor?.(el) || (custom ? o.groupLabel?.(el) : undefined) || labelOf(el) || o.groupLabel?.(el) || '';
    const exact = o.exact?.(el);
    if (exact !== undefined) out.push({ el, label, key: exact, kind, confidence: 'exact' });
    else out.push({ el, label, key: labelToKey(label, attrs), kind, confidence: 'label' });
  }
  return out;
}
