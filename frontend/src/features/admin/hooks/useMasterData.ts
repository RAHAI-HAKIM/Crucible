import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth';
import { metricsKeys } from '@/features/dashboard/services/metricsService';
import { defectKeys } from '@/features/defects/services/defectService';
import { inspectionKeys } from '@/features/inspections/services/queryKeys';
import { lotKeys } from '@/features/lots/services/lotService';
import { masterDataKeys, masterDataService } from '../services/masterDataService';
import type { ImportKind, ImportResult, MasterListParams, MasterPayload, MasterRecord, MasterResource } from '../types';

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

/**
 * Refreshes every master data list (one list can show the names of another) and the choices the other screens keep for
 * 10 to 30 minutes (categories, lines, products, shifts).
 */
function refreshMasterData(qc: QueryClient) {
  for (const queryKey of [masterDataKeys.all, defectKeys.catalogue, inspectionKeys.startContext, inspectionKeys.scheduleFilters, metricsKeys.options])
    void qc.invalidateQueries({ queryKey });
}

function useMasterMutation<V>(fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    // 'always': offline, the request fails visibly instead of waiting in memory for the connection
    networkMode: 'always',
    mutationFn: fn,
    // After an error too: on a version conflict the list then shows the current record.
    onSettled: () => refreshMasterData(qc),
  });
}

/** Creates a record, or updates `record` when it is given. */
export const useSaveMasterRecord = (resource: MasterResource, record?: MasterRecord) =>
  useMasterMutation((payload: MasterPayload) =>
    record ? masterDataService.update(resource, record.id, payload, record.version) : masterDataService.create(resource, payload),
  );

export const useSetMasterRecordActive = (resource: MasterResource) =>
  useMasterMutation((v: { record: MasterRecord; active: boolean }) => masterDataService.setActive(resource, v.record, v.active));

export interface ImportRequest {
  kind: ImportKind;
  file: File;
  /** check the file without saving */
  dryRun: boolean;
}

export function useCsvImport(onUploadProgress: (fraction: number) => void) {
  const qc = useQueryClient();
  return useMutation<ImportResult, unknown, ImportRequest>({
    networkMode: 'always',
    mutationFn: ({ kind, file, dryRun }) => masterDataService.importCsv(kind, file, dryRun, onUploadProgress),
    onSettled: (result, _error, { dryRun }) => {
      if (dryRun && result?.dryRun !== false) return;
      // After a failed import too: the server may have saved rows before the connection was lost.
      refreshMasterData(qc);
      void qc.invalidateQueries({ queryKey: lotKeys.all });
    },
  });
}
