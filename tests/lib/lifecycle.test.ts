import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createLifecycle } from '../../src/lib/lifecycle';

const freezeJob = vi.fn(async (_key: string) => {});
let now = 1_000_000;
const life = () => createLifecycle({ freezeJob, now: () => now });

beforeEach(() => {
  freezeJob.mockClear();
  now = 1_000_000;
});

describe('variant becomes sent when the user leaves the job', () => {
  it('freezes once when the tab moves to a different job', async () => {
    const l = life();
    await l.jobOpened(7, 'greenhouse:123');
    await l.tabUpdated(7, 'https://job-boards.greenhouse.io/acme/jobs/999');
    await l.tabUpdated(7, 'https://job-boards.greenhouse.io/acme/jobs/1000');
    expect(freezeJob).toHaveBeenCalledTimes(1);
    expect(freezeJob).toHaveBeenCalledWith('greenhouse:123');
  });

  it('does not freeze when the URL changes within the same job', async () => {
    const l = life();
    await l.jobOpened(7, 'greenhouse:123');
    await l.tabUpdated(7, 'https://job-boards.greenhouse.io/acme/jobs/123#app');
    await l.tabUpdated(7, 'https://job-boards.greenhouse.io/embed/job_app?for=acme&token=123');
    expect(freezeJob).not.toHaveBeenCalled();
  });

  it('freezes when the tab is closed', async () => {
    const l = life();
    await l.jobOpened(7, 'lever:abc');
    await l.tabRemoved(7);
    expect(freezeJob).toHaveBeenCalledWith('lever:abc');
  });

  it('keeps the job open while another tab still has it', async () => {
    const l = life();
    await l.jobOpened(7, 'lever:abc');
    await l.jobOpened(8, 'lever:abc');
    await l.tabRemoved(7);
    expect(freezeJob).not.toHaveBeenCalled();
    await l.tabRemoved(8);
    expect(freezeJob).toHaveBeenCalledTimes(1);
  });

  it('keeps state across a service worker restart', async () => {
    await life().jobOpened(7, 'lever:abc');
    await life().tabRemoved(7);
    expect(freezeJob).toHaveBeenCalledWith('lever:abc');
  });
});

describe('LinkedIn "Apply on company website" carry-over', () => {
  it('offers to continue the LinkedIn job in a tab it opened onto a supported ATS within 10 minutes', async () => {
    const l = life();
    await l.jobOpened(3, 'linkedin:4437671367');
    await l.tabCreated({ id: 9, openerTabId: 3 });
    now += 9 * 60_000;
    expect(await l.carryOffer(9, 'https://job-boards.greenhouse.io/nebius/jobs/55')).toEqual({ fromJobKey: 'linkedin:4437671367' });
  });

  it('stops offering after 10 minutes', async () => {
    const l = life();
    await l.jobOpened(3, 'linkedin:4437671367');
    await l.tabCreated({ id: 9, openerTabId: 3 });
    now += 11 * 60_000;
    expect(await l.carryOffer(9, 'https://job-boards.greenhouse.io/nebius/jobs/55')).toBeNull();
  });

  it('offers from a generic page summit could not fill, e.g. the my.greenhouse.io dashboard', async () => {
    const l = life();
    await l.jobOpened(3, 'generic:https://my.greenhouse.io/dashboard');
    await l.tabCreated({ id: 9, openerTabId: 3 });
    expect(await l.carryOffer(9, 'https://job-boards.greenhouse.io/mode/jobs/55')).toEqual({ fromJobKey: 'generic:https://my.greenhouse.io/dashboard' });
  });

  it('only offers from jobs summit could not fill, onto sites summit can fill', async () => {
    const l = life();
    await l.jobOpened(3, 'lever:abc');
    await l.tabCreated({ id: 9, openerTabId: 3 });
    expect(await l.carryOffer(9, 'https://job-boards.greenhouse.io/x/jobs/1')).toBeNull();
    await l.jobOpened(4, 'linkedin:1');
    await l.tabCreated({ id: 10, openerTabId: 4 });
    expect(await l.carryOffer(10, 'https://example.com/careers/1')).toBeNull();
  });

  it('does not freeze a carried job when its LinkedIn tab moves on', async () => {
    const l = life();
    await l.jobOpened(3, 'linkedin:1');
    await l.jobCarried('linkedin:1', 9, 'greenhouse:55');
    await l.tabUpdated(3, 'https://www.linkedin.com/jobs/view/2');
    expect(freezeJob).not.toHaveBeenCalled();
    await l.tabRemoved(9);
    expect(freezeJob).toHaveBeenCalledWith('greenhouse:55');
  });
});
