// Anthropic Messages API. Structured output is a single forced tool named "respond".
import { AiError, requestJson, type Classifier } from './errors';
import { DEFAULT_MAX_TOKENS, type Provider } from './types';

const BASE = 'https://api.anthropic.com';

const classify: Classifier = (status, body) => {
  const message = (body as { error?: { message?: string } } | null)?.error?.message ?? '';
  if (status === 401 || status === 403) return 'invalid_key';
  if (/credit balance/i.test(message) || status === 402) return 'no_credit';
  if (status === 429 || status === 529) return 'rate_limit';
  return 'other';
};

const headers = (apiKey: string) => ({
  'x-api-key': apiKey,
  'anthropic-version': '2023-06-01',
  // Required for calls from a browser context; the key belongs to the user and never leaves their machine otherwise.
  'anthropic-dangerous-direct-browser-access': 'true',
});

interface MessagesBody {
  content?: { type: string; text?: string; name?: string; input?: unknown }[];
  stop_reason?: string;
  usage?: { input_tokens?: number; output_tokens?: number };
}

const listModels = async (apiKey: string) => {
  const body = (await requestJson(`${BASE}/v1/models?limit=100`, { method: 'GET', headers: headers(apiKey) }, classify)) as {
    data?: { id: string }[];
  };
  return (body.data ?? []).map((m) => m.id);
};

export const anthropic: Provider = {
  id: 'anthropic',
  listModels,
  async testKey(apiKey) {
    await listModels(apiKey);
  },
  async complete(req, o) {
    const body = (await requestJson(
      `${BASE}/v1/messages`,
      {
        headers: headers(o.apiKey),
        signal: o.signal,
        body: {
          model: o.model,
          max_tokens: req.maxTokens ?? DEFAULT_MAX_TOKENS,
          system: req.system,
          messages: req.messages,
          ...(req.schema
            ? {
                tools: [{ name: 'respond', description: `Return the answer as ${req.schema.name}.`, input_schema: req.schema.json }],
                tool_choice: { type: 'tool', name: 'respond' },
              }
            : {}),
        },
      },
      classify,
    )) as MessagesBody;

    if (body.stop_reason === 'max_tokens') throw new AiError('bad_response', 'The answer was cut off (max_tokens).', { truncated: true });
    const usage = { inputTokens: body.usage?.input_tokens ?? 0, outputTokens: body.usage?.output_tokens ?? 0 };
    if (req.schema) {
      const tool = body.content?.find((c) => c.type === 'tool_use' && c.name === 'respond');
      if (!tool) throw new AiError('bad_response', 'The model did not return the expected structured answer.');
      return { text: JSON.stringify(tool.input), usage };
    }
    const text = (body.content ?? [])
      .filter((c) => c.type === 'text')
      .map((c) => c.text ?? '')
      .join('');
    if (!text) throw new AiError('bad_response', 'The AI provider returned an empty answer.');
    return { text, usage };
  },
};
