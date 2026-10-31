import { afterEach, describe, expect, it, vi } from 'vitest';
import { BlockedHostError, netFetch } from '../../src/lib/net';

describe('netFetch', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('passes allowed https hosts through to fetch', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('ok'));
    vi.stubGlobal('fetch', fetchMock);
    const res = await netFetch('https://api.anthropic.com/v1/messages', { method: 'POST' });
    expect(await res.text()).toBe('ok');
    expect(fetchMock).toHaveBeenCalledWith('https://api.anthropic.com/v1/messages', { method: 'POST' });
  });

  it.each([
    'https://evil.example.com/steal',
    'http://api.openai.com/v1/chat/completions',
    'https://api.openai.com.evil.com/v1',
    'https://sub.api.notion.com/v1',
  ])('blocks %s without calling fetch', async (url) => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(netFetch(url)).rejects.toBeInstanceOf(BlockedHostError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
