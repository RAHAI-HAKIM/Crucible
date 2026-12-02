import { apiClient } from '@/lib/api';
import type { HeldLotSummary, LotDetail } from '../types';

export const lotService = {
  get: (code: string) => apiClient.get<LotDetail>(`/lots/${encodeURIComponent(code)}`),
  held: () => apiClient.get<HeldLotSummary[]>('/lots/held'),
  release: (code: string, reason: string, expectedVersion: number) =>
    apiClient.post<{ status: string; version: number }>(`/lots/${encodeURIComponent(code)}/release`, { reason, expectedVersion }, { ifMatchVersion: expectedVersion }),
};

export const lotKeys = {
  detail: (code: string) => ['lots', code] as const,
  held: ['lots', 'held'] as const,
  all: ['lots'] as const,
};
