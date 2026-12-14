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

const readBuilt = (path: string) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
};

describe('built manifest', () => {
  const built = readBuilt('.output/chrome-mv3/manifest.json');

  it.skipIf(!built)('requests exactly the permissions from the spec', () => {
    expect([...built.permissions].sort()).toEqual(
      ['activeTab', 'alarms', 'identity', 'scripting', 'sidePanel', 'storage', 'unlimitedStorage'].sort(),
    );
    expect(built.host_permissions).toEqual(MANIFEST_HOST_PERMISSIONS);
    expect(built.optional_host_permissions).toEqual(['<all_urls>']);
  });
});

describe('built Firefox manifest', () => {
  const built = readBuilt('.output/firefox-mv3/manifest.json');

  it.skipIf(!built)('uses the sidebar and leaves out what only Chrome has', () => {
    expect(built.manifest_version).toBe(3);
    expect(built.sidebar_action.default_panel).toBe('sidepanel.html');
    expect(built.background.scripts).toEqual(['background.js']);
    expect([...built.permissions].sort()).toEqual(['activeTab', 'alarms', 'scripting', 'storage', 'unlimitedStorage']);
    expect(built.host_permissions).toEqual(MANIFEST_HOST_PERMISSIONS.filter((h) => !h.startsWith('https://www.googleapis.com/')));
    expect(built.side_panel ?? built.oauth2 ?? built.key).toBeUndefined();
    expect(built.browser_specific_settings.gecko).toMatchObject({ id: 'summit@studio-whiterock', strict_min_version: '140.0' });
    expect(built.browser_specific_settings.gecko.data_collection_permissions.required).not.toContain('none');
  });
});
