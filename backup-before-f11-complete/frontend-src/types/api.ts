/** Shared API envelope types. Align with the DRF pagination class before integration. */
export interface Paginated<T> {
  count: number;
  page: number;
  pageSize: number;
  results: T[];
}

export interface ListParams {
  page?: number;
  pageSize?: number;
  ordering?: string;
  q?: string;
}

/** Every saveable record exposes a version for optimistic concurrency (blueprint §8.1). */
export interface Versioned {
  version: number;
  updatedAt: string;
}

export interface PersonRef {
  id: string;
  name: string;
  roleLabel?: string;
  workId?: string;
}

export interface NamedRef {
  id: string;
  name: string;
}
