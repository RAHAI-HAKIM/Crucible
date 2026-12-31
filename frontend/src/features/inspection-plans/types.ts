import type { NamedRef, Paginated, PersonRef, Versioned } from '@/types/api';
import type { InspectionStage, Severity } from '@/types/domain';

/*
 * PROVISIONAL response shapes. The F3 API does not exist yet: these are the fields of the backend models
 * (backend/apps/plans/models.py) in the API's camelCase, plus the few derived fields the screens need, marked "derived".
 * The open points are listed in README.md, "Waiting for the F3 backend".
 */

export const STAGES: InspectionStage[] = ['INCOMING', 'IN_PROCESS', 'FINAL'];

export const PLAN_STATUSES = ['DRAFT', 'SUBMITTED', 'APPROVED', 'RETIRED'] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

export const SAMPLING_RULES = ['ISO_2859_1', 'FIXED', 'HUNDRED_PERCENT'] as const;
export type SamplingRule = (typeof SAMPLING_RULES)[number];

export const FREQUENCIES = ['EVERY_LOT', 'EVERY_N_UNITS', 'EVERY_N_HOURS', 'ONCE_PER_SHIFT', 'FIRST_PIECE'] as const;
export type PlanFrequency = (typeof FREQUENCIES)[number];

export const CHARACTERISTIC_KINDS = ['VARIABLE', 'ATTRIBUTE'] as const;
export type CharacteristicKind = (typeof CHARACTERISTIC_KINDS)[number];

export interface CodedRef extends NamedRef {
  code: string;
}

export interface UnitRef extends CodedRef {
  symbol: string;
}

export interface SeverityRef {
  id: string;
  code: Severity;
}

interface PlanBase extends Versioned {
  id: string;
  code: string;
  nameFr: string;
  nameAr: string;
  nameEn: string;
  site: NamedRef;
  product: CodedRef;
  stage: InspectionStage;
  active: boolean;
}

export interface PlanSummary extends PlanBase {
  /** derived: number of the approved version, `null` when there is none */
  approvedVersion: number | null;
  /** derived: the newest version, `null` when the plan has no version yet */
  latestVersion: { number: number; status: PlanStatus } | null;
}

/** A plan with every version, its characteristics and its reviews. */
export interface PlanDetail extends PlanBase {
  versions: PlanVersion[];
}

export interface PlanVersion extends Versioned {
  id: string;
  number: number;
  status: PlanStatus;
  author: PersonRef;
  createdAt: string;
  submittedAt: string | null;
  approvedBy: PersonRef | null;
  approvedAt: string | null;
  samplingRule: SamplingRule;
  /** `''` unless the rule is ISO 2859-1 */
  inspectionLevel: string;
  /** decimals travel as strings, so no digit is lost */
  aql: string | null;
  fixedSampleSize: number | null;
  fixedAcceptanceNumber: number | null;
  frequency: PlanFrequency;
  frequencyValue: number | null;
  characteristics: Characteristic[];
  reviews: PlanReview[];
}

export interface Characteristic extends Pick<Versioned, 'version'> {
  id: string;
  code: string;
  position: number;
  kind: CharacteristicKind;
  nameFr: string;
  nameAr: string;
  nameEn: string;
  unit: UnitRef | null;
  lsl: string | null;
  usl: string | null;
  nominal: string | null;
  decimals: number;
  criterion: string;
  severity: SeverityRef;
  photoOnFail: boolean;
  failureInstruction: string;
  defaultDefectCode: CodedRef | null;
}

export interface PlanReview {
  id: string | number;
  reviewer: PersonRef;
  outcome: 'APPROVED' | 'REJECTED';
  /** the comment of a return, or the reason of a self-approval */
  comment: string;
  /** the reviewer is the author; also true when authors return their own version */
  selfReview: boolean;
  reviewedAt: string;
}

/** The active records and the fixed lists a plan can choose from. */
export interface PlanOptions {
  products: CodedRef[];
  units: UnitRef[];
  severities: SeverityRef[];
  defectCodes: CodedRef[];
  inspectionLevels: string[];
  aqlValues: string[];
}

export type PlanListResponse = Paginated<PlanSummary>;

export interface PlanListParams {
  q: string;
  /** product id, or 'all' */
  product: string;
  stage: InspectionStage | 'all';
  /** status of the newest version */
  status: PlanStatus | 'all';
  page: number;
}

export interface CreatePlanPayload {
  siteId: string;
  productId: string;
  stage: InspectionStage;
  code: string;
  nameFr: string;
  nameAr: string;
  nameEn: string;
}

export interface RulesPayload {
  samplingRule: SamplingRule;
  inspectionLevel: string;
  aql: string | null;
  fixedSampleSize: number | null;
  fixedAcceptanceNumber: number | null;
  frequency: PlanFrequency;
  frequencyValue: number | null;
}

/** Fields that do not apply to the characteristic's type are left out, or cleared when the type changes. */
export interface CharacteristicPayload {
  code: string;
  kind: CharacteristicKind;
  nameFr: string;
  nameAr: string;
  nameEn: string;
  severityId: string;
  defaultDefectCodeId: string | null;
  photoOnFail: boolean;
  failureInstruction: string;
  unitId?: string | null;
  lsl?: string | null;
  usl?: string | null;
  nominal?: string | null;
  decimals?: number;
  criterion?: string;
}
