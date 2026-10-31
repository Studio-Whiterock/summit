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

export const greenhouse: FormAdapter = {
  site: 'greenhouse',
  findFields: (doc) =>
    collectFields(doc.querySelector('#application-form, form.application--form') ?? doc, {
      exact: (el) => (el.id in IDS ? IDS[el.id] : undefined),
      // React-Select comboboxes: typing into them does not choose an option.
      isCustom: (el) => el.classList.contains('select__input'),
      labelFor: (el) => (el.id === 'country' && el.closest('.phone-input') ? 'Phone country code' : undefined),
      groupLabel: (el) => el.closest('.field-wrapper, fieldset')?.querySelector('label, legend')?.textContent?.trim(),
    }),
};
