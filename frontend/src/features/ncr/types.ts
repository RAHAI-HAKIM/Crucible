import type { Paginated, Versioned } from '@/types/api';
import type { DefectStatus } from '@/features/defects/types';
import type { LotStatus } from '@/types/domain';

/* Shapes of backend/apps/ncr/presenters.py. */
export const NCR_STATUSES = ['OPEN', 'CONTAINED', 'DISPOSITIONED', 'CLOSED'] as const;
export type NcrStatus = (typeof NCR_STATUSES)[number];
export const DISPOSITIONS = ['REWORK', 'SCRAP', 'USE_AS_IS', 'RETURN_TO_SUPPLIER', 'REGRADE'] as const;
export type Disposition = (typeof DISPOSITIONS)[number];

export interface NcrSummary {
  reference: string;
  status: NcrStatus;
  title: string;
  lotCode: string;
  lotHeld: boolean;
  affectedQuantity: number;
  disposition: Disposition | null;
  createdAt: string;
  version: number;
}

/** The server sends people as ids, without a name: `openedBy`, `decidedBy`, `closedBy`, `doneBy`. */
export interface NcrDetail extends Versioned {
  reference: string;
  siteId: string;
  lotCode: string;
  /** internal id of the inspection: it does not open an inspection page, which uses the reference */
  inspectionId: string | null;
  status: NcrStatus;
  title: string;
  description: string;
  affectedQuantity: number;
  openedBy: string;
  disposition: Disposition | null;
  justification: string;
  decidedBy: string | null;
  decidedAt: string | null;
  dispositionDoneAt: string | null;
  closedBy: string | null;
  closedAt: string | null;
  createdAt: string;
  lot: { code: string; status: LotStatus; held: boolean; version: number };
  defects: { reference: string; title: string; status: DefectStatus }[];
  containmentActions: { description: string; doneBy: string; doneAt: string }[];
  allowedActions: { canContain: boolean; canDisposition: boolean; canClose: boolean };
}

export type NcrPage = Paginated<NcrSummary>;

export interface NcrListParams {
  q: string;
  status: NcrStatus | 'all';
  disposition: Disposition | 'all';
  page: number;
}

export interface OpenNcrPayload {
  lotCode: string;
  defectRefs: string[];
  title: string;
  description: string;
  affectedQuantity: number;
}

export interface DispositionPayload {
  disposition: Disposition;
  justification: string;
}
