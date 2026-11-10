import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { fillActiveTab, readActiveTab, requestOriginPermission } from '../../src/lib/messaging';
import { detectSite } from '../../src/lib/sites/detect';
import { profile } from '../../src/lib/storage/settings';

type Exec = (opts: { target: { tabId: number; allFrames?: boolean; frameIds?: number[] }; files?: string[]; func?: unknown; args?: unknown[] }) => Promise<unknown>;
let exec: ReturnType<typeof vi.fn<Exec>>;

beforeEach(async () => {
  exec = vi.fn<Exec>();
  (fakeBrowser as unknown as { scripting: { executeScript: Exec } }).scripting = { executeScript: exec };
  vi.spyOn(fakeBrowser.tabs, 'query').mockResolvedValue([{ id: 5, url: 'https://www.acme.com/careers/backend?gh_jid=123' } ] as never);
  await profile.setValue({ firstName: 'Jane', lastName: 'Doe', email: 'j@x.io', phone: '1', city: 'Berlin', country: 'Germany' });
});

const frame = (frameId: number, url: string, text: string) => ({
  frameId,
  result: { url, site: detectSite(url), read: { text, status: 'ok' } },
});

describe('readActiveTab', () => {
  it('uses the frame with the most posting text, e.g. an embedded Greenhouse board', async () => {
    exec.mockResolvedValue([
      frame(0, 'https://www.acme.com/careers/backend?gh_jid=123', 'short company page'),
      frame(4, 'https://job-boards.greenhouse.io/embed/job_app?for=acme&token=123', 'a long job posting '.repeat(50)),
    ]);
    const r = await readActiveTab();
    expect(r).toMatchObject({ tabId: 5, tabUrl: 'https://www.acme.com/careers/backend?gh_jid=123', frameId: 4, site: 'greenhouse', url: 'https://job-boards.greenhouse.io/embed/job_app?for=acme&token=123', fillable: true });
    expect(exec.mock.calls[0]![0]).toEqual({ target: { tabId: 5, allFrames: true }, files: ['/reader.js'] });
  });

  it('is fillable when the posting is on the company page but the Greenhouse form is in an embedded frame', async () => {
    exec.mockResolvedValue([
      frame(0, 'https://www.acme.com/careers/backend', 'a long job posting '.repeat(50)),
      frame(4, 'https://job-boards.greenhouse.io/embed/job_app?for=acme&token=123', 'Apply for this job'),
    ]);
    expect(await readActiveTab()).toMatchObject({ frameId: 0, site: 'generic', fillable: true });
  });

  it('is not fillable when no frame is on a supported ATS', async () => {
    exec.mockResolvedValue([frame(0, 'https://my.greenhouse.io/dashboard', 'a long job posting '.repeat(50))]);
    expect(await readActiveTab()).toMatchObject({ site: 'generic', fillable: false });
  });

  it('asks for permission on a site summit cannot read yet', async () => {
    vi.spyOn(fakeBrowser.tabs, 'query').mockResolvedValue([{ id: 5, url: 'https://careers.example.com/jobs/1' } ] as never);
    exec.mockRejectedValue(new Error('Cannot access contents of the page. Extension manifest must request permission to access the respective host.'));
    expect(await readActiveTab()).toMatchObject({ needsPermission: 'https://careers.example.com', tabId: 5, tabUrl: 'https://careers.example.com/jobs/1' });
  });

  it('reports pages summit can never read', async () => {
    vi.spyOn(fakeBrowser.tabs, 'query').mockResolvedValue([{ id: 5, url: 'chrome://settings' } ] as never);
    expect(await readActiveTab()).toMatchObject({ notAPage: true, tabId: 5 });
    expect(exec).not.toHaveBeenCalled();
  });
});

describe('requestOriginPermission', () => {
  it('asks for that one site only', async () => {
    const request = vi.spyOn(fakeBrowser.permissions, 'request').mockResolvedValue(true as never);
    expect(await requestOriginPermission('https://careers.example.com')).toBe(true);
    expect(request).toHaveBeenCalledWith({ origins: ['https://careers.example.com/*'] });
  });
});

describe('fillActiveTab', () => {
  it('fills in the frame that has the form and passes the profile and PDF, never an API key', async () => {
    exec.mockImplementation(async (opts) => {
      if (opts.files) return [{ frameId: 0, result: undefined }, { frameId: 4, result: undefined }];
      const [method] = opts.args as [string];
      if (method === 'count') return [{ frameId: 0, result: 0 }, { frameId: 4, result: 9 }];
      return [{ frameId: opts.target.frameIds![0], result: { ok: true, value: [{ index: 0, label: 'Email', status: 'filled', value: 'j@x.io' }] } }];
    });
    const res = await fillActiveTab(5, new Uint8Array([37, 80]), 'jane-doe-resume-acme.pdf');
    expect(res).toEqual({ frameId: 4, reports: [{ index: 0, label: 'Email', status: 'filled', value: 'j@x.io' }] });
    const fillCall = exec.mock.calls.find((c) => (c[0].args as [string] | undefined)?.[0] === 'fill')!;
    expect(fillCall[0].target).toEqual({ tabId: 5, frameIds: [4] });
    const [, args] = fillCall[0].args as [string, unknown[]];
    expect(args).toEqual([{ firstName: 'Jane', lastName: 'Doe', email: 'j@x.io', phone: '1', city: 'Berlin', country: 'Germany' }, [37, 80], 'jane-doe-resume-acme.pdf']);
    expect(JSON.stringify(fillCall[0])).not.toMatch(/sk-|apiKey/);
  });

  it('surfaces a read-only site as an error', async () => {
    exec.mockImplementation(async (opts) => {
      if (opts.files) return [{ frameId: 0 }];
      const [method] = opts.args as [string];
      if (method === 'count') return [{ frameId: 0, result: 3 }];
      return [{ frameId: 0, result: { ok: false, error: 'summit only reads postings on this site; it never fills its forms.' } }];
    });
    await expect(fillActiveTab(5, new Uint8Array(), 'x.pdf')).rejects.toThrow('only reads postings');
  });

  it('says so when no frame has form fields', async () => {
    exec.mockImplementation(async (opts) => (opts.files ? [{ frameId: 0 }] : [{ frameId: 0, result: 0 }]));
    await expect(fillActiveTab(5, new Uint8Array(), 'x.pdf')).rejects.toThrow(/application form/);
  });
});

describe('onActiveJobChange', () => {
  it('ignores tab switches in other windows', async () => {
    const { onActiveJobChange } = await import('../../src/lib/messaging');
    vi.spyOn(fakeBrowser.windows, 'getCurrent').mockResolvedValue({ id: 10 } as never);
    vi.spyOn(fakeBrowser.tabs, 'get').mockResolvedValue({ id: 7, url: 'https://jobs.lever.co/x/1' } as never);
    const cb = vi.fn();
    const stop = onActiveJobChange(cb);
    await fakeBrowser.tabs.onActivated.trigger({ tabId: 7, windowId: 99 });
    await fakeBrowser.tabs.onActivated.trigger({ tabId: 7, windowId: 10 });
    await new Promise((r) => setTimeout(r, 0));
    expect(cb).toHaveBeenCalledTimes(1);
    expect(cb).toHaveBeenCalledWith({ tabId: 7, url: 'https://jobs.lever.co/x/1' });
    stop();
  });
});

