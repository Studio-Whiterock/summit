// Shared domain types. Names here are used across the codebase; see plan Task 3.
import type { FieldReport } from './fill/types';

export type ProviderId = 'openai' | 'anthropic' | 'gemini' | 'xai';
export type SiteId = 'greenhouse' | 'lever' | 'ashby' | 'workday' | 'linkedin' | 'indeed' | 'generic';
export type Tier = 'P1' | 'P2' | 'P3';
export type Paper = 'letter' | 'a4';
export type FactKind = 'preference' | 'correction' | 'confirmed' | 'never_claim';

export interface Profile {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  city: string;
  country: string;
  linkedin?: string;
  github?: string;
  portfolio?: string;
  workAuthorization?: { authorizedIn: string[]; needsSponsorship: boolean };
}

export interface Preferences {
  pageTarget: 1 | 2 | 'auto';
  paper: Paper;
  slug: string;
  contactLine?: string;
}

export interface ProviderSettings {
  active: ProviderId | null;
  keys: Partial<Record<ProviderId, string>>;
  models: Partial<Record<ProviderId, string>>;
}

export interface LicenseState {
  key: string;
  instanceId: string;
  kind: 'paid' | 'trial';
  expiresAt: string | null;
  lastValidatedAt: string;
  status: 'active' | 'expired' | 'disabled' | 'inactive';
}

export interface SyncSettings {
  drive: { enabled: boolean };
  obsidian: { enabled: boolean; folderName?: string };
  notion: { enabled: boolean; token?: string; parentPageId?: string; rootPageId?: string; databaseId?: string; dataSourceId?: string };
}

export interface SetupState {
  completed: boolean;
  step: 'license' | 'provider' | 'profile' | 'resume' | 'sync';
}

export interface FactEntry {
  id: string;
  kind: FactKind;
  text: string;
  role?: string;
  topic?: string;
  /** YYYY-MM-DD */
  date: string;
  origin: 'setup' | 'question' | 'revision' | 'manual';
}

export interface BaseResume {
  /** ISO 639-1 */
  language: string;
  markdown: string;
  approved: boolean;
  updatedAt: string;
}

export interface SupportingDoc {
  id: string;
  name: string;
  text: string;
}

export interface Requirement {
  id: string;
  tier: Tier;
  text: string;
  keywords: string[];
}

export interface Posting {
  title: string;
  company: string;
  location: string;
  language: string;
  requirements: Requirement[];
}

export interface Evidence {
  requirementId: string;
  status: 'strong' | 'partial' | 'gap';
  evidence: string;
  source: 'base' | 'facts' | 'none';
}

export interface FactDraft {
  kind: FactKind;
  text: string;
  role?: string;
  topic?: string;
}

export interface GapQuestion {
  id: string;
  topic: string;
  requirementId: string | null;
  kind: 'gap' | 'inferred';
  text: string;
  options: { label: string; fact: FactDraft | null }[];
}

export interface Variant {
  id: string;
  jobKey: string;
  applicationId: string | null;
  language: string;
  markdown: string;
  pdf: Uint8Array | null;
  version: number;
  status: 'draft' | 'approved' | 'sent';
  fileBase: string;
  createdAt: string;
  updatedAt: string;
}

export interface Application {
  id: string;
  company: string;
  role: string;
  /** YYYY-MM-DD: the day it was prepared; summit can't see whether Submit was pressed. */
  preparedAt: string;
  postingUrl: string;
  site: SiteId;
  variantId: string;
}

export interface JobReview {
  flagged: string[];
  changes: string[];
  pages: number;
  pageTarget: 1 | 2;
  overTarget: boolean;
  problems: string[];
  atsText: string;
  /** No base resume in the posting's language, so the English one was used. */
  fallbackLanguage: boolean;
}

export type JobStep = 'read' | 'extracted' | 'mapped' | 'questions' | 'written' | 'approved';

export interface JobContext {
  jobKey: string;
  url: string;
  site: SiteId;
  pageText: string;
  /** The user pasted the posting text instead of summit reading the page. */
  pasted?: boolean;
  posting?: Posting;
  evidence?: Evidence[];
  questions?: GapQuestion[];
  answered: string[];
  variantId?: string;
  /** What the last write produced, for the review section of the panel. */
  review?: JobReview;
  /** The form summit last filled for this job, so a revision can re-attach the PDF even after the panel was closed. */
  fill?: { tabId: number; frameId: number; reports: FieldReport[] };
  step: JobStep;
  error?: { step: JobStep; kind: string; message: string };
  updatedAt: string;
}
