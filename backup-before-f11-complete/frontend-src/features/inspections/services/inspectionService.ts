import { apiClient } from '@/lib/api';
import type { InspectionStage } from '@/types/domain';
import type {
  AuditEvent, CreateInspectionPayload, InspectionTask, Eligibility, Inspection, LotOption, Recommendation, ResultEntry, ResultsMatrix, SaveResultPayload,
  ScheduleFilters, SignPayload, SignResult, StartContext, TaskListParams, TaskListResponse, UnitState,
} from '../types';

/**
 * F4 endpoints. Paths are the proposed DRF contract (see README · Backend contract);
 * confirm names and payloads with the backend team.
 */
export const inspectionService = {
  listTasks: (p: TaskListParams) =>
    apiClient.get<TaskListResponse>('/inspection-tasks', {
      status: p.status, line: p.line, priority: p.priority, shift: p.shift, mine: p.mine || undefined, q: p.q, ordering: p.ordering, page: p.page,
    }),
  getTask: (id: string) => apiClient.get<InspectionTask>(`/inspection-tasks/${id}`),
  startContext: () => apiClient.get<StartContext>('/inspections/start-context'),
  scheduleFilters: () => apiClient.get<ScheduleFilters>('/inspections/schedule-filters'),
  lotsForWorkOrder: (workOrder: string) => apiClient.get<LotOption[]>('/lots', { workOrder }),
  eligibility: (lotCode: string, stage: InspectionStage) => apiClient.get<Eligibility>(`/lots/${encodeURIComponent(lotCode)}/eligibility`, { stage }),
  create: (payload: CreateInspectionPayload, idempotencyKey: string) => apiClient.post<{ id: string }>('/inspections', payload, { idempotencyKey }),
  get: (id: string) => apiClient.get<Inspection>(`/inspections/${id}`),
  results: (id: string) => apiClient.get<ResultsMatrix>(`/inspections/${id}/results`),
  saveResult: (id: string, payload: SaveResultPayload, idempotencyKey?: string, queueOwnerToken?: string) =>
    apiClient.put<{ entry: ResultEntry; unitState: UnitState; version: number }>(`/inspections/${id}/results`, payload, { idempotencyKey, queueOwnerToken }),
  assignSerial: (id: string, unit: number, serial: string) => apiClient.post<{ unit: number; serial: string }>(`/inspections/${id}/units/${unit}/serial`, { serial }),
  recommendation: (id: string) => apiClient.get<Recommendation>(`/inspections/${id}/recommendation`),
  sign: (id: string, payload: SignPayload) => apiClient.post<SignResult>(`/inspections/${id}/sign`, payload),
  audit: (id: string) => apiClient.get<AuditEvent[]>(`/inspections/${id}/audit`),
  /** MOCK-ONLY: asks the mock backend to complete the remaining units (demo shortcut). */
  mockFillRemaining: (id: string, failUnit?: number) => apiClient.post<{ ok: true }>(`/__mock/inspections/${id}/fill`, { failUnit }),
};
