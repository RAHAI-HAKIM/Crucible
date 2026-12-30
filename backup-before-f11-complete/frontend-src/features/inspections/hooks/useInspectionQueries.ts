import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, isApiError, OFFLINE_QUEUE_ENABLED } from '@/lib/api';
import { networkStore, syncQueue, useSyncQueue } from '@/lib/offline';
import { newIdempotencyKey } from '@/lib/utils/id';
import type { InspectionStage } from '@/types/domain';
import type { QueuedResult } from '../services/offlineResults';
import { inspectionService } from '../services/inspectionService';
import { inspectionKeys } from '../services/queryKeys';
import type { ResultsMatrix, SaveResultPayload, SignPayload, TaskListParams } from '../types';

export const useTasks = (p: TaskListParams) =>
  useQuery({ queryKey: inspectionKeys.tasks(p), queryFn: () => inspectionService.listTasks(p), placeholderData: keepPreviousData });

export const useTask = (id: string | null) =>
  useQuery({ queryKey: ['inspections', 'task', id], queryFn: () => inspectionService.getTask(id as string), enabled: !!id });

export const useStartContext = () => useQuery({ queryKey: inspectionKeys.startContext, queryFn: inspectionService.startContext, staleTime: 10 * 60e3 });
/** Schedule filter options for every inspection viewer (inspection.view), the auditor included (Stage 6.2). */
export const useScheduleFilters = () => useQuery({ queryKey: inspectionKeys.scheduleFilters, queryFn: inspectionService.scheduleFilters, staleTime: 10 * 60e3 });

export const useLotsForWorkOrder = (wo: string | undefined) =>
  useQuery({ queryKey: inspectionKeys.lots(wo ?? ''), queryFn: () => inspectionService.lotsForWorkOrder(wo as string), enabled: !!wo });

export const useEligibility = (lot: string | undefined, stage: InspectionStage | undefined) =>
  useQuery({ queryKey: inspectionKeys.eligibility(lot ?? '', stage ?? ''), queryFn: () => inspectionService.eligibility(lot as string, stage as InspectionStage), enabled: !!lot && !!stage });

export const useInspection = (id: string) => useQuery({ queryKey: inspectionKeys.detail(id), queryFn: () => inspectionService.get(id) });
export const useResults = (id: string) => useQuery({ queryKey: inspectionKeys.results(id), queryFn: () => inspectionService.results(id) });
export const useRecommendation = (id: string, enabled = true) =>
  useQuery({ queryKey: inspectionKeys.recommendation(id), queryFn: () => inspectionService.recommendation(id), enabled });
export const useAudit = (id: string, enabled = true) => useQuery({ queryKey: inspectionKeys.audit(id), queryFn: () => inspectionService.audit(id), enabled });

/** Queued (device-only) results for one inspection, keyed "unit:characteristicId". */
export function useQueuedResults(inspectionId: string) {
  const { items } = useSyncQueue();
  const map = new Map<string, { payload: SaveResultPayload; status: string; id: string }>();
  items
    .filter((i) => i.kind === 'inspection.result' && i.recordRef === inspectionId && i.status !== 'synced')
    .forEach((i) => {
      const p = (i.payload as QueuedResult).payload;
      map.set(`${p.unit}:${p.characteristicId}`, { payload: p, status: i.status, id: i.id });
    });
  return map;
}

export type SaveOutcome = { kind: 'saved' } | { kind: 'queued' };

/**
 * Saves one result. Online → server evaluates and returns the authoritative result.
 * Offline → queued on this device with an idempotency key; never shown as server-saved.
 */
export function useSaveResult(inspectionId: string, label: (p: SaveResultPayload) => string) {
  const qc = useQueryClient();
  return useMutation({
    // The function itself decides online/offline (it queues offline), as useCreateDefect does. React Query's default
    // networkMode 'online' would pause it while the browser is offline, holding the result only in memory until
    // reconnection, so closing the tab lost it. 'always' runs it at once, so an offline result is queued immediately.
    networkMode: 'always',
    mutationFn: async (payload: SaveResultPayload): Promise<SaveOutcome> => {
      const key = newIdempotencyKey();
      const enqueue = () => {
        syncQueue.enqueue({ id: key, kind: 'inspection.result', label: label(payload), recordRef: inspectionId, payload: { inspectionId, payload } satisfies QueuedResult });
        return { kind: 'queued' } as const;
      };
      if (!networkStore.isOnline()) {
        // offline queue out of release scope (decision 52): fail visibly, never pretend the write is kept
        if (!OFFLINE_QUEUE_ENABLED) throw new ApiError({ kind: 'network', status: 0, message: 'offline' });
        return enqueue();
      }
      try {
        const res = await inspectionService.saveResult(inspectionId, payload, key);
        qc.setQueryData<ResultsMatrix>(inspectionKeys.results(inspectionId), (old) =>
          old
            ? {
                ...old,
                units: old.units.map((u) =>
                  u.unit !== payload.unit
                    ? u
                    : { ...u, state: res.unitState, results: u.results.map((r) => (r.characteristicId === payload.characteristicId ? res.entry : r)) },
                ),
              }
            : old,
        );
        return { kind: 'saved' };
      } catch (e) {
        if (isApiError(e) && e.kind === 'network' && OFFLINE_QUEUE_ENABLED) return enqueue();
        throw e;
      }
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: inspectionKeys.detail(inspectionId) });
      void qc.invalidateQueries({ queryKey: inspectionKeys.recommendation(inspectionId) });
    },
  });
}

export function useSign(inspectionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: SignPayload) => inspectionService.sign(inspectionId, p),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: inspectionKeys.all });
      void qc.invalidateQueries({ queryKey: ['lots'] });
      void qc.invalidateQueries({ queryKey: ['metrics'] });
    },
  });
}

export function useMockFill(inspectionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (failUnit?: number) => inspectionService.mockFillRemaining(inspectionId, failUnit),
    onSuccess: () => void qc.invalidateQueries({ queryKey: inspectionKeys.all }),
  });
}
