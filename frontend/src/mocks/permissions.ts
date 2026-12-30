/* MOCK BACKEND — permission checks as the mock server applies them. Same rows as the backend matrix
   (apps/accounts/permissions.py); tests/contract/test_auth_contract.py fails on any drift (Stage 6.1.1).
   The mock server has no NCR or master-data endpoint: those pages say so in mock mode. */
import type { UserRole } from '@/types/domain';

const M: Record<string, UserRole[]> = {
  'inspection.view': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'AUDITOR'],
  'inspection.execute': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR'],
  'inspection.sign': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR'],
  'lot.view': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'AUDITOR'],
  'lot.release': ['QUALITY_MANAGER'],
  'defect.view': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'AUDITOR'],
  'defect.report': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR'],
  'defect.triage': ['QUALITY_MANAGER'],
  'defect.export': ['ADMINISTRATOR', 'QUALITY_MANAGER', 'PRODUCTION_SUPERVISOR', 'AUDITOR'],
  'ncr.view': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'AUDITOR'],
  'ncr.open': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR'],
  'ncr.contain': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR'],
  'ncr.disposition': ['QUALITY_MANAGER'],
  'masterdata.manage': ['ADMINISTRATOR', 'QUALITY_MANAGER'],
  'inspection.override': ['QUALITY_MANAGER'],
  'dashboard.view': ['QUALITY_MANAGER', 'QUALITY_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'ADMINISTRATOR', 'ACTION_OWNER', 'AUDITOR'],
};
export const roleCan = (role: UserRole, action: string) => !!M[action]?.includes(role);
