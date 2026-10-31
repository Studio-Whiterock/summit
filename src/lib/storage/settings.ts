// Small settings in chrome.storage.local. API keys and tokens are stored as plain values (spec §7.1).
import { storage } from 'wxt/utils/storage';
import type {
  LicenseState,
  Preferences,
  Profile,
  ProviderId,
  ProviderSettings,
  SetupState,
  SyncSettings,
} from '../types';

export const profile = storage.defineItem<Profile | null>('local:profile', { fallback: null });

export const preferences = storage.defineItem<Preferences>('local:preferences', {
  fallback: { pageTarget: 'auto', paper: 'letter', slug: '' },
});

export const providers = storage.defineItem<ProviderSettings>('local:providers', {
  fallback: { active: null, keys: {}, models: {} },
});

export const license = storage.defineItem<LicenseState | null>('local:license', { fallback: null });

export const sync = storage.defineItem<SyncSettings>('local:sync', {
  fallback: { drive: { enabled: false }, obsidian: { enabled: false }, notion: { enabled: false } },
});

export const setup = storage.defineItem<SetupState>('local:setup', {
  fallback: { completed: false, step: 'license' },
});

export async function setProviderKey(id: ProviderId, key: string): Promise<void> {
  const current = await providers.getValue();
  await providers.setValue({ ...current, keys: { ...current.keys, [id]: key.trim() } });
}
