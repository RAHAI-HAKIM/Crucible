import { isApiError, type FieldErrors } from '@/lib/api';

/** Codes of `plans.errors`, used by the forms and for the server's answers. */
export type PlanErrorCode =
  | 'required' | 'tooLong' | 'number' | 'wholeNumber' | 'decimals' | 'invalid' | 'notAllowed'
  | 'oneLimit' | 'limitsOrder' | 'acceptance' | 'duplicateCode';

/** Codes the backend services already raise (backend/apps/plans/services.py). */
const STATUS_CHANGED = ['invalid_plan_status', 'plan_version_locked'];
/**
 * PROVISIONAL: today the database rule "one active plan per site, product and stage" answers with the same `invalid`
 * code as any other rule, so the API needs a code of its own. `planId` and `planCode` name the existing plan.
 */
const DUPLICATE_PLAN = 'active_plan_exists';

export const isVersionConflict = (e: unknown) => isApiError(e) && e.code === 'version_conflict';
export const isStatusChanged = (e: unknown) => isApiError(e) && STATUS_CHANGED.includes(e.code ?? '');

export function duplicatePlan(e: unknown): { id?: string; code?: string } | undefined {
  if (!isApiError(e) || e.code !== DUPLICATE_PLAN) return undefined;
  const { planId, planCode } = e.details;
  return { id: typeof planId === 'string' ? planId : undefined, code: typeof planCode === 'string' ? planCode : undefined };
}

/** Server validation codes (Django, DRF and the plan models' own) as messages of `plans.errors`. */
const FIELD_CODES: Record<string, PlanErrorCode> = {
  required: 'required', blank: 'required', null: 'required',
  max_length: 'tooLong',
  unique: 'duplicateCode', unique_together: 'duplicateCode',
  lsl_usl: 'limitsOrder',
  not_allowed: 'notAllowed',
};

/** The name of a field in the form, for an error the server reports under the model's name (`unit` for `unitId`). */
const formName = (field: string, names: string[]) => (names.includes(field) ? field : names.find((n) => n === `${field}Id`));

/**
 * The server's field errors, by form field. `complete` is false when an error belongs to no field of the form, so the
 * form must also show a general message.
 */
export function fieldErrors(e: unknown, names: string[]): { fields: [string, PlanErrorCode][]; complete: boolean } {
  const errors: FieldErrors = isApiError(e) && e.kind === 'validation' ? e.fieldErrors : {};
  const fields: [string, PlanErrorCode][] = [];
  let complete = Object.keys(errors).length > 0;
  for (const [field, codes] of Object.entries(errors)) {
    const server = codes[0] ?? '';
    // "code repeated in its plan or site" covers two fields, so Django reports it without a field name
    const name = formName(field, names) ?? (server === 'unique_together' && names.includes('code') ? 'code' : undefined);
    if (!name) {
      complete = false;
      continue;
    }
    const code: PlanErrorCode =
      name === 'fixedAcceptanceNumber' && server === 'max_value' ? 'acceptance'
      : name === 'lsl' && server === 'required' ? 'oneLimit'
      : FIELD_CODES[server] ?? 'invalid';
    fields.push([name, code]);
  }
  return { fields, complete };
}
