import { apiClient } from '@/lib/api';
import type { DefectListResponse } from '@/features/defects/types';
import type { DispositionPayload, NcrDetail, NcrListParams, NcrPage, OpenNcrPayload } from '../types';

/** Largest page of the API. */
const MAX_PAGE = 100;
const one = (ref: string) => `/ncr/${encodeURIComponent(ref)}`;
const change = (n: Pick<NcrDetail, 'reference' | 'version'>, action: string, body?: object) =>
  apiClient.post<NcrDetail>(`${one(n.reference)}/${action}`, { ...body, expectedVersion: n.version }, { ifMatchVersion: n.version });

/** F6 contract, docs/Crucible_Agent_Context.md §4. Closing an NCR never releases its lot. */
export const ncrService = {
  list: (p: NcrListParams, signal?: AbortSignal) =>
    apiClient.get<NcrPage>('/ncr', { q: p.q.trim(), status: p.status, disposition: p.disposition, page: p.page }, signal),
  ofLot: (lotCode: string) => apiClient.get<NcrPage>('/ncr', { lotCode, pageSize: MAX_PAGE }),
  get: (ref: string) => apiClient.get<NcrDetail>(one(ref)),
  open: (payload: OpenNcrPayload, idempotencyKey: string) => apiClient.post<NcrDetail>('/ncr', payload, { idempotencyKey }),
  contain: (n: NcrDetail, description: string) => change(n, 'containment', { description }),
  decide: (n: NcrDetail, p: DispositionPayload) => change(n, 'disposition', p),
  close: (n: NcrDetail) => change(n, 'close'),
  /** The defects that an NCR on this lot can cover. */
  defectsOfLot: (lot: string) => apiClient.get<DefectListResponse>('/defects', { lot, pageSize: MAX_PAGE }),
};

export const ncrKeys = {
  all: ['ncr'] as const,
  list: (p: NcrListParams) => ['ncr', 'list', p] as const,
  ofLot: (lot: string) => ['ncr', 'lot', lot] as const,
  lotDefects: (lot: string) => ['ncr', 'lot-defects', lot] as const,
  detail: (ref: string) => ['ncr', 'detail', ref] as const,
};
