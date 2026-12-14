import { useState } from 'react';
import { deleteAllData, exportAll } from '../../lib/export/zip';
import { preferences as preferencesItem } from '../../lib/storage/settings';
import type { Paper, Preferences } from '../../lib/types';
import { Banner } from '../components/Banner';
import { Button } from '../components/Button';
import { Field, Select } from '../components/Field';
import { saveBlob, useStorageItem } from '../hooks';
import { ProfileForm } from '../setup/ProfileStep';
import { ProviderSettings } from '../setup/ProviderStep';
import { SyncSettings } from '../sync/SyncSettings';

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-card p-4">
      <h2 className="text-[18px] font-semibold">{title}</h2>
      {children}
    </section>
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
            saveBlob(await exportAll(), `summit-export-${new Date().toISOString().slice(0, 10)}.zip`);
            setBusy(false);
          }}
        >
          Export all
        </Button>
        <p className="mt-1 text-[11.5px] text-muted">A zip with your base resumes, facts, every approved resume and your application log.</p>
      </div>
      <div className="flex flex-col gap-2 rounded-lg border border-error/40 p-3">
        <p className="text-[12.5px]">Delete all data removes everything summit stored in this browser: resumes, facts, history and keys. Copies in Drive, Obsidian or Notion stay.</p>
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
