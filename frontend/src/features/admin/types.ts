import type { Paginated, Versioned } from '@/types/api';

/** F2 lists that have a screen. The rest of the contract's lists are managed in the Django admin for now. */
export type MasterResource = 'product-families' | 'products' | 'lines' | 'stations' | 'shifts' | 'defect-categories';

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
  /** shifts only: site-local wall times, `HH:MM` or `HH:MM:SS` */
  startsAt?: string;
  endsAt?: string;
}

/** List envelope of every Crucible list (backend/docs/api.md, "Lists"). */
export type MasterListResponse = Paginated<MasterRecord>;

export interface MasterListParams {
  active: ActiveFilter;
  q: string;
  page: number;
}

/** Values of the form, by field key. */
export type MasterFormValues = Record<string, string | boolean>;

/** Field values sent on create and update. */
export type MasterPayload = Record<string, string | boolean | null>;

export type ImportKind = 'products' | 'work-orders' | 'lots';

export interface ImportRowError {
  row: number | null;
  field: string | null;
  code: string;
  message: string;
}

/** Answer of `POST /masterdata/import/{kind}`, for a check (`dryRun`) and for an import. */
export interface ImportResult {
  importedCount: number;
  failedCount: number;
  dryRun: boolean;
  errors: ImportRowError[];
}
