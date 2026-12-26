import { apiClient } from '@/lib/api';
import type { ImportKind, ImportResult, MasterListParams, MasterListResponse, MasterPayload, MasterRecord, MasterResource } from '../types';

const base = (resource: MasterResource) => `/masterdata/${resource}`;
const record = (resource: MasterResource, id: string) => `${base(resource)}/${encodeURIComponent(id)}`;

/** F2 contract, docs/Crucible_Agent_Context.md §4. There is no delete: records are deactivated. */
export const masterDataService = {
  list: (resource: MasterResource, p: MasterListParams) =>
    apiClient.get<MasterListResponse>(base(resource), {
      // apiClient drops the scalar 'all' ("no filter"), but here `active=all` is a value of the contract.
      // Array values are sent as they are.
      active: [p.active],
      q: p.q.trim(),
      page: p.page,
    }),
  /** Every record of a list, inactive ones included, for choosing a parent. 100 is the API's largest page. */
  listAll: async (resource: MasterResource): Promise<MasterRecord[]> => {
    const rows: MasterRecord[] = [];
    for (let page = 1; ; page++) {
      const r = await apiClient.get<MasterListResponse>(base(resource), { active: ['all'], page, pageSize: 100 });
      rows.push(...r.results);
      if (r.results.length === 0 || rows.length >= r.count) return rows;
    }
  },
  create: (resource: MasterResource, payload: MasterPayload) => apiClient.post<unknown>(base(resource), payload),
  update: (resource: MasterResource, id: string, payload: MasterPayload, expectedVersion: number) =>
    apiClient.patch<unknown>(record(resource, id), { ...payload, expectedVersion }, { ifMatchVersion: expectedVersion }),
  setActive: (resource: MasterResource, r: Pick<MasterRecord, 'id' | 'version'>, active: boolean) =>
    apiClient.post<unknown>(
      `${record(resource, r.id)}/${active ? 'activate' : 'deactivate'}`,
      { expectedVersion: r.version },
      { ifMatchVersion: r.version },
    ),
  /** With `dryRun` the server checks the file and saves nothing. */
  importCsv: (kind: ImportKind, file: File, dryRun: boolean, onUploadProgress?: (fraction: number) => void) =>
    apiClient.upload<ImportResult>(`/masterdata/import/${kind}`, file, { query: dryRun ? { dryRun: true } : undefined, onUploadProgress }),
};

export const masterDataKeys = {
  all: ['masterdata'] as const,
  parents: (resource: MasterResource) => ['masterdata', resource, 'parents'] as const,
  list: (resource: MasterResource, p: MasterListParams) => ['masterdata', resource, 'list', p] as const,
};
