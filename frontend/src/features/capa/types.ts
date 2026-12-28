import type { Attachment, DefectHistoryChange } from '@/features/defects/types';
import type { AuditEvent } from '@/features/inspections/types';
import type { NamedRef, Paginated, PersonRef, Versioned } from '@/types/api';

/*
 * PROPOSED response shapes, awaiting the F7 backend: it has no CAPA model, endpoint or permission yet. The fields come
 * from the tables planned in docs/architecture/data-model.md and, for the NCR part, from the confirmed F6 contract in
 * docs/Crucible_Agent_Context.md. What is only proposed is listed in docs/design/F7_CAPA_screens.md.
 */

/** PROPOSED codes. The screens only use them for the label and the filter: no rule depends on one. */
export const CAPA_STATUSES = ['IN_ANALYSIS', 'ACTIONS_IN_PROGRESS', 'IN_VERIFICATION', 'CLOSED'] as const;

/** The 6M of the specification. PROPOSED codes. */
export const CAUSE_CATEGORIES = ['machine', 'method', 'material', 'manpower', 'measurement', 'environment'] as const;
export type CauseCategory = (typeof CAUSE_CATEGORIES)[number];

export const ACTION_TYPES = ['corrective', 'preventive'] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

/** What can still prevent the closure, as the server reports it. PROPOSED codes. */
export const CLOSURE_BLOCKERS = ['rootCause', 'actions', 'period', 'effective'] as const;

export interface CapaSummary {
  ref: string;
  status: string;
  problem: string;
  ncrRefs: string[];
  actionsTotal: number;
  actionsCompleted: number;
  /** earliest due date of the actions still to do (YYYY-MM-DD) */
  nextDueDate: string | null;
  /** the server compares the dates */
  overdue: boolean;
  openedBy: PersonRef;
  openedAt: string;
}

export interface CapaListResponse extends Paginated<CapaSummary> {
  allowedActions: { canOpen: boolean };
}

export interface CapaListParams {
  q: string;
  status: string;
  /** user id, or 'all' */
  owner: string;
  overdue: boolean;
  ncr: string;
  page: number;
}

/** Recorded on the NCR (F6 `ContainmentAction`), never on the CAPA. */
export interface ContainmentAction {
  id: string;
  description: string;
  doneBy: PersonRef;
  doneAt: string;
}

/** What the CAPA screens read from an NCR. Everything here belongs to the NCR. */
export interface LinkedNcr {
  ref: string;
  title: string;
  description: string;
  status: string;
  site: NamedRef;
  lotCode: string;
  defects: { ref: string; code: string; title: string }[];
  containmentActions: ContainmentAction[];
}

export interface CapaAction extends Versioned {
  id: string;
  type: ActionType;
  description: string;
  owner: PersonRef;
  /** YYYY-MM-DD */
  dueDate: string;
  overdue: boolean;
  /** set by the server; `null` while the action is to do */
  completedAt: string | null;
  evidence: Attachment[];
  allowedActions: { canEdit: boolean; canComplete: boolean; canAddEvidence: boolean };
}

/** Limits of an upload, decided by the server. */
export interface EvidencePolicy {
  maxPhotos: number;
  maxPhotoMb: number;
}

export interface MyAction extends CapaAction {
  capaRef: string;
}

export interface MyActionsResponse extends Paginated<MyAction> {
  evidencePolicy: EvidencePolicy | null;
}

export type MyActionState = 'open' | 'completed';

/** One period of the comparison. A figure the server does not have is `null`, never 0. */
export interface ComparisonWindow {
  from: string;
  to: string;
  defects: number | null;
  inspected: number | null;
  /** percent */
  rate: number | null;
}

/** Before and after for one defect code on one line. */
export interface ComparisonRow {
  defectCode: { code: string; name: string };
  line: NamedRef;
  before: ComparisonWindow | null;
  after: ComparisonWindow | null;
  /** the server's judgement that the two periods can be compared */
  enoughData: boolean;
}

export interface VerificationRound {
  round: number;
  effective: boolean;
  comment: string;
  judgedBy: PersonRef;
  judgedAt: string;
}

export interface CapaVerification {
  days: number | null;
  startedAt: string | null;
  /** first moment the check can be recorded */
  availableFrom: string | null;
  comparison: ComparisonRow[];
  rounds: VerificationRound[];
}

export interface CapaDetail extends Versioned {
  ref: string;
  status: string;
  site: NamedRef;
  problem: string;
  team: PersonRef[];
  ncrs: LinkedNcr[];
  whys: string[];
  causes: { category: CauseCategory; description: string }[];
  rootCause: string;
  actions: CapaAction[];
  evidencePolicy: EvidencePolicy | null;
  verification: CapaVerification;
  /** codes of CLOSURE_BLOCKERS; empty when the server would accept the closure */
  closureBlockers: string[];
  openedBy: PersonRef;
  openedAt: string;
  closedBy: PersonRef | null;
  closedAt: string | null;
  history: (AuditEvent & { changes?: DefectHistoryChange[] })[];
  allowedActions: { canEdit: boolean; canAddAction: boolean; canVerify: boolean; canClose: boolean };
}

export interface CreateCapaPayload {
  ncrRefs: string[];
  problem: string;
  memberIds: string[];
}
export type ProblemPayload = Pick<CreateCapaPayload, 'problem' | 'memberIds'>;

export interface AnalysisPayload {
  /** in order */
  whys: string[];
  causes: { category: CauseCategory; description: string }[];
  rootCause: string;
}

export interface ActionPayload {
  type: ActionType;
  description: string;
  ownerId: string;
  dueDate: string;
}

export interface VerificationPayload {
  effective: boolean;
  comment: string;
}
