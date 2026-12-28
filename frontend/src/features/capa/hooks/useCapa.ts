import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { capaKeys, capaService } from '../services/capaService';
import type { CapaListParams, MyActionState } from '../types';

export const useCapas = (p: CapaListParams) =>
  useQuery({ queryKey: capaKeys.list(p), queryFn: ({ signal }) => capaService.list(p, signal), placeholderData: keepPreviousData });

export const useCapa = (ref: string) => useQuery({ queryKey: capaKeys.detail(ref), queryFn: () => capaService.detail(ref) });

export const useEligibleNcrs = (q: string, enabled = true) =>
  useQuery({ queryKey: capaKeys.eligibleNcrs(q), queryFn: ({ signal }) => capaService.eligibleNcrs(q, signal), placeholderData: keepPreviousData, enabled });

export const useCapaPeople = (siteId?: string, enabled = true) =>
  useQuery({ queryKey: capaKeys.people(siteId), queryFn: () => capaService.people(siteId), enabled });

export const useMyActions = (state: MyActionState, page: number) =>
  useQuery({ queryKey: capaKeys.mine(state, page), queryFn: ({ signal }) => capaService.mine(state, page, signal), placeholderData: keepPreviousData });

/** A write. It stays pending until the open screens show the new state, so the next write carries the current version. */
export function useCapaMutation<V, R = unknown>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    // 'always': offline, the request fails visibly instead of waiting in memory for the connection
    networkMode: 'always',
    mutationFn: fn,
    onSettled: () => qc.invalidateQueries({ queryKey: capaKeys.all }),
  });
}
