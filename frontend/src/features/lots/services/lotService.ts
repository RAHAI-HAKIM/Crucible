import { apiClient } from '@/lib/api';
import type { LotOption } from '@/features/inspections/types';
import type { HeldLotSummary, LotDetail } from '../types';

export const lotService = {
  get: (code: string) => apiClient.get<LotDetail>(`/lots/${encodeURIComponent(code)}`),
  /** The lots of one work order, by its exact code. The API has no other lot search (docs/design/F6_F12_integration_notes.md). */
  ofWorkOrder: async (code: string) => {
    const upper = code.toUpperCase();
    const rows = await apiClient.get<LotOption[]>('/lots', { workOrder: code });
    return rows.length > 0 || upper === code ? rows : apiClient.get<LotOption[]>('/lots', { workOrder: upper });
  },
  held: () => apiClient.get<HeldLotSummary[]>('/lots/held'),
  release: (code: string, reason: string, expectedVersion: number) =>
    apiClient.post<{ status: string; version: number }>(`/lots/${encodeURIComponent(code)}/release`, { reason, expectedVersion }, { ifMatchVersion: expectedVersion }),
};

export const lotKeys = {
  detail: (code: string) => ['lots', code] as const,
  held: ['lots', 'held'] as const,
  ofWorkOrder: (code: string) => ['lots', 'work-order', code] as const,
  all: ['lots'] as const,
};
