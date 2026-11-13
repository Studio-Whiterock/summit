import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readPosting } from '../../../src/lib/sites/readers';
import type { SiteId } from '../../../src/lib/types';

const load = (name: string) => new DOMParser().parseFromString(readFileSync(`tests/fixtures/sites/${name}.html`, 'utf8'), 'text/html');

describe('readPosting on captured pages', () => {
  it.each<[string, SiteId, string, string, string, string]>([
    ['greenhouse-posting', 'greenhouse', 'Account Executive, AI Native', 'Anthropic', 'New York City, NY', 'Anthropic’s mission is to create reliable, interpretable, and steerable AI systems'],
    ['greenhouse-mygreenhouse-form', 'greenhouse', 'Software Engineer (Backend-Java)', 'Nava PBC', '', 'Nava is a consultancy and public benefit corporation'],
    ['greenhouse-embed-posting', 'greenhouse', 'Account Executive, AI Native', 'Anthropic', 'New York City, NY', 'Anthropic’s mission is to create reliable, interpretable, and steerable AI systems'],
    ['lever-posting', 'lever', 'Administrative Business Partner', 'Palantir Technologies', 'Singapore', 'Palantir builds the world’s leading software for data-driven decisions'],
    ['ashby-posting', 'ashby', 'Research Engineer', 'OpenAI', 'San Francisco', 'you will be considered for Research Engineer roles across all teams at OpenAI'],
    ['workday-posting', 'workday', 'Senior Software Engineer, Platform Engineering', 'NVIDIA', 'Santa Clara', 'NVIDIA has been transforming computer graphics, PC gaming, and accelerated computing'],
    ['linkedin-posting', 'linkedin', 'Senior Backend Engineer', 'Nebius', 'Berlin, Germany', 'Nebius is leading a new era in cloud infrastructure'],
    ['generic-posting', 'generic', 'FDE (Forward Deployment Engineer)', 'REVER', '', 'An FDE is an engineer who works where the product meets the customer.'],
  ])('%s', (fixture, site, title, company, location, phrase) => {
    const r = readPosting(load(fixture), site);
    expect(r.status).toBe('ok');
    expect(r.title).toBe(title);
    expect(r.company).toBe(company);
    if (location) expect(r.location).toContain(location);
    expect(r.text).toContain(phrase);
  });

  it('keeps list items and paragraphs on their own lines', () => {
    const r = readPosting(load('lever-posting'), 'lever');
    expect(r.text).toMatch(/\n- Provide administrative support to a portfolio of individuals\/teams across the business\./);
  });
});

describe('readPosting limits', () => {
  const page = (body: string) => new DOMParser().parseFromString(`<html><head><title>Job</title></head><body><main>${body}</main></body></html>`, 'text/html');

  it('reports pages with almost no text as too short', () => {
    const r = readPosting(page(`<p>${'a'.repeat(200)}</p>`), 'generic');
    expect(r.status).toBe('too_short');
  });

  it('cuts very long pages at 60,000 characters', () => {
    const r = readPosting(page(`<p>${'word '.repeat(20_000)}</p>`), 'generic');
    expect(r.status).toBe('truncated');
    expect(r.text.length).toBe(60_000);
  });
});
