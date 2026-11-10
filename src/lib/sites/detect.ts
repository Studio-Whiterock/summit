// Which job site a page belongs to, and one stable key per job (spec §5.3).
import type { SiteId } from '../types';

export function detectSite(url: string): SiteId {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return 'generic';
  }
  const host = u.hostname;
  if (host === 'boards.greenhouse.io' || host === 'job-boards.greenhouse.io' || u.searchParams.has('gh_jid')) return 'greenhouse';
  // MyGreenhouse candidate portal: job pages (/jobs/<company>/<id>) carry the application; the dashboard stays generic.
  if (host === 'my.greenhouse.io' && u.pathname.startsWith('/jobs/')) return 'greenhouse';
  if (host === 'jobs.lever.co' || host === 'jobs.eu.lever.co') return 'lever';
  if (host === 'jobs.ashbyhq.com') return 'ashby';
  if (host.endsWith('.myworkdayjobs.com') || host.endsWith('.myworkdaysite.com')) return 'workday';
  if ((host === 'linkedin.com' || host.endsWith('.linkedin.com')) && u.pathname.startsWith('/jobs')) return 'linkedin';
  if (host === 'indeed.com' || host.endsWith('.indeed.com')) return 'indeed';
  return 'generic';
}

/** Sites whose terms forbid automation: summit only reads the open posting there, never writes to the page. */
export function isReadOnly(site: SiteId): boolean {
  return site === 'linkedin' || site === 'indeed';
}

/** Sites with a form adapter: Greenhouse, Lever, Ashby, Workday. */
export function canFill(site: SiteId): boolean {
  return site !== 'generic' && !isReadOnly(site);
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

export function jobKeyFor(url: string, site: SiteId): string {
  const u = new URL(url);
  const generic = `generic:${u.origin}${u.pathname}`;
  switch (site) {
    case 'greenhouse': {
      const id = u.searchParams.get('gh_jid') ?? u.searchParams.get('token') ?? u.pathname.match(/\/jobs\/(?:[^/]+\/)?(\d+)/)?.[1];
      return id ? `greenhouse:${id}` : generic;
    }
    case 'lever':
    case 'ashby': {
      const id = u.pathname.match(UUID)?.[0];
      return id ? `${site}:${id.toLowerCase()}` : generic;
    }
    case 'workday': {
      const ids = [...u.pathname.matchAll(/_([A-Z]{0,4}R?-?\d{3,}(?:-\d+)?)(?=\/|$)/g)];
      const id = ids.at(-1)?.[1];
      return id ? `workday:${u.hostname}:${id}` : generic;
    }
    case 'linkedin': {
      const id = u.searchParams.get('currentJobId') ?? u.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)/)?.[1];
      return id ? `linkedin:${id}` : generic;
    }
    case 'indeed': {
      const id = u.searchParams.get('jk') ?? u.searchParams.get('vjk');
      return id ? `indeed:${id}` : generic;
    }
    default:
      return generic;
  }
}
