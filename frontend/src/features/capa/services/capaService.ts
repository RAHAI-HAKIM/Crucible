import { apiClient } from '@/lib/api';
import type { Paginated, PersonRef } from '@/types/api';
import type {
  ActionPayload, AnalysisPayload, CapaAction, CapaDetail, CapaListParams, CapaListResponse, CreateCapaPayload, LinkedNcr, MyActionsResponse,
  MyActionState, ProblemPayload, VerificationPayload,
} from '../types';

/*
 * PROPOSED, awaiting the F7 backend. No CAPA endpoint exists: every path, method and body below is a proposal that
 * follows the rest of the API (camelCase, `expectedVersion` with `If-Match`, `Idempotency-Key` on creation, no DELETE).
 * This is the only file that knows them; the response shapes are in ../types.ts and the error codes in ./capaErrors.ts.
 * Evidence files go through the existing POST /attachments, which refuses users without `defect.report` today.
 */
const CAPAS = '/capa';
const ACTIONS = '/capa-actions';
const capa = (ref: string) => `${CAPAS}/${encodeURIComponent(ref)}`;
const action = (id: string) => `${ACTIONS}/${encodeURIComponent(id)}`;

type StampedCapa = Pick<CapaDetail, 'ref' | 'version'>;
type StampedAction = Pick<CapaAction, 'id' | 'version'>;
const stamped = (r: { version: number }, body?: object) => [{ ...body, expectedVersion: r.version }, { ifMatchVersion: r.version }] as const;

const given = (v: string) => (v === 'all' || v.trim() === '' ? undefined : v.trim());

export const capaService = {
  list: (p: CapaListParams, signal?: AbortSignal) =>
    apiClient.get<CapaListResponse>(
      CAPAS,
      { q: given(p.q), status: given(p.status), owner: given(p.owner), overdue: p.overdue ? 'true' : undefined, ncr: given(p.ncr), lot: given(p.lot), page: p.page },
      signal,
    ),
  detail: (ref: string) => apiClient.get<CapaDetail>(capa(ref)),
  /** NCRs that can be handled in a CAPA. The server applies the rule, which is still to be decided. */
  eligibleNcrs: (q: string, signal?: AbortSignal) => apiClient.get<Paginated<LinkedNcr>>(`${CAPAS}/eligible-ncrs`, { q: given(q) }, signal),
  /** People who can be a team member or an action owner, by site. */
  people: (siteId?: string) => apiClient.get<{ results: PersonRef[] }>(`${CAPAS}/people`, { site: siteId }),
  create: (payload: CreateCapaPayload, idempotencyKey: string) => apiClient.post<{ ref: string }>(CAPAS, payload, { idempotencyKey }),
  updateProblem: (c: StampedCapa, payload: ProblemPayload) => apiClient.patch<unknown>(capa(c.ref), ...stamped(c, payload)),
  updateAnalysis: (c: StampedCapa, payload: AnalysisPayload) => apiClient.patch<unknown>(`${capa(c.ref)}/analysis`, ...stamped(c, payload)),

  addAction: (ref: string, payload: ActionPayload, idempotencyKey: string) => apiClient.post<unknown>(`${capa(ref)}/actions`, payload, { idempotencyKey }),
  updateAction: (a: StampedAction, payload: ActionPayload) => apiClient.patch<unknown>(action(a.id), ...stamped(a, payload)),
  addEvidence: (a: StampedAction, attachmentIds: string[]) => apiClient.post<unknown>(`${action(a.id)}/evidence`, ...stamped(a, { attachmentIds })),
  completeAction: (a: StampedAction) => apiClient.post<unknown>(`${action(a.id)}/complete`, ...stamped(a)),
  /** Only the actions of the signed-in user, most urgent first. */
  mine: (state: MyActionState, page: number, signal?: AbortSignal) => apiClient.get<MyActionsResponse>(`${ACTIONS}/mine`, { state, page }, signal),

  verify: (c: StampedCapa, payload: VerificationPayload) => apiClient.post<unknown>(`${capa(c.ref)}/verifications`, ...stamped(c, payload)),
  close: (c: StampedCapa, pin: string) => apiClient.post<unknown>(`${capa(c.ref)}/close`, ...stamped(c, { pin })),
};

export const capaKeys = {
  all: ['capa'] as const,
  list: (p: CapaListParams) => ['capa', 'list', p] as const,
  detail: (ref: string) => ['capa', 'detail', ref] as const,
  eligibleNcrs: (q: string) => ['capa', 'eligible-ncrs', q] as const,
  people: (siteId?: string) => ['capa', 'people', siteId ?? ''] as const,
  mine: (state: MyActionState, page: number) => ['capa', 'mine', state, page] as const,
};
