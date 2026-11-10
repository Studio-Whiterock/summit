import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALLOWED_HOSTS, JOB_SITE_MATCHES, MANIFEST_HOST_PERMISSIONS } from '../src/lib/hosts';

describe('manifest host permissions', () => {
  it('covers exactly the allowlisted API hosts plus the job sites', () => {
    const apiPatterns = MANIFEST_HOST_PERMISSIONS.filter((p) => !JOB_SITE_MATCHES.includes(p));
    expect(apiPatterns.map((p) => new URL(p.replace('/*', '/')).hostname).sort()).toEqual([...ALLOWED_HOSTS].sort());
  });

  it('lists the network allowlist from the spec', () => {
    expect([...ALLOWED_HOSTS].sort()).toEqual(
      [
        'api.anthropic.com',
        'api.lemonsqueezy.com',
        'api.notion.com',
        'api.openai.com',
        'api.x.ai',
        'generativelanguage.googleapis.com',
        'www.googleapis.com',
      ].sort(),
    );
  });

  it('includes every supported job site', () => {
    expect(JOB_SITE_MATCHES).toEqual([
      'https://boards.greenhouse.io/*',
      'https://job-boards.greenhouse.io/*',
      'https://my.greenhouse.io/*',
      'https://jobs.lever.co/*',
      'https://jobs.eu.lever.co/*',
      'https://jobs.ashbyhq.com/*',
      'https://*.myworkdayjobs.com/*',
      'https://*.myworkdaysite.com/*',
      'https://*.linkedin.com/jobs/*',
      'https://*.indeed.com/*',
    ]);
  });
});

describe('built manifest', () => {
  const path = '.output/chrome-mv3/manifest.json';
  const built = (() => {
    try {
      return JSON.parse(readFileSync(path, 'utf8'));
    } catch {
      return null;
    }
  })();

  it.skipIf(!built)('requests exactly the permissions from the spec', () => {
    expect([...built.permissions].sort()).toEqual(
      ['activeTab', 'alarms', 'identity', 'scripting', 'sidePanel', 'storage', 'unlimitedStorage'].sort(),
    );
    expect(built.host_permissions).toEqual(MANIFEST_HOST_PERMISSIONS);
    expect(built.optional_host_permissions).toEqual(['<all_urls>']);
  });
});
