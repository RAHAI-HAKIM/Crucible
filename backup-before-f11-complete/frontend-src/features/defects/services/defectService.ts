import { apiClient } from '@/lib/api';
import type {
  CreateDefectPayload, CreateDefectResult, DefectCatalogue, DefectDetail, DefectInspectionContext, DefectListParams, DefectListResponse, InitiateNcrPayload, ShiftAtTime, TriagePayload,
} from '../types';

export const defectService = {
  list: (p: DefectListParams) =>
    apiClient.get<DefectListResponse>('/defects', {
      preset: p.preset, q: p.q, severity: p.severity, status: p.status, source: p.source, category: p.category, line: p.line, shift: p.shift,
      period: p.period, lot: p.lot, ordering: p.ordering, page: p.page,
    }),
  exportCsv: (p: DefectListParams) => apiClient.get<{ filename: string; content: string }>('/defects/export', { ...p }),
  catalogue: () => apiClient.get<DefectCatalogue>('/defects/catalogue'),
  shiftAt: (line: string, at: string) => apiClient.get<ShiftAtTime>('/defects/shift-at', { line, at }),
  inspectionContext: (inspection: string, unit: number, characteristic: string) =>
    apiClient.get<DefectInspectionContext>('/defects/inspection-context', { inspection, unit, characteristic }),
  uploadPhoto: (file: File, onProgress: (f: number) => void, signal?: AbortSignal) =>
    apiClient.upload<{ id: string }>('/attachments', file, { onUploadProgress: onProgress, signal }),
  create: (payload: CreateDefectPayload, idempotencyKey: string, queueOwnerToken?: string) =>
    apiClient.post<CreateDefectResult>('/defects', payload, { idempotencyKey, queueOwnerToken }),
  get: (ref: string) => apiClient.get<DefectDetail>(`/defects/${encodeURIComponent(ref)}`),
  triage: (ref: string, p: TriagePayload) => apiClient.post<DefectDetail>(`/defects/${encodeURIComponent(ref)}/triage`, p, { ifMatchVersion: p.expectedVersion }),
  reject: (ref: string, reason: string, expectedVersion: number) =>
    apiClient.post<DefectDetail>(`/defects/${encodeURIComponent(ref)}/reject`, { reason, expectedVersion }, { ifMatchVersion: expectedVersion }),
  initiateNcr: (ref: string, p: InitiateNcrPayload) => apiClient.post<DefectDetail>(`/defects/${encodeURIComponent(ref)}/ncr`, p, { ifMatchVersion: p.expectedVersion }),
  addEvidence: (ref: string, attachmentIds: string[]) => apiClient.post<DefectDetail>(`/defects/${encodeURIComponent(ref)}/attachments`, { attachmentIds }),
};

export const defectKeys = {
  all: ['defects'] as const,
  list: (p: DefectListParams) => ['defects', 'list', p] as const,
  catalogue: ['defects', 'catalogue'] as const,
  context: (i: string, u: number, c: string) => ['defects', 'context', i, u, c] as const,
  detail: (ref: string) => ['defects', ref] as const,
};
