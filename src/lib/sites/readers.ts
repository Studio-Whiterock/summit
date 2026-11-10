// Reads the posting out of the page the user has open (runs inside the page, via src/entrypoints/reader.ts).
import { Readability } from '@mozilla/readability';
import type { SiteId } from '../types';

export interface ReadResult {
  title?: string;
  company?: string;
  location?: string;
  text: string;
  status: 'ok' | 'too_short' | 'truncated';
}

export const MIN_TEXT = 400;
export const MAX_TEXT = 60_000;

const BLOCK = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'BR', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TR', 'UL', 'OL', 'DL', 'DT', 'DD', 'HEADER', 'FOOTER', 'MAIN', 'BLOCKQUOTE', 'PRE', 'TABLE']);
const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'TEMPLATE', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'NAV']);

/** Text with paragraphs and list items on their own lines ("- " for list items); no layout engine needed. */
export function blockText(root: Node): string {
  let out = '';
  const walk = (n: Node) => {
    if (n.nodeType === 3) {
      out += (n.textContent ?? '').replace(/\s+/g, ' ');
      return;
    }
    if (n.nodeType !== 1) return;
    const el = n as Element;
    if (SKIP.has(el.tagName) || el.getAttribute('aria-hidden') === 'true') return;
    if (el.tagName === 'LI') out += '\n- ';
    else if (BLOCK.has(el.tagName)) out += '\n';
    for (const c of Array.from(el.childNodes)) walk(c);
    if (BLOCK.has(el.tagName) || el.tagName === 'LI') out += '\n';
  };
  walk(root);
  return out
    .split('\n')
    .map((l) => l.replace(/ /g, ' ').replace(/\s+/g, ' ').trim())
    .filter((l, i, a) => l && !(l === '-' && a[i + 1] === undefined))
    .filter((l) => l !== '-')
    .join('\n');
}

const text = (doc: Document, sel: string) => {
  const el = doc.querySelector(sel);
  return el ? blockText(el).replace(/\n/g, ' ').trim() || undefined : undefined;
};
const meta = (doc: Document, prop: string) =>
  doc.querySelector(`meta[property="${prop}"], meta[name="${prop}"]`)?.getAttribute('content')?.trim() || undefined;
const docTitle = (doc: Document) => doc.querySelector('title')?.textContent?.trim() ?? '';

interface Parts {
  title?: string;
  company?: string;
  location?: string;
  body?: Element | null;
}

// Company boards (.job__*) and the MyGreenhouse application dialog (.application-*).
function greenhouse(doc: Document): Parts {
  return {
    title: text(doc, '.job__title h1, h1.section-header, .application-form-header--title, h1') ?? meta(doc, 'og:title'),
    company: text(doc, '.application-form-header--company-name') ?? docTitle(doc).match(/ at (.+)$/)?.[1],
    location: text(doc, '.job__location'),
    body: doc.querySelector('.job__description, .application-description'),
  };
}

function lever(doc: Document): Parts {
  return {
    title: text(doc, '.posting-headline h2'),
    company: docTitle(doc).split(' - ')[0]?.trim(),
    location: text(doc, '.posting-categories .location'),
    body: doc.querySelector('.posting-page .content') ?? doc.querySelector('[data-qa="job-description"]'),
  };
}

function ashby(doc: Document): Parts {
  const locHeading = Array.from(doc.querySelectorAll('h2')).find((h) => h.textContent?.trim() === 'Location');
  return {
    title: text(doc, '.ashby-job-posting-heading'),
    company: docTitle(doc).match(/ @ (.+)$/)?.[1],
    location: locHeading?.nextElementSibling?.textContent?.trim(),
    body: doc.querySelector('.ashby-job-posting-description'),
  };
}

function workday(doc: Document): Parts {
  const header = text(doc, '[data-automation-id="headerTitle"]');
  return {
    title: text(doc, '[data-automation-id="jobPostingHeader"]'),
    company: header?.match(/careers at (.+)/i)?.[1]?.trim(),
    location: doc.querySelector('[data-automation-id="locations"] dd')?.textContent?.trim(),
    body: doc.querySelector('[data-automation-id="jobPostingDescription"]'),
  };
}

function linkedin(doc: Document): Parts {
  return {
    title: text(doc, '.topcard__title, .job-details-jobs-unified-top-card__job-title, h1'),
    company: text(doc, '.topcard__org-name-link, .job-details-jobs-unified-top-card__company-name'),
    location: text(doc, '.topcard__flavor-row .topcard__flavor--bullet'),
    body: doc.querySelector('.show-more-less-html__markup, .jobs-description__content, #job-details'),
  };
}

function generic(doc: Document): Parts {
  const t = docTitle(doc);
  const at = t.match(/^(.+?) at (.+?)(?:\s+[|–—-]\s+.*)?$/);
  const article = new Readability(doc.cloneNode(true) as Document, { charThreshold: 200 }).parse();
  const body = article?.content ? new DOMParser().parseFromString(article.content, 'text/html').body : doc.body;
  return {
    title: text(doc, 'h1') ?? at?.[1] ?? article?.title ?? undefined,
    company: at?.[2] ?? meta(doc, 'og:site_name'),
    body,
  };
}

const READERS: Record<SiteId, (doc: Document) => Parts> = {
  greenhouse,
  lever,
  ashby,
  workday,
  linkedin,
  indeed: generic,
  generic,
};

export function readPosting(doc: Document, site: SiteId): ReadResult {
  let parts = READERS[site](doc);
  if (!parts.body && site !== 'generic') parts = { ...generic(doc), ...Object.fromEntries(Object.entries(parts).filter(([, v]) => v)) };
  const body = parts.body ? blockText(parts.body) : '';
  let full = [parts.title, parts.company, parts.location, body].filter(Boolean).join('\n');
  let status: ReadResult['status'] = 'ok';
  if (full.length > MAX_TEXT) {
    full = full.slice(0, MAX_TEXT);
    status = 'truncated';
  } else if (body.length < MIN_TEXT) {
    status = 'too_short';
  }
  return {
    ...(parts.title ? { title: parts.title } : {}),
    ...(parts.company ? { company: parts.company } : {}),
    ...(parts.location ? { location: parts.location } : {}),
    text: full,
    status,
  };
}
