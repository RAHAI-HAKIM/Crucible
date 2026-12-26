import { z } from 'zod';
import { RESOURCES, shortTime, type FieldSpec } from '../resources';
import type { MasterFormValues, MasterPayload, MasterRecord, MasterResource } from '../types';

/** Messages are short codes under `admin.errors`. */
export type MasterErrorCode = 'required' | 'tooLong' | 'duplicate' | 'sameTime' | 'invalid';

/** Completeness checks only; the server validates everything again. */
export function makeMasterSchema(fields: FieldSpec[]) {
  const shape: Record<string, z.ZodType<string | boolean, string | boolean>> = {};
  for (const f of fields) {
    if (f.kind === 'checkbox') {
      shape[f.key] = z.boolean();
      continue;
    }
    let s = z.string().trim();
    if (f.required) s = s.min(1, 'required');
    if (f.maxLength) s = s.max(f.maxLength, 'tooLong');
    shape[f.key] = s;
  }
  return z.object(shape).superRefine((v, ctx) => {
    // the rule of `Shift` in the backend; an end before the start is valid (the shift runs past midnight)
    if (v.startsAt && v.startsAt === v.endsAt) ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'sameTime' });
  });
}

export function initialValues(resource: MasterResource, fields: FieldSpec[], record?: MasterRecord): MasterFormValues {
  const parentId = record && RESOURCES[resource].parent?.api?.read(record)?.id;
  const valueOf = (f: FieldSpec) => {
    if (f.kind === 'parent') return parentId ?? '';
    const value = (record as Partial<MasterFormValues> | undefined)?.[f.key] ?? (f.kind === 'checkbox' ? false : '');
    return f.kind === 'time' ? shortTime(String(value)) : value;
  };
  return Object.fromEntries(fields.map((f) => [f.key, valueOf(f)]));
}

/** The form's values as the API takes them: the parent goes under the API's own field name. */
export function toPayload(resource: MasterResource, values: MasterFormValues, record?: MasterRecord): MasterPayload {
  const { parent } = RESOURCES[resource];
  if (!parent?.api) return values;
  const { [parent.key]: parentId, ...rest } = values;
  if (record && !parent.api.changeable) return rest;
  return { ...rest, [parent.api.write]: parentId || null };
}

/** Server error codes (Django and DRF validators) as messages the form can show. */
export function errorCode(serverCode: string | undefined): MasterErrorCode {
  if (serverCode === 'required' || serverCode === 'blank' || serverCode === 'null') return 'required';
  if (serverCode === 'max_length') return 'tooLong';
  if (serverCode === 'unique' || serverCode === 'unique_together') return 'duplicate';
  return 'invalid';
}
