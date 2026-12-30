import type { DefectListParams } from './types';

// `types.ts` is compared byte for byte with a copy in backend/tests/contract, so values live here.
export const DEFECT_STATUSES = ['NEW', 'CLASSIFIED', 'IN_PROGRESS', 'PENDING_VERIFICATION', 'VERIFIED', 'CLOSED', 'REJECTED', 'REOPENED'] as const;

/** Server expects absent params, not "all". */
export const toDefectQuery = (p: DefectListParams): DefectListParams =>
  Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v === 'all' || v === '' ? undefined : v])) as DefectListParams;
