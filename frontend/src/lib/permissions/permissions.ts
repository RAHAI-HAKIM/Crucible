import type { UserRole } from '@/types/domain';

/**
 * UI visibility only — the backend is authoritative and returns record-level
 * `allowedActions` where it matters. ASSUMPTION: the final role-to-action matrix is
 * an open decision (blueprint §15); this mirrors the approved prototype.
 */
export type Action =
  | 'dashboard.view'
  | 'inspection.view'
  | 'inspection.execute'
  | 'inspection.sign'
  | 'lot.view'
  | 'lot.release'
  | 'defect.view'
  | 'defect.report'
  | 'defect.triage';

const MATRIX: Record<Action, UserRole[]> = {
  'dashboard.view': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'ADMINISTRATOR', 'AUDITOR'],
  'inspection.view': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'AUDITOR'],
  'inspection.execute': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR'],
  'inspection.sign': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR'],
  'lot.view': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'AUDITOR'],
  'lot.release': ['QUALITY_MANAGER'],
  'defect.view': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'ACTION_OWNER', 'AUDITOR'],
  'defect.report': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR'],
  'defect.triage': ['QUALITY_MANAGER'],
};

export const roleCan = (role: UserRole | undefined, action: Action): boolean => !!role && MATRIX[action].includes(role);
