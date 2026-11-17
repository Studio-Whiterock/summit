export type FieldKey =
  | 'firstName'
  | 'lastName'
  | 'fullName'
  | 'email'
  | 'phone'
  | 'location'
  | 'city'
  | 'country'
  | 'linkedin'
  | 'github'
  | 'portfolio'
  | 'resume'
  | 'workAuth'
  | 'sponsorship';

/** filled = summit filled it; check = filled but the user should look; you = left for the user. */
export type FieldStatus = 'filled' | 'check' | 'you';

/** text covers every typed-in control (text, email, tel, url, textarea): they're all filled the same way. */
export type FieldKind = 'text' | 'select' | 'file' | 'radio' | 'checkbox' | 'custom';

export interface DetectedField {
  el: HTMLElement;
  label: string;
  key: FieldKey | null;
  kind: FieldKind;
  /** exact = the site's own field id/attribute; label = matched by its label text. */
  confidence: 'exact' | 'label';
}

export interface FieldReport {
  index: number;
  label: string;
  status: FieldStatus;
  value?: string;
}
