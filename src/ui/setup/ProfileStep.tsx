import { useEffect, useState } from 'react';
import { slugify } from '../../lib/resume/naming';
import { preferences as preferencesItem, profile as profileItem } from '../../lib/storage/settings';
import type { Profile } from '../../lib/types';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { StepFrame } from './StepFrame';

const EMPTY: Profile = { firstName: '', lastName: '', email: '', phone: '', city: '', country: '' };

/** The details summit puts into application forms. Shared by setup and Settings. */
export function ProfileForm({ onSaved, submitLabel }: { onSaved: () => void; submitLabel: string }) {
  const [p, setP] = useState<Profile>(EMPTY);
  const [countries, setCountries] = useState('');
  const [sponsorship, setSponsorship] = useState(false);

  useEffect(() => {
    void profileItem.getValue().then((stored) => {
      if (!stored) return;
      setP(stored);
      setCountries(stored.workAuthorization?.authorizedIn.join(', ') ?? '');
      setSponsorship(stored.workAuthorization?.needsSponsorship ?? false);
    });
  }, []);

  const set = (k: keyof Profile) => (e: React.ChangeEvent<HTMLInputElement>) => setP({ ...p, [k]: e.target.value });
  const ready = p.firstName.trim() && p.lastName.trim() && p.email.trim();

  async function save() {
    const authorizedIn = countries.split(',').map((c) => c.trim()).filter(Boolean);
    const next: Profile = { ...p, ...(authorizedIn.length || sponsorship ? { workAuthorization: { authorizedIn, needsSponsorship: sponsorship } } : { workAuthorization: undefined }) };
    await profileItem.setValue(next);
    const prefs = await preferencesItem.getValue();
    if (!prefs.slug) await preferencesItem.setValue({ ...prefs, slug: slugify(`${p.firstName} ${p.lastName}`) });
    onSaved();
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <Field label="First name" value={p.firstName} onChange={set('firstName')} autoComplete="given-name" />
        <Field label="Last name" value={p.lastName} onChange={set('lastName')} autoComplete="family-name" />
      </div>
      <Field label="Email" type="email" value={p.email} onChange={set('email')} autoComplete="email" />
      <Field label="Phone" type="tel" value={p.phone} onChange={set('phone')} autoComplete="tel" />
      <div className="grid grid-cols-2 gap-2">
        <Field label="City" value={p.city} onChange={set('city')} />
        <Field label="Country" value={p.country} onChange={set('country')} />
      </div>
      <Field label="LinkedIn" value={p.linkedin ?? ''} onChange={set('linkedin')} placeholder="linkedin.com/in/you" />
      <Field label="GitHub" value={p.github ?? ''} onChange={set('github')} placeholder="github.com/you" />
      <Field label="Portfolio or website" value={p.portfolio ?? ''} onChange={set('portfolio')} />
      <fieldset className="flex flex-col gap-2 rounded-lg border border-line p-2.5">
        <legend className="px-1 text-[12px] font-medium">Work authorization (optional)</legend>
        <Field label="Countries you can work in" value={countries} onChange={(e) => setCountries(e.target.value)} placeholder="Germany, Netherlands" hint="summit answers a work-authorization question only when it names one of these countries, and marks the answer for you to check. Everything else is left for you." />
        <label className="flex items-center gap-2 text-[12.5px]">
          <input type="checkbox" className="accent-brand" checked={sponsorship} onChange={(e) => setSponsorship(e.target.checked)} />I need visa sponsorship
        </label>
      </fieldset>
      <Button variant="primary" disabled={!ready} onClick={save}>
        {submitLabel}
      </Button>
    </div>
  );
}

export function ProfileStep({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  return (
    <StepFrame step="profile" title="Your details" intro="summit fills these into application forms and puts them on your resume." footer={<Button onClick={onBack}>Back</Button>}>
      <ProfileForm onSaved={onNext} submitLabel="Save and continue" />
    </StepFrame>
  );
}
