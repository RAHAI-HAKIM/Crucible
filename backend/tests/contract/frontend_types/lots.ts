import type { NamedRef, Versioned } from '@/types/api';
import type { LotStatus, Severity } from '@/types/domain';

export type HoldTrigger = 'INSPECTION_REJECTED' | 'CRITICAL_DEFECT';

export interface HoldRecord {
  trigger: HoldTrigger;
  sourceRef: string;
  reason: string;
  heldAt: string;
  placedBy: string;
  responsible: string;
  affectedQuantity: number;
}

export interface ContainmentStep {
  id: string;
  label: string;
  done: boolean;
  by: string | null;
  at: string | null;
}

export type ChainKind = 'PLAN' | 'INSPECTION' | 'DEFECT' | 'NCR' | 'CAPA' | 'RELEASE';
export interface ChainNode {
  kind: ChainKind;
  ref: string;
  status: string;
  tone: 'ok' | 'bad' | 'warn' | 'info' | 'neutral';
}

export interface LotEvent {
  id: string;
  at: string;
  action: string;
  actor: string;
  ref?: string;
  reason?: string;
}

export interface LotDetail extends Versioned {
  code: string;
  product: NamedRef;
  workOrder: string;
  quantity: number;
  line: NamedRef;
  status: LotStatus;
  hold: HoldRecord | null;
  release: { by: string; at: string; reason: string } | null;
  containment: ContainmentStep[];
  history: LotEvent[];
  chain: ChainNode[];
  relatedDefects: Array<{ ref: string; title: string; severity: Severity; status: string; detectedAt: string }>;
  ncrRef: string | null;
  allowedActions: { canRelease: boolean };
}

export interface HeldLotSummary {
  code: string;
  product: NamedRef;
  line: NamedRef;
  reason: string;
  heldAt: string;
}
