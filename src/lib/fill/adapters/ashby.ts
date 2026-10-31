import { collectFields } from '../collect';
import type { FormAdapter } from '../run';
import type { FieldKey } from '../types';

const IDS: Record<string, FieldKey | null> = {
  _systemfield_name: 'fullName',
  _systemfield_email: 'email',
  _systemfield_resume: 'resume',
  cover_letter: null,
};

const ENTRY = '.ashby-application-form-field-entry';

export const ashby: FormAdapter = {
  site: 'ashby',
  findFields: (doc) =>
    collectFields(doc, {
      // Only the application's own fields; this leaves out Ashby's "autofill from resume" upload.
      include: (el) => !!el.closest(ENTRY),
      exact: (el) => (el.id in IDS ? IDS[el.id] : undefined),
      groupLabel: (el) => el.closest(ENTRY)?.querySelector('label, .ashby-application-form-question-title')?.textContent?.trim(),
    }),
};
