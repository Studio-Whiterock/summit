import type { ProviderId } from '../types';
import { anthropic } from './anthropic';
import { gemini } from './gemini';
import { openaiCompatible } from './openaiCompat';
import type { Provider } from './types';

export const PROVIDERS: Record<ProviderId, Provider> = {
  openai: openaiCompatible('https://api.openai.com'),
  xai: openaiCompatible('https://api.x.ai'),
  anthropic,
  gemini,
};

// Mid-tier general models, picked for quality per dollar on a per-application basis.
// Checked against each vendor's model docs on 2026-10-23; users can pick another in Advanced settings.
export const DEFAULT_MODELS: Record<ProviderId, string> = {
  openai: 'gpt-6.1-sol',
  anthropic: 'claude-sonnet-5-5',
  gemini: 'gemini-3.8-flash',
  xai: 'grok-4.7',
};

export const PROVIDER_NAMES: Record<ProviderId, string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  gemini: 'Google Gemini',
  xai: 'xAI Grok',
};
