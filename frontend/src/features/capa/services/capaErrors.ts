import { isApiError, type FieldErrors } from '@/lib/api';

/** Codes of `capa.errors`, used by the forms and for the server's answers. */
export type CapaErrorCode =
  | 'ncrRequired' | 'sameSite' | 'problemRequired' | 'typeRequired' | 'descriptionRequired' | 'ownerRequired' | 'dueRequired'
  | 'commentRequired' | 'tooLong' | 'invalid';

/** PROPOSED: the answer to any write on a closed CAPA. */
const CLOSED = 'capa_closed';

export const isVersionConflict = (e: unknown) => isApiError(e) && e.code === 'version_conflict';
export const isClosedMeanwhile = (e: unknown) => isApiError(e) && e.code === CLOSED;
/** Existing code of the PIN service: 422, like a wrong PIN, but typing it again cannot help. */
export const isPinNotSet = (e: unknown) => isApiError(e) && e.code === 'pin_not_set';
/** A list has no "missing record": 404 means that the server does not have the CAPA API. */
export const isApiMissing = (e: unknown) => isApiError(e) && e.kind === 'not_found';

const REQUIRED: Record<string, CapaErrorCode> = {
  ncrRefs: 'ncrRequired', problem: 'problemRequired', type: 'typeRequired', description: 'descriptionRequired', ownerId: 'ownerRequired',
  dueDate: 'dueRequired', comment: 'commentRequired',
};

function messageOf(field: string, code: string): CapaErrorCode {
  if (['required', 'blank', 'null', 'empty'].includes(code)) return REQUIRED[field] ?? 'invalid';
  return code === 'max_length' ? 'tooLong' : 'invalid';
}

/** The server's field errors that belong to the form. `complete` is false when a general message is needed too. */
export function fieldErrors<F extends string>(e: unknown, names: readonly F[]): { fields: [F, CapaErrorCode][]; complete: boolean } {
  const errors: FieldErrors = isApiError(e) && e.kind === 'validation' ? e.fieldErrors : {};
  const entries = Object.entries(errors);
  const fields = entries.flatMap(([field, codes]): [F, CapaErrorCode][] => {
    const name = names.find((n) => n === field);
    return name ? [[name, messageOf(name, codes[0] ?? '')]] : [];
  });
  return { fields, complete: entries.length > 0 && fields.length === entries.length };
}
