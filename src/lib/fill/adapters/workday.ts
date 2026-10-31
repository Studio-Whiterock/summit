import { collectFields } from '../collect';
import type { FormAdapter } from '../run';
import type { FieldKey } from '../types';

const AUTOMATION_IDS: Record<string, FieldKey | null> = {
  legalNameSection_firstName: 'firstName',
  legalNameSection_lastName: 'lastName',
  email: 'email',
  'phone-number': 'phone',
  addressSection_city: 'city',
  'file-upload-input-ref': 'resume',
};

export const workday: FormAdapter = {
  site: 'workday',
  findFields: (doc) =>
    collectFields(doc.querySelector('[data-automation-id="applyFlowPage"]') ?? doc, {
      exact: (el) => {
        const id = el.getAttribute('data-automation-id') ?? '';
        return id in AUTOMATION_IDS ? AUTOMATION_IDS[id] : undefined;
      },
      isCustom: (el) => el.getAttribute('data-uxi-widget-type') === 'selectinput',
      extra: (root) => Array.from(root.querySelectorAll<HTMLElement>('button[aria-haspopup="listbox"]')),
      groupLabel: (el) => el.closest('[data-automation-id^="formField-"]')?.querySelector('label, legend')?.textContent?.trim(),
    }),
};

const stepSignature = (doc: Document) =>
  `${doc.location?.pathname ?? ''}|${doc.querySelector('[data-automation-id="progressBarActiveStep"]')?.textContent?.trim() ?? ''}`;

/** Calls onNewStep once each time Workday moves to another step of its multi-page application. */
export function watchWorkdaySteps(doc: Document, onNewStep: () => void): () => void {
  let last = stepSignature(doc);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const observer = new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const sig = stepSignature(doc);
      if (sig !== last) {
        last = sig;
        onNewStep();
      }
    }, 20);
  });
  observer.observe(doc.body, { subtree: true, childList: true, characterData: true });
  return () => {
    clearTimeout(timer);
    observer.disconnect();
  };
}
