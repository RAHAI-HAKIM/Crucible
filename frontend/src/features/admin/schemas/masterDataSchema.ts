import { z } from 'zod';
import { RESOURCES, shortTime, type FieldSpec } from '../resources';
import type { MasterFormValues, MasterPayload, MasterRecord, MasterResource } from '../types';

/** Messages are short codes under `admin.errors`. */
export type MasterErrorCode = 'required' | 'tooLong' | 'duplicate' | 'sameTime' | 'inactive' | 'range' | 'invalid';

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
    if (f.kind === 'number') s = s.refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) <= (f.max ?? Infinity)), 'range');
    if (f.maxLength) s = s.max(f.maxLength, 'tooLong');
    shape[f.key] = s;
  }
  return z.object(shape).superRefine((v, ctx) => {
    // the rule of `Shift` in the backend; an end before the start is valid (the shift runs past midnight)
    if (v.startsAt && v.startsAt === v.endsAt) ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'sameTime' });
  });
}

export function initialValues(resource: MasterResource, fields: FieldSpec[], record?: MasterRecord): MasterFormValues {
  const { parent } = RESOURCES[resource];
  const parentId = parent && record?.[parent.field];
  const valueOf = (f: FieldSpec) => {
    if (f.kind === 'parent') return parentId ?? '';
    const value = (record as Partial<MasterFormValues> | undefined)?.[f.key] ?? (f.kind === 'checkbox' ? false : f.kind === 'number' ? '0' : '');
    if (f.kind === 'number') return String(value);
    return f.kind === 'time' ? shortTime(String(value)) : value;
  };
  return Object.fromEntries(fields.map((f) => [f.key, valueOf(f)]));
}

/** The form's values as the API takes them: the parent goes under the API's own field name, and what is fixed is not sent. */
export function toPayload(resource: MasterResource, values: MasterFormValues, record?: MasterRecord): MasterPayload {
  const { parent } = RESOURCES[resource];
  const own: MasterPayload = { ...values };
  for (const f of RESOURCES[resource].extra) if (f.kind === 'number') own[f.key] = Number(values[f.key]);
  if (record) delete own.code;
  if (!parent) return own;
  const { [parent.key]: parentId, ...rest } = own;
  if (record && !parent.changeable) return rest;
  return { ...rest, [parent.field]: parentId || null };
}

/** Server error codes (Django and DRF validators) as messages the form can show. */
export function errorCode(serverCode: string | undefined): MasterErrorCode {
  if (serverCode === 'required' || serverCode === 'blank' || serverCode === 'null') return 'required';
  if (serverCode === 'max_length') return 'tooLong';
  if (serverCode === 'unique' || serverCode === 'unique_together') return 'duplicate';
  if (serverCode === 'max_value' || serverCode === 'min_value') return 'range';
  return serverCode === 'inactive' ? 'inactive' : 'invalid';
}
