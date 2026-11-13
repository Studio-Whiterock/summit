import { describe, expect, it } from 'vitest';
import { detectSite, isReadOnly, jobKeyFor } from '../../../src/lib/sites/detect';

describe('detectSite', () => {
  it.each([
    ['https://job-boards.greenhouse.io/acme/jobs/123', 'greenhouse'],
    ['https://boards.greenhouse.io/embed/job_app?for=acme&token=123', 'greenhouse'],
    ['https://www.acme.com/careers/job?gh_jid=123', 'greenhouse'],
    ['https://my.greenhouse.io/jobs/navapbc/4482367009?query=java&work_type%5B%5D=remote', 'greenhouse'],
    ['https://my.greenhouse.io/dashboard', 'generic'],
    ['https://jobs.lever.co/palantir/6ed76ce8-4156-4b60-b120-403538bd66cd/apply', 'lever'],
    ['https://jobs.eu.lever.co/acme/6ed76ce8-4156-4b60-b120-403538bd66cd', 'lever'],
    ['https://jobs.ashbyhq.com/openai/240d459b-696d-43eb-8497-fab3e56ecd9b/application', 'ashby'],
    ['https://acme.wd5.myworkdayjobs.com/en-US/External/job/Berlin/Engineer_R123', 'workday'],
    ['https://acme.wd1.myworkdaysite.com/recruiting/acme/External/job/X_JR1', 'workday'],
    ['https://www.linkedin.com/jobs/view/4012', 'linkedin'],
    ['https://de.linkedin.com/jobs/view/senior-backend-engineer-at-nebius-4437671367', 'linkedin'],
    ['https://de.indeed.com/viewjob?jk=abc123', 'indeed'],
    ['https://example.com/careers/x', 'generic'],
    ['https://www.linkedin.com/feed/', 'generic'],
  ])('%s → %s', (url, site) => {
    expect(detectSite(url)).toBe(site);
  });

  it('marks LinkedIn and Indeed read-only', () => {
    expect(isReadOnly('linkedin')).toBe(true);
    expect(isReadOnly('indeed')).toBe(true);
    expect(isReadOnly('greenhouse')).toBe(false);
    expect(isReadOnly('generic')).toBe(false);
  });
});

describe('jobKeyFor', () => {
  const key = (url: string) => jobKeyFor(url, detectSite(url));

  it('gives one key to a Greenhouse job wherever it is shown', () => {
    expect(key('https://job-boards.greenhouse.io/anthropic/jobs/4461450008')).toBe('greenhouse:4461450008');
    expect(key('https://job-boards.greenhouse.io/anthropic/jobs/4461450008#app')).toBe('greenhouse:4461450008');
    expect(key('https://job-boards.greenhouse.io/anthropic/jobs/4461450008?gh_src=x')).toBe('greenhouse:4461450008');
    expect(key('https://job-boards.greenhouse.io/embed/job_app?for=anthropic&token=4461450008')).toBe('greenhouse:4461450008');
    expect(key('https://www.anthropic.com/careers/job?gh_jid=4461450008')).toBe('greenhouse:4461450008');
    expect(key('https://my.greenhouse.io/jobs/anthropic/4461450008?from_recommendation=true&query=java')).toBe('greenhouse:4461450008');
  });

  it('gives the posting and its application page the same key', () => {
    expect(key('https://jobs.lever.co/palantir/6ed76ce8-4156-4b60-b120-403538bd66cd')).toBe(key('https://jobs.lever.co/palantir/6ed76ce8-4156-4b60-b120-403538bd66cd/apply'));
    expect(key('https://jobs.ashbyhq.com/openai/240d459b-696d-43eb-8497-fab3e56ecd9b')).toBe('ashby:240d459b-696d-43eb-8497-fab3e56ecd9b');
    expect(key('https://jobs.ashbyhq.com/openai/240d459b-696d-43eb-8497-fab3e56ecd9b/application')).toBe('ashby:240d459b-696d-43eb-8497-fab3e56ecd9b');
    expect(key('https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite/job/US-CA-Santa-Clara/Senior-Software-Engineer--Platform-Engineering_JR2015832/apply/applyManually')).toBe(
      'workday:nvidia.wd5.myworkdayjobs.com:JR2015832',
    );
  });

  it('reads LinkedIn job ids from the path or the currentJobId parameter', () => {
    expect(key('https://de.linkedin.com/jobs/view/senior-backend-engineer-at-nebius-4437671367')).toBe('linkedin:4437671367');
    expect(key('https://www.linkedin.com/jobs/search/?currentJobId=4437671367&keywords=x')).toBe('linkedin:4437671367');
    expect(key('https://de.indeed.com/viewjob?jk=abc123&from=serp')).toBe('indeed:abc123');
  });

  it('falls back to the page address without query or hash', () => {
    expect(key('https://example.com/careers/x?utm=1#top')).toBe('generic:https://example.com/careers/x');
  });
});
