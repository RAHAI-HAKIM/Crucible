import { apiClient } from '@/lib/api';
import type { LotOption } from '@/features/inspections/types';
import type { Paginated } from '@/types/api';
import type { HeldLotSummary, LotDetail } from '../types';

export type LotSearchKey = 'serial' | 'supplierLot';
/** PROPOSED answer of `GET /lots/search`: docs/design/F6_F12_integration_notes.md. Not in types.ts, which the backend compares with its own copy. */
export interface LotSearchRow extends Omit<LotOption, 'workOrder'> {
  product: { code: string; name: string };
  /** `null` for a lot received from a supplier */
  workOrder: string | null;
  supplierLot: string | null;
}

export const lotService = {
  get: (code: string) => apiClient.get<LotDetail>(`/lots/${encodeURIComponent(code)}`),
  /** The lots of one work order, by its exact code. The code is matched exactly. */
  ofWorkOrder: async (code: string) => {
    const upper = code.toUpperCase();
    const rows = await apiClient.get<LotOption[]>('/lots', { workOrder: code });
    return rows.length > 0 || upper === code ? rows : apiClient.get<LotOption[]>('/lots', { workOrder: upper });
  },
  /** PROPOSED, no server has it: used only when BACKEND_READY.lotSearch is true. */
  search: (by: LotSearchKey, q: string, page: number) => apiClient.get<Paginated<LotSearchRow>>('/lots/search', { by, q, page }),
  held: () => apiClient.get<HeldLotSummary[]>('/lots/held'),
  release: (code: string, reason: string, expectedVersion: number) =>
    apiClient.post<{ status: string; version: number }>(`/lots/${encodeURIComponent(code)}/release`, { reason, expectedVersion }, { ifMatchVersion: expectedVersion }),
};

export const lotKeys = {
  detail: (code: string) => ['lots', code] as const,
  held: ['lots', 'held'] as const,
  ofWorkOrder: (code: string) => ['lots', 'work-order', code] as const,
  search: (by: LotSearchKey, q: string, page: number) => ['lots', 'search', by, q, page] as const,
  all: ['lots'] as const,
};
