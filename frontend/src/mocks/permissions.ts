/* MOCK BACKEND — authoritative permission checks as the mock server applies them.
   ASSUMPTION: final role-to-action matrix is an open decision (blueprint §15). */
import type { UserRole } from '@/types/domain';

const M: Record<string, UserRole[]> = {
  'inspection.view': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'AUDITOR'],
  'inspection.execute': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR'],
  'inspection.sign': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR'],
  'lot.view': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'AUDITOR'],
  'lot.release': ['QUALITY_MANAGER'],
  'defect.view': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'ACTION_OWNER', 'AUDITOR'],
  'defect.report': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR'],
  'defect.triage': ['QUALITY_MANAGER'],
  'ncr.initiate': ['QUALITY_MANAGER'],
  'dashboard.view': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'ADMINISTRATOR', 'AUDITOR'],
};
export const roleCan = (role: UserRole, action: string) => !!M[action]?.includes(role);
