import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiError } from '../../../src/lib/ai/errors';
import { DEFAULT_MODELS, getProvider } from '../../../src/lib/ai/registry';
import type { CompletionRequest } from '../../../src/lib/ai/types';

const schema = { type: 'object', properties: { a: { type: 'string' } }, required: ['a'], additionalProperties: false };
const req: CompletionRequest = {
  system: 'Be honest.',
  messages: [{ role: 'user', content: 'Hi' }],
  schema: { name: 'answer', json: schema },
  maxTokens: 500,
};

function stubFetch(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function sent(fetchMock: ReturnType<typeof vi.fn>) {
  const [url, init] = fetchMock.mock.calls[0]!;
  return { url: String(url), headers: init.headers as Record<string, string>, body: JSON.parse(init.body as string) };
}

afterEach(() => vi.unstubAllGlobals());

describe('OpenAI and xAI (Responses API)', () => {
  const ok = {
    status: 'completed',
    output: [{ type: 'message', content: [{ type: 'output_text', text: '{"a":"x"}' }] }],
    usage: { input_tokens: 12, output_tokens: 5 },
  };

  it.each([
    ['openai', 'https://api.openai.com/v1/responses'],
    ['xai', 'https://api.x.ai/v1/responses'],
  ] as const)('%s sends a strict json_schema request and reads the output text', async (id, url) => {
    const f = stubFetch(200, ok);
    const res = await getProvider(id).complete(req, { apiKey: 'k1', model: 'm1' });
    const s = sent(f);
    expect(s.url).toBe(url);
    expect(s.headers.Authorization).toBe('Bearer k1');
    expect(s.body).toEqual({
      model: 'm1',
      input: [
        { role: 'system', content: 'Be honest.' },
        { role: 'user', content: 'Hi' },
      ],
      max_output_tokens: 500,
      text: { format: { type: 'json_schema', name: 'answer', schema, strict: true } },
    });
    expect(res).toEqual({ text: '{"a":"x"}', usage: { inputTokens: 12, outputTokens: 5 } });
  });

  it('treats a cut-off response as a bad response', async () => {
    stubFetch(200, { ...ok, status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } });
    await expect(getProvider('openai').complete(req, { apiKey: 'k', model: 'm' })).rejects.toMatchObject({ kind: 'bad_response', truncated: true });
  });

  it('maps insufficient_quota to no_credit and other 429s to rate_limit', async () => {
    stubFetch(429, { error: { code: 'insufficient_quota', message: 'You exceeded your current quota' } });
    await expect(getProvider('openai').complete(req, { apiKey: 'k', model: 'm' })).rejects.toMatchObject({ kind: 'no_credit' });
    stubFetch(429, { error: { code: 'rate_limit_exceeded', message: 'slow down' } });
    await expect(getProvider('xai').complete(req, { apiKey: 'k', model: 'm' })).rejects.toMatchObject({ kind: 'rate_limit' });
  });
});

