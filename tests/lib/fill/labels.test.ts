import { describe, expect, it } from 'vitest';
import { authAnswer, labelOf, labelToKey, valueFor } from '../../../src/lib/fill/labels';
import type { Profile } from '../../../src/lib/types';

describe('labelToKey', () => {
  it.each([
    ['First Name', {}, 'firstName'],
    ['Legal first name *', {}, 'firstName'],
    ['', { autocomplete: 'family-name' }, 'lastName'],
    ['Surname', {}, 'lastName'],
    ['Full name', {}, 'fullName'],
    ['Name', {}, 'fullName'],
    ['Email address', {}, 'email'],
    ['', { type: 'email' }, 'email'],
    ['Phone number', {}, 'phone'],
    ['', { type: 'tel' }, 'phone'],
    ['Current location', {}, 'location'],
    ['City', {}, 'city'],
    ['Country of residence', {}, 'country'],
    ['LinkedIn Profile', {}, 'linkedin'],
    ['GitHub URL', {}, 'github'],
    ['Portfolio / personal website', {}, 'portfolio'],
    ['Resume/CV', { type: 'file' }, 'resume'],
    ['Are you legally authorized to work in the United States?', {}, 'workAuth'],
    ['Will you now or in the future require visa sponsorship?', {}, 'sponsorship'],
  ] as const)('%s %j → %s', (label, attrs, key) => {
    expect(labelToKey(label, attrs)).toBe(key);
  });

  it.each([
    ['Why do you want to work here?', {}],
    ['Company name', {}],
    ['Preferred name', {}],
    ['Cover letter', { type: 'file' }],
    ['Resume', { type: 'text' }],
    ['How did you hear about us?', {}],
  ] as const)('%s → null', (label, attrs) => {
    expect(labelToKey(label, attrs)).toBeNull();
  });
});

describe('valueFor', () => {
  const p: Profile = {
    firstName: 'Jane',
    lastName: 'Doe',
    email: 'jane@example.com',
    phone: '+49 30 1234',
    city: 'Berlin',
    country: 'Germany',
    linkedin: 'linkedin.com/in/jane',
    workAuthorization: { authorizedIn: ['Germany'], needsSponsorship: false },
  };

  it('fills from the profile', () => {
    expect(valueFor('fullName', p)).toBe('Jane Doe');
    expect(valueFor('location', p)).toBe('Berlin, Germany');
    expect(valueFor('linkedin', p)).toBe('linkedin.com/in/jane');
  });

  it('never answers work authorization without the question', () => {
    expect(valueFor('workAuth', p)).toBeNull();
    expect(valueFor('sponsorship', p)).toBeNull();
  });

  it('has nothing for missing profile values', () => {
    expect(valueFor('github', p)).toBeNull();
    expect(valueFor('workAuth', { ...p, workAuthorization: undefined })).toBeNull();
    expect(valueFor('resume', p)).toBeNull();
  });
});

describe('authAnswer', () => {
  const p = (authorizedIn: string[], needsSponsorship = false): Profile => ({
    firstName: 'J', lastName: 'D', email: 'j@x.io', phone: '1', city: 'Berlin', country: 'Germany', workAuthorization: { authorizedIn, needsSponsorship },
  });

  it('answers only for a country the person listed', () => {
    expect(authAnswer('workAuth', 'Are you legally authorized to work in the United States?', p(['Germany']))).toBeNull();
    expect(authAnswer('workAuth', 'Are you legally authorized to work in the United States?', p(['United States']))).toBe('Yes');
    expect(authAnswer('workAuth', 'Are you authorized to work in the US?', p(['United States']))).toBe('Yes');
    expect(authAnswer('workAuth', 'Do you have the right to work in the UK?', p(['United Kingdom']))).toBe('Yes');
  });

  it('answers sponsorship from the profile only for a listed country', () => {
    expect(authAnswer('sponsorship', 'Will you require visa sponsorship to work in Germany?', p(['Germany'], false))).toBe('No');
    expect(authAnswer('sponsorship', 'Will you require visa sponsorship to work in Germany?', p(['Germany'], true))).toBe('Yes');
    expect(authAnswer('sponsorship', 'Will you now or in the future require sponsorship?', p(['Germany']))).toBeNull();
  });

  it('has nothing without work authorization in the profile', () => {
    expect(authAnswer('workAuth', 'Authorized to work in Germany?', { ...p([]), workAuthorization: undefined })).toBeNull();
  });
});

describe('labelOf', () => {
  it('reads <label for>, wrapping labels, aria-labelledby and aria-label', () => {
    document.body.innerHTML = `
      <label for="a">Email</label><input id="a">
      <label>Phone <input id="b"></label>
      <span id="lbl">City</span><input id="c" aria-labelledby="lbl">
      <input id="d" aria-label="Country">
      <input id="e" placeholder="LinkedIn URL">`;
    const q = (id: string) => document.getElementById(id)!;
    expect(['a', 'b', 'c', 'd', 'e'].map((id) => labelOf(q(id)))).toEqual(['Email', 'Phone', 'City', 'Country', 'LinkedIn URL']);
  });
});
