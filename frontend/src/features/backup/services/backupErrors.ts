import { isApiError } from '@/lib/api';

/** Codes of `backup.errors` used by the forms. */
export type BackupErrorCode = 'time' | 'whole' | 'range' | 'invalid';

export const isVersionConflict = (e: unknown) => isApiError(e) && e.code === 'version_conflict';
/** These addresses hold no record that can be missing: 404 means that the server does not have the PROPOSED backup API. */
export const isApiMissing = (e: unknown) => isApiError(e) && e.kind === 'not_found';
/** The API client refuses to send while offline, so the server cannot have received anything. */
export const isNotSent = (e: unknown) => isApiError(e) && e.kind === 'network' && e.message === 'offline';

/**
 * What a failed restore request means. Only a clear refusal proves that nothing started: after a lost connection or a
 * server error, the restore may be running.
 */
export function restoreOutcome(e: unknown): 'notSent' | 'refused' | 'unknown' {
  if (isNotSent(e)) return 'notSent';
  return isApiError(e) && e.status >= 400 && e.status < 500 && e.status !== 408 ? 'refused' : 'unknown';
}

/** The form fields that the server refused. `complete` is false when a general message is needed too. */
export function refusedFields<F extends string>(e: unknown, names: readonly F[]): { fields: F[]; complete: boolean } {
  const sent = isApiError(e) && e.kind === 'validation' ? Object.keys(e.fieldErrors) : [];
  const fields = names.filter((n) => sent.includes(n));
  return { fields, complete: sent.length > 0 && fields.length === sent.length };
}
