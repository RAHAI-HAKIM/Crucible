import type { UserRole } from '@/types/domain';

/**
 * UI visibility only — the backend is authoritative and returns record-level
 * `allowedActions` where it matters. In live mode `can()` uses `/auth/me` `allowedActions`
 * (decision 24); this table is only the fallback for mock mode, which sends none. It must equal the backend
 * matrix (apps/accounts/permissions.py); tests/contract/test_auth_contract.py fails on any drift (Stage 6.1.1).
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
  | 'defect.triage'
  | 'defect.export';

const MATRIX: Record<Action, UserRole[]> = {
  'dashboard.view': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'ADMINISTRATOR', 'ACTION_OWNER', 'AUDITOR'],
  'inspection.view': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'AUDITOR'],
  'inspection.execute': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR'],
  'inspection.sign': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR'],
  'lot.view': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'AUDITOR'],
  'lot.release': ['QUALITY_MANAGER'],
  'defect.view': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'AUDITOR'],
  'defect.report': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR'],
  'defect.triage': ['QUALITY_MANAGER'],
  'defect.export': ['ADMINISTRATOR', 'QUALITY_MANAGER', 'PRODUCTION_SUPERVISOR', 'AUDITOR'],
};

export const roleCan = (role: UserRole | undefined, action: Action): boolean => !!role && MATRIX[action].includes(role);
