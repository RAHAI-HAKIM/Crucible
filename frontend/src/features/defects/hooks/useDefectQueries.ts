import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, isApiError, OFFLINE_QUEUE_ENABLED } from '@/lib/api';
import { networkStore, syncQueue } from '@/lib/offline';
import { newIdempotencyKey } from '@/lib/utils/id';
import { lotKeys } from '@/features/lots/services/lotService';
import { defectKeys, defectService } from '../services/defectService';
import type { CreateDefectPayload, CreateDefectResult, DefectDetail, DefectListParams, InitiateNcrPayload, TriagePayload } from '../types';

export const useDefects = (p: DefectListParams) =>
  useQuery({ queryKey: defectKeys.list(p), queryFn: () => defectService.list(p), placeholderData: keepPreviousData });

export const useDefect = (ref: string) => useQuery({ queryKey: defectKeys.detail(ref), queryFn: () => defectService.get(ref) });

export const useDefectCatalogue = (enabled = true) =>
  useQuery({ queryKey: defectKeys.catalogue, queryFn: defectService.catalogue, staleTime: 30 * 60e3, enabled });

export const useDefectInspectionContext = (inspection: string | null, unit: number | null, characteristic: string | null) =>
  useQuery({
    queryKey: defectKeys.context(inspection ?? '', unit ?? 0, characteristic ?? ''),
    queryFn: () => defectService.inspectionContext(inspection as string, unit as number, characteristic as string),
    enabled: !!inspection && !!unit && !!characteristic,
  });

export type CreateOutcome = { kind: 'created'; result: CreateDefectResult; key: string } | { kind: 'queued'; key: string };

/**
 * Online: POST with an idempotency key (a retry after a lost response cannot duplicate the defect).
 * Offline or network failure: queued on this device with the same key; shown as "queued", never as reported.
 */
export function useCreateDefect(label: (p: CreateDefectPayload) => string) {
  const qc = useQueryClient();
  return useMutation({
    // The function itself decides online/offline (it queues offline). React Query's default networkMode 'online'
    // would instead pause it while the browser is offline, holding the report only in memory until reconnection, so
    // closing the tab lost it. 'always' runs it at once, so an offline report is written to the queue immediately.
    networkMode: 'always',
    mutationFn: async ({ payload, key }: { payload: CreateDefectPayload; key: string }): Promise<CreateOutcome> => {
      const enqueue = (): CreateOutcome => {
        syncQueue.enqueue({ id: key, kind: 'defect.create', label: label(payload), recordRef: payload.inspectionId ?? payload.lotCode ?? 'routine', payload });
        return { kind: 'queued', key };
      };
      if (!networkStore.isOnline()) {
        // offline queue out of release scope (decision 52): fail visibly, never pretend the write is kept
        if (!OFFLINE_QUEUE_ENABLED) throw new ApiError({ kind: 'network', status: 0, message: 'offline' });
        return enqueue();
      }
      try {
        const result = await defectService.create(payload, key);
        return { kind: 'created', result, key };
      } catch (e) {
        if (isApiError(e) && e.kind === 'network' && OFFLINE_QUEUE_ENABLED) return enqueue();
        throw e;
      }
    },
    onSuccess: (o, { payload }) => {
      if (o.kind !== 'created') return;
      void qc.invalidateQueries({ queryKey: defectKeys.all });
      if (payload.inspectionId) void qc.invalidateQueries({ queryKey: ['inspections'] });
      if (payload.lotCode) void qc.invalidateQueries({ queryKey: lotKeys.all });
    },
  });
}

export const newDefectKey = newIdempotencyKey;

function useDefectMutation<V>(ref: string, fn: (v: V) => Promise<DefectDetail>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (d) => {
      qc.setQueryData(defectKeys.detail(ref), d);
      void qc.invalidateQueries({ queryKey: ['defects', 'list'] });
    },
    onError: (e) => {
      // Someone else changed the record: refresh so the user sees the current version.
      if (isApiError(e) && e.kind === 'conflict') void qc.invalidateQueries({ queryKey: defectKeys.detail(ref) });
    },
  });
}

export const useTriageDefect = (ref: string) => useDefectMutation(ref, (p: TriagePayload) => defectService.triage(ref, p));
export const useRejectDefect = (ref: string) =>
  useDefectMutation(ref, (v: { reason: string; expectedVersion: number }) => defectService.reject(ref, v.reason, v.expectedVersion));
export const useInitiateNcr = (ref: string) => useDefectMutation(ref, (p: InitiateNcrPayload) => defectService.initiateNcr(ref, p));
export const useAddEvidence = (ref: string) => useDefectMutation(ref, (ids: string[]) => defectService.addEvidence(ref, ids));
