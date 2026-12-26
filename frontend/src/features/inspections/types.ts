import type { NamedRef, Paginated, PersonRef, Versioned } from '@/types/api';
import type { InspectionOutcome, InspectionStage, LotStatus } from '@/types/domain';

export type CharacteristicType = 'VARIABLE' | 'ATTRIBUTE';

export interface Characteristic {
  id: string;
  code: string;
  name: string;
  type: CharacteristicType;
  unit?: string;
  lsl?: number;
  usl?: number;
  nominal?: number;
  /** display resolution declared by the plan */
  decimals?: number;
  /** attribute pass/fail criterion text from the plan */
  criterion?: string;
  photoOnFail: boolean;
}

export type ResultValue = 'PASS' | 'FAIL' | 'NOT_MEASURED';

export interface ResultCorrection {
  at: string;
  by: string;
  previous: string;
  next: string;
  reason: string;
}

export interface ResultEntry {
  characteristicId: string;
  value: number | null;
  attribute: 'PASS' | 'FAIL' | null;
  /** authoritative result as evaluated by the server */
  result: ResultValue | null;
  recordedAt?: string;
  recordedBy?: string;
  defectRef?: string | null;
  notMeasuredReason?: string | null;
  corrections: ResultCorrection[];
  version: number;
}

export type UnitState = 'PASS' | 'FAIL' | 'PARTIAL' | 'EMPTY' | 'NOT_MEASURED';

export interface SampleUnit {
  unit: number;
  serial: string | null;
  /** server-derived unit state */
  state: UnitState;
  results: ResultEntry[];
}

/** Returned by the backend sampling service (ISO 2859-1). Never computed in the client. */
export interface Sampling {
  standard: string;
  edition: string | null;
  samplingType: string;
  severity: 'NORMAL' | 'TIGHTENED' | 'REDUCED';
  inspectionLevel: string;
  aql: string;
  lotSize: number;
  codeLetter: string;
  sampleSize: number;
  acceptanceNumber: number;
  rejectionNumber: number;
  tableReference: string;
  calculatedAt: string;
  serviceVersion: string;
  requestId: string;
  explanation: string[];
  switchingHistory: Array<{ lotCode: string; outcome: InspectionOutcome; severity: string; at: string }>;
}

export type InspectionStatus = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export interface InspectionProgress {
  unitsComplete: number;
  unitsTotal: number;
  passedUnits: number;
  failedUnits: number;
  remainingUnits: number;
  defectsLogged: number;
  notMeasured: number;
}

export interface Signature {
  by: PersonRef;
  at: string;
  decision: 'ACCEPTED' | 'REJECTED';
}

export interface Inspection extends Versioned {
  id: string;
  taskId: string | null;
  status: InspectionStatus;
  stage: InspectionStage;
  site: NamedRef;
  lot: { code: string; quantity: number; workOrder: string; status: LotStatus };
  product: NamedRef;
  line: NamedRef;
  station: string;
  shift: NamedRef;
  plan: { id: string; version: number; approvedBy: string; approvedAt: string };
  inspector: PersonRef;
  sampling: Sampling;
  characteristics: Characteristic[];
  progress: InspectionProgress;
  outcome: InspectionOutcome;
  signature: Signature | null;
  startedAt: string;
  /** where the inspector left off (server-saved progress) */
  resumeAt: { unit: number; characteristicId: string };
  /** canOverride: may choose the decision opposite to the recommendation (quality manager only; absent = false) */
  allowedActions: { canExecute: boolean; canSign: boolean; canOverride?: boolean };
}

export interface ResultsMatrix {
  inspectionId: string;
  characteristics: Characteristic[];
  units: SampleUnit[];
}

export type RecommendationStatus = 'NOT_AVAILABLE' | 'ACCEPT' | 'REJECT';

/** Backend recommendation based on the acceptance number. Not a decision until signed. */
export interface Recommendation {
  status: RecommendationStatus;
  nonconformingUnits: number;
  acceptanceNumber: number;
  rejectionNumber: number;
  incompleteUnits: number;
  failedUnits: Array<{ unit: number; characteristics: Array<{ id: string; code: string; name: string; defectRef: string | null }> }>;
  computedAt: string;
}

export type TaskStatus = 'PENDING' | 'ASSIGNED' | 'IN_PROGRESS' | 'OVERDUE' | 'COMPLETED';
export type TaskPriority = 'HIGH' | 'NORMAL' | 'LOW';

export interface InspectionTask {
  id: string;
  site: NamedRef;
  lotCode: string;
  workOrder: string;
  line: NamedRef;
  product: NamedRef;
  stage: InspectionStage;
  status: TaskStatus;
  priority: TaskPriority;
  assignee: PersonRef | null;
  dueAt: string;
  shift: NamedRef;
  inspectionId: string | null;
  outcome: 'ACCEPTED' | 'REJECTED' | null;
}

export interface TaskListResponse extends Paginated<InspectionTask> {
  counts: Record<TaskStatus | 'ALL', number>;
}

export interface TaskListParams {
  status?: TaskStatus | 'all';
  line?: string;
  priority?: string;
  shift?: string;
  mine?: boolean;
  q?: string;
  ordering?: string;
  page?: number;
}

export interface WorkOrder {
  id: string;
  lineId: string;
  product: NamedRef;
  quantity: number;
  openedAt: string;
}

export interface StartContext {
  lines: NamedRef[];
  shifts: NamedRef[];
  stages: InspectionStage[];
  workOrders: WorkOrder[];
  stations: Record<string, string[]>;
}

/** Read-only schedule filter options (Stage 6.2): same lines and shifts as StartContext, for every viewer. */
export interface ScheduleFilters {
  lines: NamedRef[];
  shifts: NamedRef[];
}

export interface LotOption {
  code: string;
  workOrder: string;
  quantity: number;
  producedAt: string | null;
  status: LotStatus;
}

export interface PlanSummary {
  id: string;
  version: number;
  approvedBy: string;
  approvedAt: string;
  characteristicsCount: number;
  aql: string;
  inspectionLevel: string;
}

export type IneligibleReason = 'LOT_HELD' | 'LOT_CLOSED' | 'LOT_NOT_COMPLETE' | 'IN_PROGRESS' | 'ALREADY_INSPECTED' | 'NO_APPROVED_PLAN';

export interface Eligibility {
  eligible: boolean;
  reason: IneligibleReason | null;
  relatedInspectionId: string | null;
  plan: PlanSummary | null;
}

export interface CreateInspectionPayload {
  taskId: string | null;
  lotCode: string;
  stage: InspectionStage;
  planId: string;
  planVersion: number;
  shiftId: string;
  station: string;
}

export interface AuditEvent {
  id: string;
  at: string;
  actor: string;
  /** event code; translated in the UI */
  action: string;
  detail?: string;
  before?: string;
  after?: string;
  reason?: string;
}

export interface SaveResultPayload {
  unit: number;
  characteristicId: string;
  value?: number | null;
  attribute?: 'PASS' | 'FAIL' | null;
  notMeasuredReason?: string;
  /** required when changing an already recorded result */
  correctionReason?: string;
  expectedVersion: number;
}

export interface SignPayload {
  decision: 'ACCEPTED' | 'REJECTED';
  pin: string;
  expectedVersion: number;
  /** required by the server when the decision differs from the recommendation (spec F4) */
  overrideReason?: string;
}

export interface SignResult {
  outcome: 'ACCEPTED' | 'REJECTED';
  signedAt: string;
  lotStatus: LotStatus;
  lotHeld: boolean;
}

export interface PinError {
  attemptsRemaining: number | null;
  locked: boolean;
}
