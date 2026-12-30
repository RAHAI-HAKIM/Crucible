import { isApiError } from '@/lib/api';

/** Codes of `ncr.errors` that belong to one field. */
export type NcrFieldError = 'required' | 'positive' | 'integer' | 'tooLong' | 'lotNotFound' | 'invalid';

export function fieldMessage(field: string, code: string): NcrFieldError {
  if (field === 'lotCode' && code === 'not_found') return 'lotNotFound';
  if (code === 'required' || code === 'blank' || code === 'null') return 'required';
  if (code === 'positive' || code === 'min_value') return 'positive';
  if (code === 'integer') return 'integer';
  return code === 'max_length' ? 'tooLong' : 'invalid';
}

/** The server's field errors that belong to the form. `complete` is false when a general message is needed too. */
export function fieldErrors<F extends string>(e: unknown, names: readonly F[]): { fields: [F, NcrFieldError][]; complete: boolean } {
  const entries = isApiError(e) && e.kind === 'validation' ? Object.entries(e.fieldErrors) : [];
  const fields = entries.flatMap(([field, codes]): [F, NcrFieldError][] => {
    const name = names.find((n) => n === field);
    return name ? [[name, fieldMessage(name, codes[0] ?? '')]] : [];
  });
  return { fields, complete: entries.length > 0 && fields.length === entries.length };
}

/** Why a write was refused, as a key of `ncr.errors`. */
export function refusal(e: unknown): 'offline' | 'changed' | 'movedOn' | 'sentBefore' | 'denied' | 'gone' | 'refused' | 'saveFailed' {
  if (!isApiError(e)) return 'saveFailed';
  if (e.kind === 'network') return e.message === 'offline' ? 'offline' : 'saveFailed';
  if (e.code === 'version_conflict') return 'changed';
  if (e.code === 'invalid_ncr_transition') return 'movedOn';
  // the first request was accepted, its answer was lost, and the form was changed before sending again
  if (e.code === 'idempotency_mismatch') return 'sentBefore';
  if (e.kind === 'forbidden') return 'denied';
  if (e.kind === 'not_found') return 'gone';
  return e.kind === 'validation' ? 'refused' : 'saveFailed';
}
