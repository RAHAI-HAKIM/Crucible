import type { NamedRef, Paginated, PersonRef, Versioned } from '@/types/api';
import type { DetectionSource, Severity } from '@/types/domain';
import type { AuditEvent, Characteristic } from '@/features/inspections/types';

/** Blueprint §9.4 lifecycle. Transitions beyond NEW / CLASSIFIED / REJECTED are an open decision. */
export type DefectStatus = 'NEW' | 'CLASSIFIED' | 'IN_PROGRESS' | 'PENDING_VERIFICATION' | 'VERIFIED' | 'CLOSED' | 'REJECTED' | 'REOPENED';
export type TriageState = 'AWAITING' | 'DONE' | 'REJECTED';
export type Recurrence = 'NOT_ASSESSED' | 'NONE' | 'POSSIBLE' | 'CONFIRMED';

/**
 * One structured change in a defect history entry (C1). Codes as the audit log stores them; the screen translates
 * severity and recurrence, and shows the master-data name (label) for category and process area.
 */
export interface DefectHistoryChange {
  field: 'severity' | 'category' | 'processArea' | 'recurrence';
  before: string | null;
  after: string | null;
  beforeLabel: string | null;
  afterLabel: string | null;
}

export interface DefectHistoryEvent extends AuditEvent {
  /** present for classification and recurrence events; before/after keep the raw stored text */
  changes?: DefectHistoryChange[];
}

export interface DefectSummary {
  ref: string;
  code: string;
  title: string;
  severity: Severity;
  quantity: number;
  status: DefectStatus;
  triage: TriageState;
  category: NamedRef | null;
  source: DetectionSource;
  site: NamedRef;
  line: NamedRef;
  station: string;
  shift: NamedRef;
  product: NamedRef;
  lot: { code: string; held: boolean } | null;
  inspectionRef: string | null;
  detectedAt: string;
  reportedBy: PersonRef;
  recurrence: Recurrence;
  ncrRef: string | null;
  photoCount: number;
}

export interface DefectListSummary {
  awaitingTriage: number;
  criticalOpen: number;
  onHeldLots: number;
  possibleRecurrence: number;
}

export interface DefectListResponse extends Paginated<DefectSummary> {
  summary: DefectListSummary;
}

export type DefectPreset = 'all' | 'mine' | 'critical' | 'held' | 'inspection' | 'routine' | 'recurrence';

export interface DefectListParams {
  preset?: DefectPreset;
  q?: string;
  severity?: string;
  status?: string;
  source?: string;
  category?: string;
  line?: string;
  shift?: string;
  period?: string;
  lot?: string;
  ordering?: string;
  page?: number;
}

export interface Attachment {
  id: string;
  name: string;
  size: number;
  url: string;
  uploadedAt: string;
  uploadedBy: string;
}

export interface DefectDetail extends DefectSummary, Versioned {
  description: string;
  location: { zoneId: string; label: string } | null;
  reported: { severity: Severity; categorySuggested: NamedRef | null; line: NamedRef; station: string; quantity: number };
  classification: {
    category: NamedRef;
    severity: Severity;
    processArea: NamedRef;
    note: string;
    by: string;
    at: string;
  } | null;
  rejection: { reason: string; by: string; at: string } | null;
  inspectionContext: {
    inspectionId: string;
    unit: number;
    characteristic: Characteristic;
    value: number | null;
    attribute: 'PASS' | 'FAIL' | null;
  } | null;
  evidence: Attachment[];
  ncr: { ref: string; status: string; affectedQuantity: number; disposition: string | null; containment: string[] } | null;
  related: {
    inspections: Array<{ id: string; outcome: string; at: string }>;
    defects: DefectSummary[];
  };
  history: DefectHistoryEvent[];
  /** record-level permissions computed by the backend */
  allowedActions: { canTriage: boolean; canReject: boolean; canInitiateNcr: boolean; canCorrect: boolean; canAddEvidence: boolean };
}

export interface DefectCode {
  code: string;
  title: string;
  defaultSeverity: Severity;
  categoryId: string;
  characteristicIds: string[];
}

/** A catalogue line, with its site (decision 36). */
export interface CatalogueLine extends NamedRef {
  siteId: string;
}

/** A catalogue shift, with its site and its scheduled hours (decision 36). `startsAt` and `endsAt` are `HH:MM`, for
 *  display only: the client never works out which shift covers a time. */
export interface CatalogueShift extends NamedRef {
  siteId: string;
  startsAt: string;
  endsAt: string;
}

/**
 * Decisions 35 and 36: GET /defects/shift-at for a line (`line=`). `siteId` is the site answered for (the line's site),
 * `candidates` the active shifts of that site covering the time, earliest start first, and `shiftId` set only when
 * there is exactly one candidate. `candidates` is not the list to choose from by hand: that is every catalogue shift
 * of the line's site.
 */
export interface ShiftAtTime {
  siteId: string;
  shiftId: string | null;
  candidates: string[];
}

/** How the reporter's shift was set, as the client states it (decision 36): the time default or a manual choice. */
export type ShiftOrigin = 'DEFAULT' | 'MANUAL';

export interface DefectCatalogue {
  /** the user's assigned sites that are active (decision 36) */
  sites: NamedRef[];
  codes: DefectCode[];
  categories: NamedRef[];
  lines: CatalogueLine[];
  shifts: CatalogueShift[];
  stations: Record<string, string[]>;
  partZones: NamedRef[];
  /** policy flags returned by the backend; never assumed by the client */
  policy: { futureDetectionAllowed: boolean; maxPhotos: number; maxPhotoMb: number; criticalAutoHold: boolean };
}

export interface CreateDefectPayload {
  source: DetectionSource;
  inspectionId: string | null;
  unit: number | null;
  characteristicId: string | null;
  lotCode: string | null;
  lineId: string;
  station: string;
  shiftId: string;
  detectedAt: string;
  code: string;
  title: string;
  description: string;
  suggestedCategoryId: string | null;
  severity: Severity;
  quantity: number;
  locationZoneId: string | null;
  attachmentIds: string[];
  /** routine reports only; never sent on an inspection-linked report (decision 36) */
  shiftOrigin?: ShiftOrigin;
}

export interface CreateDefectResult {
  reference: string;
  status: DefectStatus;
  createdAt: string;
  lotHeld: boolean;
}

export interface TriagePayload {
  categoryId: string;
  severity: Severity;
  processAreaId: string;
  recurrence: Recurrence;
  note: string;
  expectedVersion: number;
}

export interface InitiateNcrPayload {
  affectedQuantity: number;
  containment: string;
  expectedVersion: number;
}

export interface DefectInspectionContext {
  inspectionId: string;
  unit: number;
  characteristic: Characteristic;
  value: number | null;
  attribute: 'PASS' | 'FAIL' | null;
  lotCode: string;
  site: NamedRef;
  line: NamedRef;
  station: string;
  shift: NamedRef;
  product: NamedRef;
  detectedAt: string;
  proposedCode: string | null;
}

export const DEFECT_STATUSES = ['NEW', 'CLASSIFIED', 'IN_PROGRESS', 'PENDING_VERIFICATION', 'VERIFIED', 'CLOSED', 'REJECTED', 'REOPENED'] as const;

/** Server expects absent params, not "all". */
export const toDefectQuery = (p: DefectListParams): DefectListParams =>
  Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v === 'all' || v === '' ? undefined : v])) as DefectListParams;
