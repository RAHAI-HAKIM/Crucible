import { z } from 'zod';

/** The server refuses a longer period (`period_bounds` in backend/apps/reports/exports.py), counted from first to last day. */
export const MAX_PERIOD_DAYS = 366;
const days = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'required');

export const periodSchema = z
  .object({ from: date, to: date, format: z.enum(['xlsx', 'csv']), language: z.enum(['fr', 'ar', 'en']) })
  .superRefine((v, ctx) => {
    const n = days(v.from, v.to);
    if (n < 0) ctx.addIssue({ code: 'custom', path: ['to'], message: 'order' });
    else if (n > MAX_PERIOD_DAYS) ctx.addIssue({ code: 'custom', path: ['to'], message: 'tooLong' });
  });
export type PeriodForm = z.infer<typeof periodSchema>;

export const lotReportSchema = z.object({
  lot: z.string().trim().min(1, 'required').transform((v) => v.toUpperCase()),
  language: z.enum(['fr', 'ar', 'en']),
});
export type LotReportForm = z.infer<typeof lotReportSchema>;

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Whole periods of the calendar, in the user's own time zone, ending today at the latest. */
export const PRESETS = ['month', 'lastMonth', 'year'] as const;
export function presetPeriod(preset: (typeof PRESETS)[number], today = new Date()): { from: string; to: string } {
  const y = today.getFullYear();
  const m = today.getMonth();
  if (preset === 'lastMonth') return { from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0)) };
  return { from: iso(preset === 'month' ? new Date(y, m, 1) : new Date(y, 0, 1)), to: iso(today) };
}
