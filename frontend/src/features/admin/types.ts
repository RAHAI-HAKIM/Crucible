import type { Paginated, Versioned } from '@/types/api';

/** F2 lists that have a screen. The rest of the contract's lists are managed in the Django admin for now. */
export type MasterResource = 'product-families' | 'defect-categories';

export type ActiveFilter = 'true' | 'false' | 'all';

/**
 * One master data record. The F2 contract (docs/Crucible_Agent_Context.md §4) names the endpoints but not the
 * response fields: these are the model's fields in the API's camelCase. Compare with the first response of the
 * live API.
 */
export interface MasterRecord extends Pick<Versioned, 'version'> {
  id: string;
  code: string;
  nameFr: string;
  nameAr: string;
  nameEn: string;
  active: boolean;
  /** defect categories only */
  isOther?: boolean;
}

/** List envelope of every Crucible list (backend/docs/api.md, "Lists"). */
export type MasterListResponse = Paginated<MasterRecord>;

export interface MasterListParams {
  active: ActiveFilter;
  q: string;
  page: number;
}

/** Field values sent on create and update. */
export type MasterPayload = Record<string, string | boolean>;
