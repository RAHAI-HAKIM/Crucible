import type { Paginated, Versioned } from '@/types/api';

/*
 * PROPOSED, awaiting the F18 backend: the server has no backup API today. The names of a run follow `BackupRun` in
 * docs/architecture/data-model.md; everything else is a proposal (docs/design/F18_backup_requirements.md).
 * A code the screen does not know is accepted and shown as "unknown", never as a success.
 */
export const RUN_STATUSES = ['scheduled', 'running', 'completed', 'failed'] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];
export type BackupHealth = 'ok' | 'late' | 'failed' | 'not_configured';

/** The result of really restoring this backup in a test. `null`: it was never restored in a test. */
export interface RestoreTest {
  status: 'passed' | 'failed' | (string & {});
  at: string | null;
}

/** Where the files go. `label` is a name for people: never an address with a user, a password, a key or a token. */
export interface BackupLocation {
  label: string;
  /** `null`: the server does not know whether it is another machine */
  separateHost: boolean | null;
}

export interface BackupRun {
  ref: string;
  status: RunStatus | (string & {});
  startedAt: string | null;
  finishedAt: string | null;
  sizeBytes: number | null;
  location: BackupLocation | null;
  /** a stable code, never the text of the server's error */
  errorCode: string | null;
  /** absent: the server does not follow restore tests */
  restoreTest?: RestoreTest | null;
}

export interface BackupSchedule extends Versioned {
  enabled: boolean;
  frequency: 'nightly' | (string & {});
  /** HH:MM in `timeZone` */
  startTime: string;
  timeZone: string;
}

export interface RestorePoint {
  ref: string;
  /** the data will be as it was at this moment */
  dataAt: string;
  restoreTest?: RestoreTest | null;
}

export interface RestoreRun {
  id: string;
  backupRef: string;
  status: 'running' | 'completed' | 'failed' | (string & {});
  startedAt: string;
  finishedAt: string | null;
  startedBy: string;
}

/** Period for the data in Crucible, not for the backup files. Without limits, it cannot be changed. */
export interface DataRetention extends Versioned {
  years: number | null;
  minYears: number | null;
  maxYears: number | null;
}

/** Each part is `null` when the server does not have it. */
export interface BackupSettings {
  health: BackupHealth | (string & {});
  lastCompleted: BackupRun | null;
  /** `null`: none is planned. Absent: the server does not say. */
  nextRunAt?: string | null;
  location: BackupLocation | null;
  schedule: BackupSchedule | null;
  restore: { points: RestorePoint[]; latest: RestoreRun | null } | null;
  retention: DataRetention | null;
  allowedActions: { canEditSchedule: boolean; canDisableSchedule: boolean; canRestore: boolean; canEditRetention: boolean };
}

export type RunFilter = 'all' | RunStatus;
export type BackupRunPage = Paginated<BackupRun>;
export type SchedulePayload = Pick<BackupSchedule, 'enabled' | 'startTime'>;
export interface RetentionPayload {
  years: number;
}
