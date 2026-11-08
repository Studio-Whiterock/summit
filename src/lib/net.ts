import { ALLOWED_HOSTS } from './hosts';

export { ALLOWED_HOSTS };

export class BlockedHostError extends Error {
  constructor(url: string) {
    super(`summit does not contact ${url}`);
    this.name = 'BlockedHostError';
  }
}

const allowed = new Set<string>(ALLOWED_HOSTS);

// Every network call in summit goes through here, so the allowlist in the spec is enforced in one place.
export function netFetch(input: string | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(input);
  if (url.protocol !== 'https:' || !allowed.has(url.hostname)) {
    return Promise.reject(new BlockedHostError(url.origin));
  }
  return fetch(input, init);
}
