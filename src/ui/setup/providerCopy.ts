import type { ProviderId } from '../../lib/types';

export const KEY_HELP: Record<ProviderId, { text: string; url: string }> = {
  openai: { text: 'Sign in at platform.openai.com, open API keys, and create a new secret key. Add a few dollars of credit under Billing.', url: 'https://platform.openai.com/api-keys' },
  anthropic: { text: 'Sign in to the Claude Console, open API keys, and create a key. Add credit under Billing.', url: 'https://console.anthropic.com/settings/keys' },
  gemini: { text: 'Open Google AI Studio, choose "Get API key", and create a key for a project with billing turned on.', url: 'https://aistudio.google.com/apikey' },
  xai: { text: 'Sign in to the xAI Console, open API Keys, and create a key. Add credit under Billing.', url: 'https://console.x.ai' },
};
