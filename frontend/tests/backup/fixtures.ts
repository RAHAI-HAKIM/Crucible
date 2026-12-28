/** Test data only. Shapes follow the proposed types of the feature; nothing in `src` imports this file. */
import type { SessionUser } from '@/features/auth';
import type { BackupRun, BackupSettings, DataRetention, RestoreRun } from '@/features/backup';

const site = { id: 'site-1', name: 'Site test' };
/** No backup right exists in the session: the rights come with the settings. */
export const user: SessionUser = {
  id: 'user-1', name: 'Utilisateur Test', workId: 'T-0001', role: 'ADMINISTRATOR', initials: 'UT', site, siteScope: [site], allowedActions: ['users.manage'],
};

export const run = (over: Partial<BackupRun> = {}): BackupRun => ({
  ref: 'BKP-TEST-1', status: 'completed', startedAt: '2026-12-27T01:00:00Z', finishedAt: '2026-12-27T01:12:30Z', sizeBytes: 5 * 1048576,
  location: { label: 'Stockage de test', separateHost: true }, errorCode: null, restoreTest: null, ...over,
});

export const retention = (over: Partial<DataRetention> = {}): DataRetention => ({ version: 3, updatedAt: '2026-12-01T00:00:00Z', years: 7, minYears: 2, maxYears: 12, ...over });

export const restoreRun = (over: Partial<RestoreRun> = {}): RestoreRun => ({
  id: 'restore-1', backupRef: 'BKP-TEST-1', status: 'running', startedAt: '2026-12-28T10:00:00Z', finishedAt: null, startedBy: 'Personne Test', ...over,
});

export const ALL = { canEditSchedule: true, canDisableSchedule: true, canRestore: true, canEditRetention: true };
export const NONE = { canEditSchedule: false, canDisableSchedule: false, canRestore: false, canEditRetention: false };

export const settings = (over: Partial<BackupSettings> = {}): BackupSettings => ({
  health: 'ok', lastCompleted: run(), nextRunAt: '2026-12-29T01:00:00Z', location: { label: 'Stockage de test', separateHost: true },
  schedule: { version: 5, updatedAt: '2026-12-01T00:00:00Z', enabled: true, frequency: 'nightly', startTime: '02:00', timeZone: 'Africa/Algiers' },
  restore: { points: [{ ref: 'BKP-TEST-1', dataAt: '2026-12-27T01:00:00Z', restoreTest: null }], latest: null },
  retention: retention(), allowedActions: ALL, ...over,
});
