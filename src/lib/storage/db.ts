// Documents and anything large or queryable live in IndexedDB (spec §7.1).
import Dexie, { type EntityTable } from 'dexie';
import type { Application, BaseResume, FactEntry, JobContext, SupportingDoc, Variant } from '../types';

export interface SyncStateRow {
  target: string;
  path: string;
  hash: string;
  remoteId?: string;
  syncedAt: string;
}

export interface HandleRow {
  name: string;
  handle: FileSystemDirectoryHandle;
}

export class SummitDB extends Dexie {
  baseResumes!: EntityTable<BaseResume, 'language'>;
  facts!: EntityTable<FactEntry, 'id'>;
  supportingDocs!: EntityTable<SupportingDoc, 'id'>;
  variants!: EntityTable<Variant, 'id'>;
  applications!: EntityTable<Application, 'id'>;
  jobs!: EntityTable<JobContext, 'jobKey'>;
  syncState!: Dexie.Table<SyncStateRow, [string, string]>;
  handles!: EntityTable<HandleRow, 'name'>;

  constructor() {
    super('summit');
    // Only indexes something queries: variants by status, applications by date. v2 dropped the unused ones.
    this.version(2).stores({
      baseResumes: '&language',
      facts: 'id',
      supportingDocs: 'id',
      variants: 'id, status',
      applications: 'id, preparedAt',
      jobs: '&jobKey',
      syncState: '[target+path]',
      handles: '&name',
    });
  }
}

export const db = new SummitDB();
