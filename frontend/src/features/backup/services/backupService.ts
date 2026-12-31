import { apiClient } from '@/lib/api';
import type { BackupRunPage, BackupSchedule, BackupSettings, DataRetention, RetentionPayload, RestoreRun, RunFilter, SchedulePayload } from '../types';

/*
 * PROPOSED, awaiting the F18 backend. No backup endpoint exists: every path, method and body below is a proposal that
 * follows the rest of the API (camelCase, `expectedVersion` with `If-Match`, `Idempotency-Key` on creation).
 * This is the only file that knows them. The browser never touches a file, a database or a storage service.
 */
const BACKUPS = '/backups';

const stamped = (r: { version: number }, body: object) => [{ ...body, expectedVersion: r.version }, { ifMatchVersion: r.version }] as const;

export const backupService = {
  settings: (signal?: AbortSignal) => apiClient.get<BackupSettings>(`${BACKUPS}/settings`, undefined, signal),
  runs: (status: RunFilter, page: number, signal?: AbortSignal) =>
    apiClient.get<BackupRunPage>(`${BACKUPS}/runs`, { status: status === 'all' ? undefined : status, page }, signal),
  saveSchedule: (s: Pick<BackupSchedule, 'version'>, payload: SchedulePayload) => apiClient.patch<unknown>(`${BACKUPS}/schedule`, ...stamped(s, payload)),
  saveRetention: (r: Pick<DataRetention, 'version'>, payload: RetentionPayload) => apiClient.patch<unknown>(`${BACKUPS}/data-retention`, ...stamped(r, payload)),
  /** Asks the server to start a restore. The answer says that it was accepted, not that it is done. */
  restore: (backupRef: string, confirmation: string, idempotencyKey: string) =>
    apiClient.post<RestoreRun>(`${BACKUPS}/restores`, { backupRef, confirmation }, { idempotencyKey }),
};

export const backupKeys = {
  all: ['backup'] as const,
  settings: ['backup', 'settings'] as const,
  runs: (status: RunFilter, page: number) => ['backup', 'runs', status, page] as const,
};
