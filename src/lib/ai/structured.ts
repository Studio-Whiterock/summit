// One place that turns "ask the user's AI provider" into validated data.
import { z } from 'zod';
import { providers } from '../storage/settings';
import { AiError } from './errors';
import { DEFAULT_MODELS, getProvider } from './registry';
import { DEFAULT_MAX_TOKENS, type CallOptions, type CompletionRequest, type CompletionResult, type Provider } from './types';

type Usage = CompletionResult['usage'];

/** JSON Schema that every provider's strict mode accepts: all properties required, no extras, no $schema. */
export function strictJsonSchema(schema: z.ZodType): object {
  const strict = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(strict);
    if (!node || typeof node !== 'object') return node;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node)) if (k !== '$schema') out[k] = strict(v);
    if (out.type === 'object' && out.properties && typeof out.properties === 'object') {
      out.required = Object.keys(out.properties);
      out.additionalProperties = false;
    }
    return out;
  };
  return strict(z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' })) as object;
}

async function resolve() {
  const s = await providers.getValue();
  const id = s.active;
  const apiKey = id ? s.keys[id] : undefined;
  if (!id || !apiKey) throw new AiError('invalid_key', "Add an AI provider key in summit's settings first.");
  return { provider: getProvider(id), apiKey, model: s.models[id] || DEFAULT_MODELS[id] };
}

const add = (a: Usage, b: Usage): Usage => ({ inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens });

/** One call; an answer cut off at the token limit is retried once with twice the output budget. */
async function completeWithRoom(provider: Provider, req: CompletionRequest, o: CallOptions): Promise<CompletionResult> {
  try {
    return await provider.complete(req, o);
  } catch (e) {
    if (!(e as { truncated?: boolean }).truncated) throw e;
    return provider.complete({ ...req, maxTokens: (req.maxTokens ?? DEFAULT_MAX_TOKENS) * 2 }, o);
  }
}

export async function callText(req: Omit<CompletionRequest, 'schema'>, signal?: AbortSignal): Promise<CompletionResult> {
  const { provider, apiKey, model } = await resolve();
  return completeWithRoom(provider, req, { apiKey, model, signal });
}

export async function callStructured<T>(
  schema: z.ZodType<T>,
  name: string,
  req: Omit<CompletionRequest, 'schema'>,
  signal?: AbortSignal,
): Promise<{ data: T; usage: Usage }> {
  const { provider, apiKey, model } = await resolve();
  const json = strictJsonSchema(schema);
  let messages = req.messages;
  let usage: Usage = { inputTokens: 0, outputTokens: 0 };

  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await completeWithRoom(provider, { ...req, messages, schema: { name, json } }, { apiKey, model, signal });
    usage = add(usage, res.usage);
    let problem: string;
    try {
      const parsed = schema.safeParse(JSON.parse(res.text));
      if (parsed.success) return { data: parsed.data, usage };
      problem = parsed.error.issues
        .slice(0, 5)
        .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
        .join('; ');
    } catch {
      problem = 'it was not valid JSON';
    }
    messages = [
      ...req.messages,
      { role: 'assistant', content: res.text },
      { role: 'user', content: `Your previous reply did not match the required JSON schema: ${problem}. Reply again with only valid JSON.` },
    ];
  }
  throw new AiError('bad_response', "The AI provider's answer didn't have the expected shape. Try again.");
}
