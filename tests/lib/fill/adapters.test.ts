import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearMarks } from '../../../src/lib/fill/dom';
import { findFields, fillForm, ReadOnlySiteError, replaceResume, watchWorkdaySteps } from '../../../src/lib/fill/run';
import type { Profile, SiteId } from '../../../src/lib/types';

const html = (name: string) => readFileSync(`tests/fixtures/sites/${name}.html`, 'utf8');
function load(name: string): Document {
  document.documentElement.innerHTML = html(name).replace(/<!--[\s\S]*?-->/, '');
  return document;
}

const profile: Profile = {
  firstName: 'Jane',
  lastName: 'Doe',
  email: 'jane@example.com',
  phone: '+49 30 1234',
  city: 'Berlin',
  country: 'Germany',
  linkedin: 'linkedin.com/in/jane',
  github: 'github.com/jane',
};
const resume = () => new File(['%PDF-1.7'], 'jane-doe-resume-acme.pdf', { type: 'application/pdf' });

afterEach(() => {
  clearMarks();
  document.documentElement.innerHTML = '<head></head><body></body>';
});

describe.each<[string, SiteId, string[]]>([
  ['greenhouse-posting', 'greenhouse', ['firstName', 'lastName', 'email', 'phone', 'resume', 'linkedin']],
  ['greenhouse-embed-posting', 'greenhouse', ['firstName', 'lastName', 'email', 'phone', 'resume', 'linkedin']],
  ['lever-form', 'lever', ['fullName', 'email', 'phone', 'location', 'resume', 'linkedin', 'github', 'portfolio']],
  ['ashby-form', 'ashby', ['fullName', 'email', 'phone', 'resume', 'linkedin']],
  ['workday-form.synthetic', 'workday', ['firstName', 'lastName', 'email', 'phone', 'city', 'resume']],
])('%s', (fixture, site, keys) => {
  it('finds the standard fields and at least one free-text question', () => {
    const fields = findFields(load(fixture), site);
    const found = fields.map((f) => f.key);
    for (const k of keys) expect(found).toContain(k);
    expect(fields.some((f) => f.key === null && (f.kind === 'textarea' || f.kind === 'text'))).toBe(true);
  });

  it('fills the resume and leaves free text for the user, without clicking anything', () => {
    const doc = load(fixture);
    const clicks = vi.fn();
    doc.addEventListener('click', clicks, true);
    const submits = vi.fn((e: Event) => e.preventDefault());
    doc.addEventListener('submit', submits, true);
    const clickSpy = vi.spyOn(HTMLElement.prototype, 'click');

    const reports = fillForm(doc, site, profile, resume());
    const fields = findFields(doc, site);

    const resumeIdx = fields.findIndex((f) => f.key === 'resume');
    expect(reports[resumeIdx]).toMatchObject({ status: 'filled', value: 'jane-doe-resume-acme.pdf' });
    expect((fields[resumeIdx]!.el as HTMLInputElement).files?.[0]?.name).toBe('jane-doe-resume-acme.pdf');
    fields.forEach((f, i) => {
      if (f.kind === 'textarea' && f.key === null) expect(reports[i]!.status).toBe('you');
    });
    expect(clicks).not.toHaveBeenCalled();
    expect(submits).not.toHaveBeenCalled();
    expect(clickSpy).not.toHaveBeenCalled();
    clickSpy.mockRestore();
  });

  it('fills the email field exactly', () => {
    const doc = load(fixture);
    const reports = fillForm(doc, site, profile, resume());
    const fields = findFields(doc, site);
    const i = fields.findIndex((f) => f.key === 'email');
    expect((fields[i]!.el as HTMLInputElement).value).toBe('jane@example.com');
    expect(reports[i]!.status).toBe('filled');
  });
});

