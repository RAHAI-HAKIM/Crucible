import type { MasterRecord } from './types';

export interface ParentRef {
  id: string;
  /** when the API sends it with the record */
  name?: string;
}

/** How the F2 API carries the parent of a record. */
export interface RelationApi {
  /** the parent in a record the API returned */
  read: (record: MasterRecord) => ParentRef | undefined;
  /** the field that takes the parent's id on create and update (`null` clears an optional parent) */
  write: string;
  /** whether the parent can change once the record exists */
  changeable: boolean;
}

/**
 * The parent of each list that has one. The F2 contract (docs/Crucible_Agent_Context.md §4) does not say how the API
 * names or returns these parents, so they are `null` until the F2 backend defines them. While an entry is `null`, the
 * screen does not show or send the parent, and a list whose parent is required has no "Add" button.
 * Filling in an entry is all it takes to turn the parent field and column on.
 */
export const RELATION_API: Record<'products' | 'lines' | 'stations' | 'shifts', RelationApi | null> = {
  /** Product.family, optional */
  products: null,
  /** Line.site, required */
  lines: null,
  /** Station.line, required */
  stations: null,
  /** Shift.site, required */
  shifts: null,
};
