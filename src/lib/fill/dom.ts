// Low-level page writes for form filling. They never click anything and never touch the page's own styling.
import type { FieldStatus } from './types';

/** Sets a value the way typing would, so frameworks that track input values (React, Vue) register it. */
export function setFieldValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** Chooses an option only when its text or value matches clearly; returns whether it did. */
export function setSelectValue(el: HTMLSelectElement, value: string): boolean {
  const want = norm(value);
  if (!want) return false;
  const i = Array.from(el.options).findIndex((o) => norm(o.text) === want || norm(o.value) === want);
  if (i < 0) return false;
  el.selectedIndex = i;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

export function setFileInput(el: HTMLInputElement, file: File): void {
  const dt = new DataTransfer();
  dt.items.add(file);
  el.files = dt.files;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

/* Whiterock Latte roles (success, warning, brand), fixed because host pages don't follow the panel's theme. */
const COLORS: Record<FieldStatus, string> = { filled: '#40a02b', check: '#df8e1d', you: '#8839ef' };
const ON: Record<FieldStatus, string> = { filled: '#eff1f5', check: '#4c4f69', you: '#eff1f5' };
const WORDS: Record<FieldStatus, string> = { filled: 'summit', check: 'check', you: 'you' };

let host: HTMLElement | null = null;
const marks = new Map<HTMLElement, { box: HTMLElement; status: FieldStatus }>();

function place(el: HTMLElement, box: HTMLElement) {
  const r = el.getBoundingClientRect();
  Object.assign(box.style, {
    top: `${r.top + window.scrollY - 3}px`,
    left: `${r.left + window.scrollX - 3}px`,
    width: `${r.width + 6}px`,
    height: `${r.height + 6}px`,
  });
}

function reposition() {
  for (const [el, m] of marks) place(el, m.box);
}

function overlay(): ShadowRoot {
  if (host?.isConnected) return host.shadowRoot!;
  host = document.createElement('summit-marks');
  host.setAttribute('aria-hidden', 'true');
  Object.assign(host.style, { position: 'absolute', top: '0', left: '0', width: '0', height: '0', zIndex: '2147483647', pointerEvents: 'none' });
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    .mark { position: absolute; border-radius: 6px; box-sizing: border-box; }
    .badge { position: absolute; top: -9px; right: 4px; font: 600 10px/1 system-ui, sans-serif; border-radius: 8px; padding: 3px 6px; }
  </style>`;
  document.documentElement.append(host);
  window.addEventListener('resize', reposition, { passive: true });
  window.addEventListener('scroll', reposition, { passive: true, capture: true });
  return root;
}

/** Outlines a field and labels it "summit", "check" or "you", in summit's own overlay above the page. */
export function mark(el: HTMLElement, status: FieldStatus): void {
  const root = overlay();
  marks.get(el)?.box.remove();
  const box = document.createElement('div');
  box.className = 'mark';
  box.style.border = `2px ${status === 'you' ? 'dashed' : 'solid'} ${COLORS[status]}`;
  const badge = document.createElement('span');
  badge.className = 'badge';
  badge.style.background = COLORS[status];
  badge.style.color = ON[status];
  badge.textContent = WORDS[status];
  box.append(badge);
  root.append(box);
  place(el, box);
  marks.set(el, { box, status });
}

export function clearMarks(): void {
  marks.clear();
  host?.remove();
  host = null;
  window.removeEventListener('resize', reposition);
  window.removeEventListener('scroll', reposition, { capture: true });
}

export function focusField(el: HTMLElement): void {
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  el.focus({ preventScroll: true });
}
