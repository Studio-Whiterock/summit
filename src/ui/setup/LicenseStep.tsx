import { useState } from 'react';
import { config } from '../../config';
import { activate } from '../../lib/license/lemon';
import { license as licenseItem } from '../../lib/storage/settings';
import { Banner } from '../components/Banner';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { longDate } from '../format';
import { useStorageItem } from '../hooks';
import { StepFrame } from './StepFrame';

export function LicenseStep({ onNext }: { onNext: () => void }) {
  const [license, setLicense] = useStorageItem(licenseItem);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = license?.status === 'active';

  async function onActivate() {
    setBusy(true);
    setError(null);
    try {
      await setLicense(await activate(key));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <StepFrame
      step="license"
      title="Activate summit"
      intro="Paste your license key. No key yet? Start a free 30-day trial and you'll get one by email."
      footer={
        <Button variant="primary" className="flex-1" disabled={!active} onClick={onNext}>
          Continue
        </Button>
      }
    >
      <Field label="License key" value={key} onChange={(e) => setKey(e.target.value)} placeholder="XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX" autoComplete="off" spellCheck={false} />
      <div className="flex items-center gap-3">
        <Button variant="accent" busy={busy} disabled={!key.trim()} onClick={onActivate}>
          Activate
        </Button>
        {config.trialUrl && (
          <a className="text-[12.5px] text-clay underline-offset-2 hover:underline" href={config.trialUrl} target="_blank" rel="noreferrer">
            Start free 30-day trial
          </a>
        )}
        {config.buyUrl && (
          <a className="text-[12.5px] text-clay underline-offset-2 hover:underline" href={config.buyUrl} target="_blank" rel="noreferrer">
            Buy summit
          </a>
        )}
      </div>
      {import.meta.env.DEV && <p className="text-[11.5px] text-muted">Dev build: use dev-lifetime or dev-trial to skip Lemon Squeezy.</p>}
      {error && <Banner tone="error">{error}</Banner>}
      {active && (
        <Banner tone="ok">
          {license.kind === 'trial' && license.expiresAt ? `Free trial active until ${longDate(license.expiresAt)}.` : 'Lifetime license active.'}
        </Banner>
      )}
    </StepFrame>
  );
}