describe('Anthropic', () => {
  const ok = {
    content: [
      { type: 'thinking', thinking: '' },
      { type: 'text', text: '{"a":"x"}' },
    ],
    stop_reason: 'end_turn',
    usage: { input_tokens: 20, output_tokens: 7 },
  };

  // Sonnet 5.5 / Opus 5.5 / Fable 5.1 reject forced tool_choice with a 400, so structured output uses output_config.format.
  it('sends a json_schema output format (no forced tool) and the browser-access header', async () => {
    const f = stubFetch(200, ok);
    const res = await getProvider('anthropic').complete(req, { apiKey: 'sk-ant', model: 'claude-sonnet-5-5' });
    const s = sent(f);
    expect(s.url).toBe('https://api.anthropic.com/v1/messages');
    expect(s.headers['x-api-key']).toBe('sk-ant');
    expect(s.headers['anthropic-version']).toBe('2023-06-01');
    expect(s.headers['anthropic-dangerous-direct-browser-access']).toBe('true');
    expect(s.body).toEqual({
      model: 'claude-sonnet-5-5',
      max_tokens: 500,
      system: 'Be honest.',
      messages: [{ role: 'user', content: 'Hi' }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
    });
    expect(JSON.parse(res.text)).toEqual({ a: 'x' });
    expect(res.usage).toEqual({ inputTokens: 20, outputTokens: 7 });
  });

  it('reads plain text replies when no schema is given', async () => {
    stubFetch(200, { content: [{ type: 'text', text: 'Hello' }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } });
    const f = vi.mocked(fetch);
    const res = await getProvider('anthropic').complete({ system: 's', messages: [{ role: 'user', content: 'x' }] }, { apiKey: 'k', model: 'm' });
    expect(res.text).toBe('Hello');
    expect(sent(f).body.output_config).toEqual({ effort: 'medium' });
  });

  it('maps a low credit balance to no_credit', async () => {
    stubFetch(400, { type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' } });
    await expect(getProvider('anthropic').complete(req, { apiKey: 'k', model: 'm' })).rejects.toMatchObject({ kind: 'no_credit' });
  });
});

describe('Gemini', () => {
  const ok = {
    candidates: [{ content: { parts: [{ text: '{"a":"x"}' }] }, finishReason: 'STOP' }],
    usageMetadata: { promptTokenCount: 9, candidatesTokenCount: 3 },
  };

  it('sends systemInstruction and a JSON schema in generationConfig', async () => {
    const f = stubFetch(200, ok);
    const res = await getProvider('gemini').complete(
      { ...req, messages: [{ role: 'user', content: 'Hi' }, { role: 'assistant', content: 'Yo' }, { role: 'user', content: 'Again' }] },
      { apiKey: 'g-key', model: 'gemini-3.8-flash' },
    );
    const s = sent(f);
    expect(s.url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent');
    expect(s.headers['x-goog-api-key']).toBe('g-key');
    expect(s.body).toEqual({
      systemInstruction: { parts: [{ text: 'Be honest.' }] },
      contents: [
        { role: 'user', parts: [{ text: 'Hi' }] },
        { role: 'model', parts: [{ text: 'Yo' }] },
        { role: 'user', parts: [{ text: 'Again' }] },
      ],
      generationConfig: { maxOutputTokens: 500, responseMimeType: 'application/json', responseJsonSchema: schema },
    });
    expect(res).toEqual({ text: '{"a":"x"}', usage: { inputTokens: 9, outputTokens: 3 } });
  });

  it('maps API_KEY_INVALID to invalid_key', async () => {
    stubFetch(400, { error: { code: 400, status: 'INVALID_ARGUMENT', message: 'API key not valid.', details: [{ reason: 'API_KEY_INVALID' }] } });
    await expect(getProvider('gemini').complete(req, { apiKey: 'k', model: 'm' })).rejects.toMatchObject({ kind: 'invalid_key' });
  });

  it('treats a MAX_TOKENS finish as a bad response', async () => {
    stubFetch(200, { ...ok, candidates: [{ content: { parts: [{ text: '{"a":' }] }, finishReason: 'MAX_TOKENS' }] });
    await expect(getProvider('gemini').complete(req, { apiKey: 'k', model: 'm' })).rejects.toMatchObject({ kind: 'bad_response', truncated: true });
  });

  it('marks an Anthropic max_tokens stop as cut off', async () => {
    stubFetch(200, { content: [{ type: 'text', text: 'partial' }], stop_reason: 'max_tokens', usage: { input_tokens: 1, output_tokens: 1 } });
    await expect(getProvider('anthropic').complete(req, { apiKey: 'k', model: 'm' })).rejects.toMatchObject({ kind: 'bad_response', truncated: true });
  });
});

describe('shared error handling', () => {
  it.each(['openai', 'anthropic', 'gemini', 'xai'] as const)('%s: 401 rejects as invalid_key from listModels', async (id) => {
    stubFetch(401, { error: { message: 'bad key' } });
    const err = await getProvider(id).listModels('nope').catch((e) => e);
    expect(err).toBeInstanceOf(AiError);
    expect(err.kind).toBe('invalid_key');
  });

  it('maps a network failure to network', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(getProvider('openai').complete(req, { apiKey: 'k', model: 'm' })).rejects.toMatchObject({ kind: 'network' });
  });

  it('maps an abort to timeout', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('The operation was aborted.', 'AbortError')));
    await expect(getProvider('gemini').complete(req, { apiKey: 'k', model: 'm' })).rejects.toMatchObject({ kind: 'timeout' });
  });

  it('lists models from each provider', async () => {
    stubFetch(200, { data: [{ id: 'gpt-6.1-sol' }, { id: 'gpt-6-luna' }] });
    expect(await getProvider('openai').listModels('k')).toEqual(['gpt-6.1-sol', 'gpt-6-luna']);
    stubFetch(200, { models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }, { name: 'models/embed', supportedGenerationMethods: ['embedContent'] }] });
    expect(await getProvider('gemini').listModels('k')).toEqual(['gemini-3.8-flash']);
  });

  it('has a default model for every provider', () => {
    expect(Object.keys(DEFAULT_MODELS).sort()).toEqual(['anthropic', 'gemini', 'openai', 'xai']);
  });
});
