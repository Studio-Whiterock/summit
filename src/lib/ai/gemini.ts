// Gemini generateContent with responseMimeType + responseJsonSchema.
import { AiError, requestJson, type Classifier } from './errors';
import { DEFAULT_MAX_TOKENS, type Provider } from './types';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';

const classify: Classifier = (status, body) => {
  const err = (body as { error?: { status?: string; message?: string; details?: { reason?: string }[] } } | null)?.error;
  if (status === 401 || status === 403) return 'invalid_key';
  if (err?.details?.some((d) => d.reason === 'API_KEY_INVALID') || /API key not valid/i.test(err?.message ?? '')) return 'invalid_key';
  if (status === 429 || err?.status === 'RESOURCE_EXHAUSTED') return 'rate_limit';
  return 'other';
};

interface GenerateBody {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
}

const listModels = async (apiKey: string) => {
  const body = (await requestJson(
    `${BASE}/models?pageSize=200`,
    { method: 'GET', headers: { 'x-goog-api-key': apiKey } },
    classify,
  )) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
  return (body.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''));
};

export const gemini: Provider = {
  id: 'gemini',
  listModels,
  async testKey(apiKey) {
    await listModels(apiKey);
  },
  async complete(req, o) {
    const body = (await requestJson(
      `${BASE}/models/${encodeURIComponent(o.model)}:generateContent`,
      {
        headers: { 'x-goog-api-key': o.apiKey },
        signal: o.signal,
        body: {
          systemInstruction: { parts: [{ text: req.system }] },
          contents: req.messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
          generationConfig: {
            maxOutputTokens: req.maxTokens ?? DEFAULT_MAX_TOKENS,
            ...(req.schema ? { responseMimeType: 'application/json', responseJsonSchema: req.schema.json } : {}),
          },
        },
      },
      classify,
    )) as GenerateBody;

    if (body.promptFeedback?.blockReason) throw new AiError('bad_response', `The request was blocked (${body.promptFeedback.blockReason}).`);
    const cand = body.candidates?.[0];
    if (cand?.finishReason && cand.finishReason !== 'STOP') {
      throw new AiError('bad_response', `The answer was cut off (${cand.finishReason}).`, { truncated: cand.finishReason === 'MAX_TOKENS' });
    }
    const text = (cand?.content?.parts ?? []).map((p) => p.text ?? '').join('');
    if (!text) throw new AiError('bad_response', 'The AI provider returned an empty answer.');
    return {
      text,
      usage: { inputTokens: body.usageMetadata?.promptTokenCount ?? 0, outputTokens: body.usageMetadata?.candidatesTokenCount ?? 0 },
    };
  },
};
