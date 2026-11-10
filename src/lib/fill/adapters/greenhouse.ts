import { collectFields } from '../collect';
import type { FormAdapter } from '../run';
import type { FieldKey } from '../types';

const IDS: Record<string, FieldKey | null> = {
  first_name: 'firstName',
  last_name: 'lastName',
  email: 'email',
  phone: 'phone',
  resume: 'resume',
  cover_letter: null,
  // The phone field's country-code picker, not a country question.
  country: null,
};

// Once a resume is attached (by summit, or by MyGreenhouse from the candidate's profile), Greenhouse replaces
// the #resume input with this file chip; only its "Remove file" button brings the input back.
const RESUME_CHIP = '[aria-labelledby="upload-label-resume"] .file-upload__filename';

export const greenhouse: FormAdapter = {
  site: 'greenhouse',
  findFields: (doc) =>
    collectFields(doc.querySelector('#application-form, form.application--form') ?? doc, {
      exact: (el) => (el.matches(RESUME_CHIP) ? 'resume' : el.id in IDS ? IDS[el.id] : undefined),
      // React-Select comboboxes: typing into them does not choose an option.
      isCustom: (el) => el.classList.contains('select__input'),
      extra: (root) => Array.from(root.querySelectorAll<HTMLElement>(RESUME_CHIP)),
      labelFor: (el) =>
        el.matches(RESUME_CHIP)
          ? el.ownerDocument.getElementById('upload-label-resume')?.textContent?.trim()
          : el.id === 'country' && el.closest('.phone-input')
            ? 'Phone country code'
            : undefined,
      groupLabel: (el) => el.closest('.field-wrapper, fieldset')?.querySelector('label, legend')?.textContent?.trim(),
    }),
};
