// The only hosts summit may contact (spec §11). Adding one is a spec change.
export const ALLOWED_HOSTS = [
  'api.openai.com',
  'api.anthropic.com',
  'generativelanguage.googleapis.com',
  'api.x.ai',
  'api.lemonsqueezy.com',
  'www.googleapis.com',
  'api.notion.com',
] as const;

// Job sites summit reads (and, except LinkedIn and Indeed, fills) without asking for extra permission.
export const JOB_SITE_MATCHES = [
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
];

export const MANIFEST_HOST_PERMISSIONS = [...ALLOWED_HOSTS.map((h) => `https://${h}/*`), ...JOB_SITE_MATCHES];
