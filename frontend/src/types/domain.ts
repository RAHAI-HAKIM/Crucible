/** Domain enums shared across features (blueprint §9.4). Align exact values with the DRF OpenAPI schema. */
export type UserRole =
  | 'ADMINISTRATOR'
  | 'QUALITY_MANAGER'
  | 'QUALITY_INSPECTOR'
  | 'PRODUCTION_SUPERVISOR'
  | 'ACTION_OWNER'
  | 'AUDITOR';

export const USER_ROLES: UserRole[] = [
  'QUALITY_MANAGER',
  'QUALITY_INSPECTOR',
  'PRODUCTION_SUPERVISOR',
  'ADMINISTRATOR',
  'ACTION_OWNER',
  'AUDITOR',
];

export type Severity = 'CRITICAL' | 'MAJOR' | 'MINOR';
export const SEVERITIES: Severity[] = ['CRITICAL', 'MAJOR', 'MINOR'];

export type DetectionSource = 'INSPECTION' | 'ROUTINE_OPERATION';
export type InspectionStage = 'INCOMING' | 'IN_PROCESS' | 'FINAL';
export type LotStatus = 'AWAITING' | 'IN_INSPECTION' | 'ACCEPTED' | 'HELD' | 'CLOSED' | 'IN_PRODUCTION' | 'RELEASED';
export type InspectionOutcome = 'ACCEPTED' | 'REJECTED' | 'PENDING';
