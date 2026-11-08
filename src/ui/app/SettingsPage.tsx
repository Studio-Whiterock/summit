import { useState } from 'react';
import { deleteAllData, exportAll } from '../../lib/export/zip';
import { deactivate, gate, validate } from '../../lib/license/lemon';
import { license as licenseItem, preferences as preferencesItem, setup as setupItem } from '../../lib/storage/settings';
import type { Paper, Preferences } from '../../lib/types';
import { Banner } from '../components/Banner';
import { Button } from '../components/Button';
import { Field, Select } from '../components/Field';
import { longDate } from '../format';
import { useStorageItem } from '../hooks';
import { LicenseKeyForm } from '../setup/LicenseStep';
import { ProfileForm } from '../setup/ProfileStep';
import { ProviderSettings } from '../setup/ProviderStep';
import { SyncSettings } from '../sync/SyncSettings';

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-card p-4">
      <h2 className="font-serif text-[18px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function LicenseCard() {
  const [license, setLicense] = useStorageItem(licenseItem);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (license === undefined) return null;
  if (!license)
    return (
      <>
        <p className="text-[13px] text-muted">No license on this device. Paste your key to activate summit.</p>
        <LicenseKeyForm />
      </>
    );
  const g = gate(license, new Date());
  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-[13px]">
        <dt className="text-muted">License</dt>
        <dd>{license.kind === 'trial' ? 'Free trial' : 'Lifetime'}</dd>
        {license.expiresAt && (
          <>
            <dt className="text-muted">{g.reason === 'expired' ? 'Expired' : 'Expires'}</dt>
            <dd>{longDate(license.expiresAt)}</dd>
          </>
        )}
        <dt className="text-muted">Last checked</dt>
        <dd>{longDate(license.lastValidatedAt)}</dd>
      </dl>
      {!g.canTailor && <Banner tone="warn">Tailoring is paused. Your memory, history, export and sync still work.</Banner>}
      {error && <Banner tone="error">{error}</Banner>}
      <div className="flex gap-2">
        <Button busy={busy} onClick={() => act(async () => setLicense(await validate(license)))}>
          Re-check now
        </Button>
        <Button
          busy={busy}
          onClick={() =>
            act(async () => {
              await deactivate(license);
              await licenseItem.setValue(null);
              const s = await setupItem.getValue();
              await setupItem.setValue({ ...s, completed: false, step: 'license' });
            })
          }
        >
          Remove this device
        </Button>
      </div>
      <p className="text-[11.5px] text-muted">Removing this device frees one of your key's activations so you can use it elsewhere.</p>
      {license.status === 'inactive' && (
        <>
          <p className="text-[13px]">This device was removed from the license. Paste a key to activate it again.</p>
          <LicenseKeyForm />
        </>
      )}
    </>
  );
}

function PreferencesCard() {
  const [prefs, setPrefs] = useStorageItem(preferencesItem);
  if (!prefs) return null;
  const set = (p: Partial<Preferences>) => void setPrefs({ ...prefs, ...p });
  return (
    <div className="grid grid-cols-2 gap-3">
      <Select label="Pages" value={String(prefs.pageTarget)} onChange={(e) => set({ pageTarget: e.target.value === 'auto' ? 'auto' : (Number(e.target.value) as 1 | 2) })}>
        <option value="auto">By experience (1 page under 10 years)</option>
        <option value="1">1 page</option>
        <option value="2">2 pages</option>
      </Select>
      <Select label="Paper" value={prefs.paper} onChange={(e) => set({ paper: e.target.value as Paper })}>
        <option value="letter">US Letter</option>
        <option value="a4">A4</option>
      </Select>
      <Field label="File name" value={prefs.slug} onChange={(e) => set({ slug: e.target.value })} hint={`Resumes are saved as ${prefs.slug || 'your-name'}-resume-company.pdf`} />
      <Field label="Contact line (optional)" value={prefs.contactLine ?? ''} onChange={(e) => set({ contactLine: e.target.value || undefined })} hint="Used on every resume instead of the one in your base resume." />
    </div>
  );
}

function DataCard() {
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  return (
    <>
      <div>
        <Button
          busy={busy}
          onClick={async () => {
            setBusy(true);
            const url = URL.createObjectURL(await exportAll());
            const a = document.createElement('a');
            a.href = url;
            a.download = `summit-export-${new Date().toISOString().slice(0, 10)}.zip`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 10_000);
            setBusy(false);
          }}
        >
          Export all
        </Button>
        <p className="mt-1 text-[11.5px] text-muted">A zip with your base resumes, facts, every approved resume and your application log.</p>
      </div>
      <div className="flex flex-col gap-2 rounded-lg border border-clay/40 p-3">
        <p className="text-[12.5px]">Delete all data removes everything summit stored in Chrome: resumes, facts, history, keys and your license on this device. Copies in Drive, Obsidian or Notion stay.</p>
        <Field label="Type delete to confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
        <Button
          variant="accent"
          className="self-start"
          disabled={confirm !== 'delete'}
          onClick={async () => {
            await deleteAllData();
            setDone(true);
          }}
        >
          Delete all data
        </Button>
        {done && <Banner tone="ok">Everything summit stored on this device is deleted.</Banner>}
      </div>
    </>
  );
}

export function SettingsPage() {
  const [saved, setSaved] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <Card title="License">
        <LicenseCard />
      </Card>
      <Card title="AI provider">
        <ProviderSettings />
      </Card>
      <Card title="Your details">
        <ProfileForm submitLabel="Save" onSaved={() => setSaved(true)} />
        {saved && <Banner tone="ok">Saved.</Banner>}
      </Card>
      <Card title="Resume format">
        <PreferencesCard />
      </Card>
      <Card title="Sync">
        <SyncSettings />
      </Card>
      <Card title="Your data">
        <DataCard />
      </Card>
    </div>
  );
}
