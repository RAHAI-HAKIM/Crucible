import type { NamedRef, Paginated, PersonRef, Versioned } from '@/types/api';
import type { DetectionSource, Severity } from '@/types/domain';
import type { AuditEvent, Characteristic } from '@/features/inspections/types';

/** Blueprint §9.4 lifecycle. Transitions beyond NEW / CLASSIFIED / REJECTED are an open decision. */
export type DefectStatus = 'NEW' | 'CLASSIFIED' | 'IN_PROGRESS' | 'PENDING_VERIFICATION' | 'VERIFIED' | 'CLOSED' | 'REJECTED' | 'REOPENED';
export type TriageState = 'AWAITING' | 'DONE' | 'REJECTED';
export type Recurrence = 'NOT_ASSESSED' | 'NONE' | 'POSSIBLE' | 'CONFIRMED';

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
  history: AuditEvent[];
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

export interface DefectCatalogue {
  codes: DefectCode[];
  categories: NamedRef[];
  lines: NamedRef[];
  shifts: NamedRef[];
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
