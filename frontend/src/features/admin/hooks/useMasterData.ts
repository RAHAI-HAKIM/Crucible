import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth';
import { masterDataKeys, masterDataService } from '../services/masterDataService';
import type { MasterListParams, MasterPayload, MasterRecord, MasterResource } from '../types';

/**
 * The backend already sends `masterdata.manage` in `allowedActions`, but the shared `Action` type does not list it
 * yet. Once it does, `can('masterdata.manage')` replaces this hook.
 */
export const useCanManageMasterData = () => useAuth().user?.allowedActions?.includes('masterdata.manage') ?? false;

export const useMasterRecords = (resource: MasterResource, p: MasterListParams) =>
  useQuery({
    queryKey: masterDataKeys.list(resource, p),
    queryFn: () => masterDataService.list(resource, p),
    // Keep the old page while filtering, but never show one list's rows under another list's title.
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[1] === resource ? keepPreviousData(prev) : undefined),
  });

function useMasterMutation<V>(fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    // 'always': offline, the request fails visibly instead of waiting in memory for the connection
    networkMode: 'always',
    mutationFn: fn,
    // After an error too: on a version conflict the list then shows the current record. All lists are refreshed
    // because one list can show the names of another.
    onSettled: () => void qc.invalidateQueries({ queryKey: masterDataKeys.all }),
  });
}

/** Creates a record, or updates `record` when it is given. */
export const useSaveMasterRecord = (resource: MasterResource, record?: MasterRecord) =>
  useMasterMutation((payload: MasterPayload) =>
    record ? masterDataService.update(resource, record.id, payload, record.version) : masterDataService.create(resource, payload),
  );

export const useSetMasterRecordActive = (resource: MasterResource) =>
  useMasterMutation((v: { record: MasterRecord; active: boolean }) => masterDataService.setActive(resource, v.record, v.active));
