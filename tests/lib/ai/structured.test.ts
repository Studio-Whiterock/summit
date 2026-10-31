import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { CompletionRequest } from '../../../src/lib/ai/types';

const complete = vi.fn();
vi.mock('../../../src/lib/ai/registry', () => ({
  getProvider: () => ({ id: 'anthropic', complete, listModels: vi.fn(), testKey: vi.fn() }),
  DEFAULT_MODELS: { openai: 'o', anthropic: 'claude-sonnet-5-5', gemini: 'g', xai: 'x' },
}));

const { callStructured, callText, strictJsonSchema } = await import('../../../src/lib/ai/structured');
const { estimateCost, TYPICAL_APPLICATION_USAGE } = await import('../../../src/lib/ai/cost');
const { providers } = await import('../../../src/lib/storage/settings');

const usage = { inputTokens: 10, outputTokens: 2 };
const Answer = z.object({ title: z.string(), tags: z.array(z.string()) });
const req = { system: 'sys', messages: [{ role: 'user' as const, content: 'go' }] };

beforeEach(async () => {
  complete.mockReset();
  await providers.setValue({ active: 'anthropic', keys: { anthropic: 'sk-ant' }, models: {} });
});

describe('callStructured', () => {
  it('returns parsed data and uses the default model when none is chosen', async () => {
    complete.mockResolvedValue({ text: '{"title":"Engineer","tags":["go"]}', usage });
    const res = await callStructured(Answer, 'answer', req);
    expect(res.data).toEqual({ title: 'Engineer', tags: ['go'] });
    expect(complete.mock.calls[0]![1]).toMatchObject({ apiKey: 'sk-ant', model: 'claude-sonnet-5-5' });
  });

  it('sends a strict JSON schema for the zod schema', async () => {
    complete.mockResolvedValue({ text: '{"title":"x","tags":[]}', usage });
    await callStructured(Answer, 'answer', req);
    const sent = (complete.mock.calls[0]![0] as CompletionRequest).schema!;
    expect(sent.name).toBe('answer');
    expect(sent.json).toEqual({
      type: 'object',
      properties: { title: { type: 'string' }, tags: { type: 'array', items: { type: 'string' } } },
      required: ['title', 'tags'],
      additionalProperties: false,
    });
  });

  it('retries once with the validation problem when the first reply does not match', async () => {
    complete
      .mockResolvedValueOnce({ text: '{"title":3}', usage })
      .mockResolvedValueOnce({ text: '{"title":"ok","tags":[]}', usage });
    const res = await callStructured(Answer, 'answer', req);
    expect(res.data.title).toBe('ok');
    expect(complete).toHaveBeenCalledTimes(2);
    const retry = (complete.mock.calls[1]![0] as CompletionRequest).messages;
    expect(retry.at(-2)).toEqual({ role: 'assistant', content: '{"title":3}' });
    expect(retry.at(-1)!.content).toMatch(/^Your previous reply did not match the required JSON schema: .+\. Reply again with only valid JSON\.$/);
    expect(res.usage).toEqual({ inputTokens: 20, outputTokens: 4 });
  });

  it('gives up with bad_response after a second mismatch', async () => {
    complete.mockResolvedValue({ text: 'not json at all', usage });
    await expect(callStructured(Answer, 'answer', req)).rejects.toMatchObject({ kind: 'bad_response' });
    expect(complete).toHaveBeenCalledTimes(2);
  });

  it('retries a cut-off answer once with twice the output budget', async () => {
    const { AiError } = await import('../../../src/lib/ai/errors');
    complete
      .mockRejectedValueOnce(new AiError('bad_response', 'The answer was cut off (max_tokens).', { truncated: true }))
      .mockResolvedValueOnce({ text: '{"title":"ok","tags":[]}', usage });
    const res = await callStructured(Answer, 'answer', { ...req, maxTokens: 1000 });
    expect(res.data.title).toBe('ok');
    expect((complete.mock.calls[1]![0] as CompletionRequest).maxTokens).toBe(2000);
  });

  it('retries a cut-off plain-text answer too, but only once', async () => {
    const { AiError } = await import('../../../src/lib/ai/errors');
    complete.mockRejectedValue(new AiError('bad_response', 'cut off', { truncated: true }));
    await expect(callText(req)).rejects.toMatchObject({ kind: 'bad_response' });
    expect(complete).toHaveBeenCalledTimes(2);
    expect((complete.mock.calls[1]![0] as CompletionRequest).maxTokens).toBe(32000);
  });

  it('asks for a key when no provider is set up', async () => {
    await providers.setValue({ active: null, keys: {}, models: {} });
    await expect(callStructured(Answer, 'answer', req)).rejects.toMatchObject({ kind: 'invalid_key' });
    expect(complete).not.toHaveBeenCalled();
  });

  it('uses the model the user picked', async () => {
    await providers.setValue({ active: 'anthropic', keys: { anthropic: 'k' }, models: { anthropic: 'claude-opus-5-5' } });
    complete.mockResolvedValue({ text: 'hello', usage });
    expect((await callText(req)).text).toBe('hello');
    expect(complete.mock.calls[0]![1]).toMatchObject({ model: 'claude-opus-5-5' });
  });
});

describe('strictJsonSchema', () => {
  it('requires every property, forbids extras and drops $schema, recursively', () => {
    const s = strictJsonSchema(z.object({ a: z.string().optional(), b: z.object({ c: z.number() }) }));
    expect(s).toEqual({
      type: 'object',
      properties: { a: { type: 'string' }, b: { type: 'object', properties: { c: { type: 'number' } }, required: ['c'], additionalProperties: false } },
      required: ['a', 'b'],
      additionalProperties: false,
    });
  });
});

describe('estimateCost', () => {
  it('gives a rough range from token counts for known models', () => {
    expect(estimateCost('claude-sonnet-5-5', { inputTokens: 1_000_000, outputTokens: 100_000 })).toEqual({ low: 2.4, high: 4.5 });
  });

  it('returns null for models without a known price', () => {
    expect(estimateCost('some-new-model', TYPICAL_APPLICATION_USAGE)).toBeNull();
  });
});
