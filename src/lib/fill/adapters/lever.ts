import { collectFields } from '../collect';
import type { FormAdapter } from '../run';
import type { FieldKey } from '../types';

const NAMES: Record<string, FieldKey | null> = {
  name: 'fullName',
  email: 'email',
  phone: 'phone',
  location: 'location',
  org: null,
  resume: 'resume',
  'urls[LinkedIn]': 'linkedin',
  'urls[GitHub]': 'github',
  'urls[Portfolio]': 'portfolio',
};

export const lever: FormAdapter = {
  site: 'lever',
  findFields: (doc) =>
    collectFields(doc.querySelector('form') ?? doc, {
      exact: (el) => {
        const name = el.getAttribute('name') ?? '';
        return name in NAMES ? NAMES[name] : undefined;
      },
      labelFor: (el) =>
        el.closest('.application-question')?.querySelector('.application-label, .text')?.textContent?.replace(/✱/g, '').replace(/\s+/g, ' ').trim(),
    }),
};