describe('fill status rules', () => {
  it('marks label-matched and location fields as check', () => {
    const doc = load('lever-form');
    const reports = fillForm(doc, 'lever', profile, resume());
    const fields = findFields(doc, 'lever');
    expect(reports[fields.findIndex((f) => f.key === 'location')]).toMatchObject({ status: 'check', value: 'Berlin, Germany' });
  });

  it('leaves custom dropdowns for the user even when it knows the answer', () => {
    const doc = load('greenhouse-posting');
    const withAuth = { ...profile, workAuthorization: { authorizedIn: ['US'], needsSponsorship: false } };
    const reports = fillForm(doc, 'greenhouse', withAuth, resume());
    const fields = findFields(doc, 'greenhouse');
    const sponsorship = fields.findIndex((f) => f.key === 'sponsorship');
    expect(fields[sponsorship]!.kind).toBe('custom');
    expect(reports[sponsorship]!.status).toBe('you');
    const wd = findFields(load('workday-form.synthetic'), 'workday');
    expect(wd.find((f) => f.label === 'Country')?.kind).toBe('custom');
  });

  it('labels fields by their question, not the widget around them', () => {
    const lever = findFields(load('lever-form'), 'lever');
    expect(lever.find((f) => f.key === 'resume')?.label).toBe('Resume/CV');
    expect(lever.find((f) => f.key === 'location')?.label).toBe('Current location');
    expect(lever.some((f) => f.label === 'Type your response')).toBe(false);
    const gh = findFields(load('greenhouse-posting'), 'greenhouse');
    expect(gh.filter((f) => f.label === 'Phone')).toHaveLength(1);
    expect(gh.find((f) => f.el.id === 'country')?.label).toBe('Phone country code');
  });

  it('does not treat long questions that mention a location as the location field', () => {
    const gh = findFields(load('greenhouse-posting'), 'greenhouse');
    const q = gh.find((f) => f.label.startsWith('Are you currently located in SF/NYC'));
    expect(q?.key).toBeNull();
  });

  it('leaves work-authorization questions that name no listed country for the user', () => {
    const doc = load('lever-form');
    const reports = fillForm(doc, 'lever', { ...profile, workAuthorization: { authorizedIn: ['Germany'], needsSponsorship: false } }, resume());
    const fields = findFields(doc, 'lever');
    expect(reports[fields.findIndex((f) => f.key === 'workAuth')]!.status).toBe('you');
    expect(reports[fields.findIndex((f) => f.key === 'sponsorship')]!.status).toBe('you');
    const radios = Array.from(doc.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
    expect(radios.some((r) => r.checked)).toBe(false);
  });

  it('marks fields with no profile value as you', () => {
    const doc = load('lever-form');
    const reports = fillForm(doc, 'lever', { ...profile, github: undefined }, resume());
    const fields = findFields(doc, 'lever');
    expect(reports[fields.findIndex((f) => f.key === 'github')]!.status).toBe('you');
  });

  it('does not overwrite something the user already typed', () => {
    const doc = load('ashby-form');
    (doc.getElementById('_systemfield_email') as HTMLInputElement).value = 'other@example.com';
    const reports = fillForm(doc, 'ashby', profile, resume());
    const fields = findFields(doc, 'ashby');
    const i = fields.findIndex((f) => f.key === 'email');
    expect((fields[i]!.el as HTMLInputElement).value).toBe('other@example.com');
    expect(reports[i]).toMatchObject({ status: 'check', value: 'other@example.com' });
  });
});

describe('read-only and unknown sites', () => {
  it.each(['linkedin', 'indeed', 'generic'] as const)('refuses to fill on %s', (site) => {
    expect(() => fillForm(load('linkedin-posting'), site, profile, resume())).toThrow(ReadOnlySiteError);
  });
});

describe('replaceResume', () => {
  it('swaps the uploaded file after a revision', () => {
    const doc = load('ashby-form');
    fillForm(doc, 'ashby', profile, resume());
    expect(replaceResume(doc, 'ashby', new File(['%PDF'], 'jane-doe-resume-acme-v2.pdf'))).toBe(true);
    expect((doc.getElementById('_systemfield_resume') as HTMLInputElement).files?.[0]?.name).toBe('jane-doe-resume-acme-v2.pdf');
  });
});

describe('watchWorkdaySteps', () => {
  it('fires once when Workday moves to the next step', async () => {
    const doc = load('workday-form.synthetic');
    const onNewStep = vi.fn();
    const stop = watchWorkdaySteps(doc, onNewStep);
    doc.querySelector('[data-automation-id="progressBarActiveStep"]')!.textContent = 'My Experience';
    doc.querySelector('[data-automation-id="stepContainer"]')!.innerHTML = '<label for="x">Job Title</label><input id="x">';
    await new Promise((r) => setTimeout(r, 50));
    expect(onNewStep).toHaveBeenCalledTimes(1);
    doc.querySelector('[data-automation-id="stepContainer"]')!.append(doc.createElement('div'));
    await new Promise((r) => setTimeout(r, 50));
    expect(onNewStep).toHaveBeenCalledTimes(1);
    stop();
  });
});
