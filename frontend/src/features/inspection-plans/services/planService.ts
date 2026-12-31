import { apiClient } from '@/lib/api';
import type {
  Characteristic, CharacteristicPayload, CreatePlanPayload, PlanDetail, PlanListParams, PlanListResponse, PlanOptions, PlanVersion, RulesPayload,
} from '../types';

/*
 * PROVISIONAL: the F3 API does not exist yet. The backend has the models and some services (backend/apps/plans) but no
 * endpoint, so every path, method and body below is a proposal that follows the rest of the API: camelCase, UUID,
 * `expectedVersion` with `If-Match`, `Idempotency-Key` on creation, no DELETE. This is the only file that knows them.
 * The matching response shapes are in ../types.ts and the error codes in ./planErrors.ts.
 */
const PLANS = '/plans';
const plan = (id: string) => `${PLANS}/${encodeURIComponent(id)}`;
const version = (id: string) => `/plan-versions/${encodeURIComponent(id)}`;
const characteristic = (id: string) => `/plan-characteristics/${encodeURIComponent(id)}`;

type Stamped = Pick<PlanVersion | Characteristic, 'id' | 'version'>;
const stamped = (r: Stamped, body?: object) => [{ ...body, expectedVersion: r.version }, { ifMatchVersion: r.version }] as const;

export const planService = {
  list: (p: PlanListParams, signal?: AbortSignal) => apiClient.get<PlanListResponse>(PLANS, { ...p, q: p.q.trim() }, signal),
  options: () => apiClient.get<PlanOptions>(`${PLANS}/options`),
  detail: (id: string) => apiClient.get<PlanDetail>(plan(id)),
  create: (payload: CreatePlanPayload, idempotencyKey: string) => apiClient.post<{ id: string }>(PLANS, payload, { idempotencyKey }),

  /** Starts the first version of a plan from its rules. */
  createVersion: (planId: string, rules: RulesPayload, idempotencyKey: string) =>
    apiClient.post<unknown>(`${plan(planId)}/versions`, rules, { idempotencyKey }),
  /** Starts a version with the rules and characteristics of another one. */
  copyVersion: (planId: string, copyFromId: string, idempotencyKey: string) =>
    apiClient.post<unknown>(`${plan(planId)}/versions`, { copyFromId }, { idempotencyKey }),
  updateRules: (v: Stamped, rules: RulesPayload) => apiClient.patch<unknown>(version(v.id), ...stamped(v, rules)),
  submit: (v: Stamped) => apiClient.post<unknown>(`${version(v.id)}/submit`, ...stamped(v)),
  /** `reason` is required when the approver is the author. */
  approve: (v: Stamped, reason: string) => apiClient.post<unknown>(`${version(v.id)}/approve`, ...stamped(v, { reason })),
  returnToDraft: (v: Stamped, comment: string) => apiClient.post<unknown>(`${version(v.id)}/return`, ...stamped(v, { comment })),

  /** The server adds it at the end and gives it its position and its stable key. */
  addCharacteristic: (versionId: string, payload: CharacteristicPayload, idempotencyKey: string) =>
    apiClient.post<unknown>(`${version(versionId)}/characteristics`, payload, { idempotencyKey }),
  updateCharacteristic: (c: Stamped, payload: CharacteristicPayload) => apiClient.patch<unknown>(characteristic(c.id), ...stamped(c, payload)),
  removeCharacteristic: (c: Stamped) => apiClient.post<unknown>(`${characteristic(c.id)}/remove`, ...stamped(c)),
  /** `ids`: every characteristic of the version, in the new order. */
  reorder: (v: Stamped, ids: string[]) => apiClient.post<unknown>(`${version(v.id)}/characteristics/reorder`, ...stamped(v, { ids })),
};

export const planKeys = {
  all: ['plans'] as const,
  options: ['plans', 'options'] as const,
  list: (p: PlanListParams) => ['plans', 'list', p] as const,
  detail: (id: string) => ['plans', 'detail', id] as const,
};
