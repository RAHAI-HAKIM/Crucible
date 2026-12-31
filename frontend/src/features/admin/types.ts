import type { Paginated, Versioned } from '@/types/api';
import type { Severity } from '@/types/domain';

/** The F2 lists of the contract. Work orders and lots have no list of their own there: they come from the CSV import. */
export type MasterResource =
  | 'sites' | 'lines' | 'stations' | 'shifts' | 'product-families' | 'products' | 'suppliers' | 'units' | 'defect-categories' | 'defect-codes' | 'part-zones';

export type ActiveFilter = 'true' | 'false' | 'all';

/** One master data record, as backend/apps/masterdata/serializers.py sends it. */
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
  /** products only */
  familyId?: string | null;
  /** lines and shifts only */
  siteId?: string;
  /** stations only */
  lineId?: string;
  /** units only */
  symbol?: string;
  /** defect codes only */
  categoryId?: string;
  defaultSeverity?: Severity;
  /** part zones only */
  productFamilyId?: string | null;
  position?: number;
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
export type MasterPayload = Record<string, string | number | boolean | null>;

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
