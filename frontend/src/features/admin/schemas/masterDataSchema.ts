import { z } from 'zod';
import type { FieldSpec } from '../resources';
import type { MasterPayload, MasterRecord } from '../types';

/** Messages are short codes under `admin.errors`. */
export type MasterErrorCode = 'required' | 'tooLong' | 'duplicate' | 'invalid';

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
  return z.object(shape);
}

export const initialValues = (fields: FieldSpec[], record?: MasterRecord): MasterPayload =>
  Object.fromEntries(
    fields.map((f) => [f.key, (record as Partial<MasterPayload> | undefined)?.[f.key] ?? (f.kind === 'checkbox' ? false : '')]),
  );

/** Server error codes (Django and DRF validators) as messages the form can show. */
export function errorCode(serverCode: string | undefined): MasterErrorCode {
  if (serverCode === 'required' || serverCode === 'blank' || serverCode === 'null') return 'required';
  if (serverCode === 'max_length') return 'tooLong';
  if (serverCode === 'unique' || serverCode === 'unique_together') return 'duplicate';
  return 'invalid';
}
