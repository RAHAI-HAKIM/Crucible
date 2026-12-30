import { keepPreviousData, useMutation, useQuery, useQueryClient, type MutateOptions } from '@tanstack/react-query';
import { useRef } from 'react';
import { usePermissions } from '@/features/auth';
import { lotKeys } from '@/features/lots/services/lotService';
import { IS_MOCK } from '@/lib/api/config';
import { ncrKeys, ncrService } from '../services/ncrService';
import type { NcrListParams } from '../types';

/** The user's NCR rights, for links on other pages. None in mock mode, whose server has no NCR endpoint. */
export function useNcrRights() {
  const can = usePermissions();
  return { view: !IS_MOCK && can('ncr.view'), open: !IS_MOCK && can('ncr.open') };
}

export const useNcrs = (p: NcrListParams) =>
  useQuery({ queryKey: ncrKeys.list(p), queryFn: ({ signal }) => ncrService.list(p, signal), placeholderData: keepPreviousData });

export const useNcr = (ref: string) => useQuery({ queryKey: ncrKeys.detail(ref), queryFn: () => ncrService.get(ref) });

export const useLotNcrs = (lot: string) => useQuery({ queryKey: ncrKeys.ofLot(lot), queryFn: () => ncrService.ofLot(lot), enabled: lot !== '' });

export const useLotDefects = (lot: string, enabled: boolean) =>
  useQuery({ queryKey: ncrKeys.lotDefects(lot), queryFn: () => ncrService.defectsOfLot(lot), enabled: enabled && lot !== '' });

/** A write. It stays pending until the screens show the new state, and a double click sends it once. */
export function useNcrMutation<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  const busy = useRef(false);
  const m = useMutation<R, Error, V>({
    // 'always': offline, the request fails visibly instead of waiting in memory for the connection
    networkMode: 'always',
    mutationFn: fn,
    onSettled: async () => {
      await Promise.all([qc.invalidateQueries({ queryKey: ncrKeys.all }), qc.invalidateQueries({ queryKey: lotKeys.all })]);
      busy.current = false;
    },
  });
  const send = (v: V, options?: MutateOptions<R, Error, V>) => {
    if (busy.current) return;
    busy.current = true;
    m.mutate(v as never, options);
  };
  return { ...m, send };
}
