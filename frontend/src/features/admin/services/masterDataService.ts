import { apiClient } from '@/lib/api';
import type { MasterListParams, MasterListResponse, MasterPayload, MasterRecord, MasterResource } from '../types';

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
  create: (resource: MasterResource, payload: MasterPayload) => apiClient.post<unknown>(base(resource), payload),
  update: (resource: MasterResource, id: string, payload: MasterPayload, expectedVersion: number) =>
    apiClient.patch<unknown>(record(resource, id), { ...payload, expectedVersion }, { ifMatchVersion: expectedVersion }),
  setActive: (resource: MasterResource, r: Pick<MasterRecord, 'id' | 'version'>, active: boolean) =>
    apiClient.post<unknown>(
      `${record(resource, r.id)}/${active ? 'activate' : 'deactivate'}`,
      { expectedVersion: r.version },
      { ifMatchVersion: r.version },
    ),
};

export const masterDataKeys = {
  all: ['masterdata'] as const,
  resource: (resource: MasterResource) => ['masterdata', resource] as const,
  list: (resource: MasterResource, p: MasterListParams) => ['masterdata', resource, 'list', p] as const,
};
