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
    this.version(1).stores({
      baseResumes: '&language',
      facts: 'id, kind, topic, date',
      supportingDocs: 'id',
      variants: 'id, jobKey, applicationId, status',
      applications: 'id, preparedAt',
      jobs: '&jobKey, updatedAt',
      syncState: '[target+path]',
      handles: '&name',
    });
  }
}

export const db = new SummitDB();
