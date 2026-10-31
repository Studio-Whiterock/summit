// OpenAI and xAI share the Responses API (POST /v1/responses with text.format json_schema).
import type { ProviderId } from '../types';
import { AiError, requestJson, type Classifier } from './errors';
import { DEFAULT_MAX_TOKENS, type Provider } from './types';

const classify: Classifier = (status, body) => {
  const code = (body as { error?: { code?: string; type?: string } } | null)?.error;
  if (status === 401 || status === 403) return 'invalid_key';
  if (code?.code === 'insufficient_quota' || code?.type === 'insufficient_quota') return 'no_credit';
  if (status === 402) return 'no_credit';
  if (status === 429) return 'rate_limit';
  return 'other';
};

interface ResponsesBody {
  status?: string;
  incomplete_details?: { reason?: string } | null;
  output?: { type: string; content?: { type: string; text?: string; refusal?: string }[] }[];
  usage?: { input_tokens?: number; output_tokens?: number };
}

export function openaiCompatible(id: Extract<ProviderId, 'openai' | 'xai'>, base: string): Provider {
  const auth = (apiKey: string) => ({ Authorization: `Bearer ${apiKey}` });

  const listModels = async (apiKey: string) => {
    const body = (await requestJson(`${base}/v1/models`, { method: 'GET', headers: auth(apiKey) }, classify)) as {
      data?: { id: string }[];
    };
    return (body.data ?? []).map((m) => m.id);
  };

  return {
    id,
    listModels,
    async testKey(apiKey) {
      await listModels(apiKey);
    },
    async complete(req, o) {
      const body = (await requestJson(
        `${base}/v1/responses`,
        {
          headers: auth(o.apiKey),
          signal: o.signal,
          body: {
            model: o.model,
            input: [{ role: 'system', content: req.system }, ...req.messages],
            max_output_tokens: req.maxTokens ?? DEFAULT_MAX_TOKENS,
            ...(req.schema
              ? { text: { format: { type: 'json_schema', name: req.schema.name, schema: req.schema.json, strict: true } } }
              : {}),
          },
        },
        classify,
      )) as ResponsesBody;

      if (body.status === 'incomplete') {
        const reason = body.incomplete_details?.reason ?? 'incomplete';
        throw new AiError('bad_response', `The answer was cut off (${reason}).`, { truncated: reason === 'max_output_tokens' });
      }
      const parts = (body.output ?? []).filter((o) => o.type === 'message').flatMap((o) => o.content ?? []);
      const refusal = parts.find((p) => p.type === 'refusal');
      if (refusal) throw new AiError('bad_response', `The model declined: ${refusal.refusal ?? ''}`.trim());
      const text = parts
        .filter((p) => p.type === 'output_text')
        .map((p) => p.text ?? '')
        .join('');
      if (!text) throw new AiError('bad_response', 'The AI provider returned an empty answer.');
      return { text, usage: { inputTokens: body.usage?.input_tokens ?? 0, outputTokens: body.usage?.output_tokens ?? 0 } };
    },
  };
}
