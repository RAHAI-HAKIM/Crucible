import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { backupKeys, backupService } from '../services/backupService';
import type { RunFilter } from '../types';

const RESTORE_CHECK_MS = 15_000;

/** While a restore runs, the state is read again regularly. Reading never starts anything. */
export const useBackupSettings = () =>
  useQuery({
    queryKey: backupKeys.settings,
    queryFn: ({ signal }) => backupService.settings(signal),
    refetchInterval: (q) => (q.state.data?.restore?.latest?.status === 'running' ? RESTORE_CHECK_MS : false),
  });

export const useBackupRuns = (status: RunFilter, page: number) =>
  useQuery({ queryKey: backupKeys.runs(status, page), queryFn: ({ signal }) => backupService.runs(status, page, signal), placeholderData: keepPreviousData });

/** A write. It stays pending until the screen shows the state of the server again. */
export function useBackupMutation<V, R = unknown>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    // 'always': offline, the request fails visibly instead of waiting in memory and leaving later
    networkMode: 'always',
    mutationFn: fn,
    onSettled: () => qc.invalidateQueries({ queryKey: backupKeys.all }),
  });
}
