import { netFetch } from '../net';

export type AiErrorKind = 'invalid_key' | 'rate_limit' | 'no_credit' | 'timeout' | 'network' | 'bad_response' | 'other';

export class AiError extends Error {
  /** The answer hit the output-token limit; worth one retry with a larger budget. */
  readonly truncated: boolean;
  constructor(
    readonly kind: AiErrorKind,
    message: string,
    opts: { truncated?: boolean } = {},
  ) {
    super(message);
    this.name = 'AiError';
    this.truncated = opts.truncated ?? false;
  }
}

export type Classifier = (status: number, body: unknown) => AiErrorKind;

const TIMEOUT_MS = 90_000;

function messageOf(body: unknown): string {
  const b = body as { error?: { message?: string } | string; message?: string } | null;
  if (typeof b?.error === 'string') return b.error;
  return b?.error?.message ?? b?.message ?? 'The AI provider returned an error.';
}

/** fetch through the allowlist with a timeout, mapping failures to AiError. */
export async function requestJson(
  url: string,
  init: { method?: 'GET' | 'POST'; headers: Record<string, string>; body?: unknown; signal?: AbortSignal },
  classify: Classifier,
): Promise<unknown> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  let res: Response;
  try {
    res = await netFetch(url, {
      method: init.method ?? 'POST',
      headers: { ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}), ...init.headers },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal,
    });
  } catch (e) {
    const name = (e as { name?: string }).name;
    if (name === 'AbortError' || name === 'TimeoutError') throw new AiError('timeout', 'The AI provider took too long to answer.');
    throw new AiError('network', 'Could not reach the AI provider. Check your connection.');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new AiError(classify(res.status, body), messageOf(body));
  return body;
}
