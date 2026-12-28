import { RUN_STATUSES, type BackupHealth, type BackupRun, type BackupSettings, type DataRetention, type RestoreRun, type RestoreTest, type RunStatus } from './types';

/* What the screen may say. In doubt it says "unknown": a wrong "backed up" is worse than no information. */

export type ShownHealth = BackupHealth | 'unknown';

/** `stale`: the last request failed, so an earlier answer no longer proves anything. */
export function shownHealth(s: Pick<BackupSettings, 'health' | 'lastCompleted'>, stale: boolean): ShownHealth {
  if (stale) return 'unknown';
  if (s.health === 'ok') return s.lastCompleted && shownStatus(s.lastCompleted) === 'completed' ? 'ok' : 'unknown';
  return (['late', 'failed', 'not_configured'] as const).find((x) => x === s.health) ?? 'unknown';
}

/** "Completed" needs a recorded end. */
export function shownStatus(r: Pick<BackupRun, 'status' | 'finishedAt'>): RunStatus | 'unknown' {
  const status = RUN_STATUSES.find((x) => x === r.status);
  return !status || (status === 'completed' && !r.finishedAt) ? 'unknown' : status;
}

/** A run that should have ended has no recorded end. */
export const endMissing = (r: Pick<BackupRun, 'status' | 'finishedAt'>) => !r.finishedAt && r.status !== 'running' && r.status !== 'scheduled';

/** Seconds, or `null` when the server gave no usable start and end. */
export function durationSeconds(r: Pick<BackupRun, 'startedAt' | 'finishedAt'>): number | null {
  if (!r.startedAt || !r.finishedAt) return null;
  const s = Math.round((Date.parse(r.finishedAt) - Date.parse(r.startedAt)) / 1000);
  return s >= 0 ? s : null;
}

export type ShownTest = 'never' | 'passed' | 'failed' | 'unknown';
/** Only a dated test counts. A backup record alone proves nothing. */
export function shownTest(t: RestoreTest | null | undefined): ShownTest {
  if (t === null) return 'never';
  return (t?.at && (['passed', 'failed'] as const).find((x) => x === t.status)) || 'unknown';
}

const SECRET = /:\/\/[^/\s]*@|[?&;][^=\s]+=|\b(password|passwd|pwd|secret|token|api_?key|access_?key|account_?key|signature|credential)\w*\s*[=:]/i;
/** Last safeguard: the server must never send such a value. `null` when the text may hold a secret. */
export const safeLabel = (label: string) => (SECRET.test(label) ? null : label);

/** An error code, or nothing: never a sentence, a path or a trace. */
export const safeCode = (c: string | null) => (c && /^[\w.-]{1,60}$/.test(c) ? c : null);

export type ShownRestore = 'running' | 'completed' | 'failed' | 'unknown';
export function shownRestore(r: Pick<RestoreRun, 'status' | 'finishedAt'>, stale: boolean): ShownRestore {
  if (stale) return 'unknown';
  if (r.status === 'completed') return r.finishedAt ? 'completed' : 'unknown';
  return (['running', 'failed'] as const).find((x) => x === r.status) ?? 'unknown';
}

/** The limits of the server, or `null` when they are missing or make no sense. */
export function retentionLimits(r: Pick<DataRetention, 'minYears' | 'maxYears'>): { min: number; max: number } | null {
  const { minYears: min, maxYears: max } = r;
  return min != null && max != null && Number.isInteger(min) && Number.isInteger(max) && min >= 0 && max >= min ? { min, max } : null;
}
