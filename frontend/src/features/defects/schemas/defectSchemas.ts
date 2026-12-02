import { z } from 'zod';

/** Error messages are short codes; the page maps them to translation keys (defects.errors.<code>). */
export type DefectErrorCode = 'required' | 'future' | 'positive' | 'integer' | 'tooLong';

const SEVERITY = z.enum(['CRITICAL', 'MAJOR', 'MINOR'], { message: 'required' });

/**
 * Client-side completeness checks only. Whether a future detection time is allowed comes from
 * the backend policy flag; the server re-validates everything and returns field errors.
 */
export function makeDefectReportSchema(policy: { futureDetectionAllowed: boolean }) {
  return z
    .object({
      source: z.enum(['INSPECTION', 'ROUTINE_OPERATION']),
      lotCode: z.string().trim().max(40, 'tooLong'),
      lineId: z.string().min(1, 'required'),
      station: z.string().min(1, 'required'),
      shiftId: z.string().min(1, 'required'),
      detectedAt: z.string().min(1, 'required'),
      code: z.string().min(1, 'required'),
      title: z.string().trim().min(1, 'required').max(120, 'tooLong'),
      description: z.string().max(1000, 'tooLong'),
      suggestedCategoryId: z.string(),
      severity: SEVERITY,
      quantity: z.number({ message: 'positive' }).int('integer').min(1, 'positive'),
      locationZoneId: z.string(),
    })
    .superRefine((v, ctx) => {
      if (!policy.futureDetectionAllowed && v.detectedAt && new Date(v.detectedAt).getTime() > Date.now() + 60_000)
        ctx.addIssue({ code: 'custom', path: ['detectedAt'], message: 'future' });
    });
}
export type DefectReportForm = z.infer<ReturnType<typeof makeDefectReportSchema>>;

export const triageSchema = z.object({
  categoryId: z.string().min(1, 'required'),
  severity: SEVERITY,
  processAreaId: z.string().min(1, 'required'),
  recurrence: z.enum(['NOT_ASSESSED', 'NONE', 'POSSIBLE', 'CONFIRMED']),
  note: z.string().max(1000, 'tooLong'),
});
export type TriageForm = z.infer<typeof triageSchema>;

export const ncrSchema = z.object({
  affectedQuantity: z.number().int('integer').min(1, 'positive'),
  containment: z.string().trim().min(1, 'required').max(1000, 'tooLong'),
});
export type NcrForm = z.infer<typeof ncrSchema>;

/** datetime-local value (local wall-clock) for "now". */
export function nowLocalInput(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
