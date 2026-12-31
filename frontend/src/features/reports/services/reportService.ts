import type { Locale } from '@/i18n';
import { apiClient } from '@/lib/api';

/*
 * The report API of the branch `feat/S1-F11-reports-export` (backend/apps/reports), not in `main` on 31 December 2026.
 * A server without it answers 404, and the screens say so. Both need the right `defect.export`; the server writes each
 * file to the audit log.
 */
export type PeriodFormat = 'xlsx' | 'csv';

export interface PeriodReport {
  /** YYYY-MM-DD, both included */
  from: string;
  to: string;
  format: PeriodFormat;
  language: Locale;
}

export const reportService = {
  /** Defects detected and NCRs opened in the period, on the user's sites. */
  period: (r: PeriodReport) => apiClient.download('/reports/period/export', { from: r.from, to: r.to, file_format: r.format, lang: r.language }),
  /** The signed inspections of a lot. 404 when the user can see none. */
  lotInspection: (lot: string, language: Locale) => apiClient.download(`/reports/lots/${encodeURIComponent(lot)}/inspection.pdf`, { lang: language }),
};
