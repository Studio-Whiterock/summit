import { useEffect, useState } from 'react';
import { estimateCost, TYPICAL_APPLICATION_USAGE } from '../../lib/ai/cost';
import { DEFAULT_MODELS, PROVIDER_NAMES, PROVIDERS } from '../../lib/ai/registry';
import { providers as providersItem } from '../../lib/storage/settings';
import type { ProviderId } from '../../lib/types';
import { Banner } from '../components/Banner';
import { Button } from '../components/Button';
import { Field, Select } from '../components/Field';
import { money } from '../format';
import { useStorageItem } from '../hooks';
import { StepFrame } from './StepFrame';

const IDS: ProviderId[] = ['openai', 'anthropic', 'gemini', 'xai'];

const KEY_HELP: Record<ProviderId, { text: string; url: string }> = {
  openai: { text: 'Sign in at platform.openai.com, open API keys, and create a new secret key. Add a few dollars of credit under Billing.', url: 'https://platform.openai.com/api-keys' },
  anthropic: { text: 'Sign in to the Claude Console, open API keys, and create a key. Add credit under Billing.', url: 'https://console.anthropic.com/settings/keys' },
  gemini: { text: 'Open Google AI Studio, choose "Get API key", and create a key for a project with billing turned on.', url: 'https://aistudio.google.com/apikey' },
  xai: { text: 'Sign in to the xAI Console, open API Keys, and create a key. Add credit under Billing.', url: 'https://console.x.ai' },
};

export function keyErrorMessage(e: unknown, id: ProviderId): string {
  const kind = (e as { kind?: string }).kind;
  if (kind === 'invalid_key') return `That key was rejected by ${PROVIDER_NAMES[id]}. Check you copied all of it.`;
  if (kind === 'no_credit') return `${PROVIDER_NAMES[id]} says this account has no credit left. Add some under Billing.`;
  if (kind === 'rate_limit') return `${PROVIDER_NAMES[id]} is limiting requests right now. Try again in a minute.`;
  return (e as Error).message;
}

/** Choose a provider, paste and test a key, optionally pick a model. Shared by setup and Settings. */
export function ProviderSettings({ onWorking }: { onWorking?: (ok: boolean) => void }) {
  const [settings, setSettings] = useStorageItem(providersItem);
  const [id, setId] = useState<ProviderId | null>(null);
  const [key, setKey] = useState('');
  const [state, setState] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle');
  const [error, setError] = useState('');
  const [models, setModels] = useState<string[]>([]);

  useEffect(() => {
    if (settings && id === null && settings.active) {
      setId(settings.active);
      if (settings.keys[settings.active]) setState('ok');
    }
  }, [settings, id]);
  useEffect(() => onWorking?.(state === 'ok'), [state, onWorking]);

  if (!settings) return null;
  const model = id ? settings.models[id] || DEFAULT_MODELS[id] : '';
  const cost = id ? estimateCost(model, TYPICAL_APPLICATION_USAGE) : null;

  async function test() {
    if (!id || !settings) return;
    const trimmed = key.trim();
    setState('testing');
    try {
      const list = await PROVIDERS[id].listModels(trimmed);
      await setSettings({ ...settings, active: id, keys: { ...settings.keys, [id]: trimmed } });
      setState('ok');
      setKey('');
      setModels(list);
    } catch (e) {
      setError(keyErrorMessage(e, id));
      setState('error');
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="AI provider" className="grid grid-cols-2 gap-2">
        {IDS.map((p) => (
          <label key={p} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-[12.5px] ${id === p ? 'border-brand bg-brand-subtle' : 'border-line bg-card'}`}>
            <input
              type="radio"
              name="provider"
              className="accent-brand"
              checked={id === p}
              onChange={() => {
                setId(p);
                setState(settings.keys[p] ? 'ok' : 'idle');
                setModels([]);
                if (settings.keys[p]) void setSettings({ ...settings, active: p });
              }}
            />
            {PROVIDER_NAMES[p]}
          </label>
        ))}
      </div>
      {id && (
        <>
          <p className="text-[12.5px] text-muted">
            {KEY_HELP[id].text}{' '}
            <a className="text-brand-on-subtle underline-offset-2 hover:underline" href={KEY_HELP[id].url} target="_blank" rel="noreferrer">
              Open {PROVIDER_NAMES[id]}
            </a>
          </p>
          <Field
            label="API key"
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder={settings.keys[id] ? 'Saved. Paste a new key to replace it.' : 'Paste your key'}
            autoComplete="off"
            spellCheck={false}
            hint={`Your key is stored in Chrome on this computer, unencrypted, and is only sent to ${PROVIDER_NAMES[id]}.`}
          />
          <div className="flex items-center gap-3">
            <Button variant="accent" busy={state === 'testing'} disabled={!key.trim()} onClick={test}>
              Test key
            </Button>
            {state === 'ok' && <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-ok" />
                Key works.
              </span>}
          </div>
          {state === 'error' && <Banner tone="error">{error}</Banner>}
          <p className="text-[12px] text-muted">
            {cost
              ? `About ${money(cost.low)}–${money(cost.high)} per application with ${model}, paid to ${PROVIDER_NAMES[id]}.`
              : `Cost per application depends on ${model}'s pricing at ${PROVIDER_NAMES[id]}.`}
          </p>
          {models.length > 0 && (
            <details className="text-[12.5px]">
              <summary className="cursor-pointer text-muted">Advanced: choose a model</summary>
              <div className="mt-2">
                <Select label="Model" value={model} onChange={(e) => void setSettings({ ...settings, models: { ...settings.models, [id]: e.target.value } })}>
                  {[...new Set([DEFAULT_MODELS[id], ...models])].map((m) => (
                    <option key={m} value={m}>
                      {m === DEFAULT_MODELS[id] ? `${m} (recommended)` : m}
                    </option>
                  ))}
                </Select>
              </div>
            </details>
          )}
        </>
      )}
    </div>
  );
}

export function ProviderStep({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  const [working, setWorking] = useState(false);
  return (
    <StepFrame
      step="provider"
      title="Connect your AI"
      intro="summit uses your own AI account. Requests go straight from your browser to the provider you pick."
      footer={
        <>
          <Button onClick={onBack}>Back</Button>
          <Button variant="primary" className="flex-1" disabled={!working} onClick={onNext}>
            Continue
          </Button>
        </>
      }
    >
      <ProviderSettings onWorking={setWorking} />
    </StepFrame>
  );
}
