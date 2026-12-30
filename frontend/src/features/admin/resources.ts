import type { MessageKey } from '@/i18n';
import type { MasterRecord, MasterResource } from './types';

export interface FieldSpec {
  /** field name in the API */
  key: string;
  labelKey: MessageKey;
  helpKey?: MessageKey;
  kind: 'text' | 'number' | 'time' | 'checkbox' | 'severity' | 'parent';
  /** shown but not editable once the record exists */
  fixed?: boolean;
  required?: boolean;
  maxLength?: number;
  /** numbers only: the largest value; the smallest is 0 */
  max?: number;
  /** text direction of the value, whatever the interface language */
  dir?: 'ltr' | 'rtl';
  mono?: boolean;
}

/** The record this one belongs to. Sites come from the signed-in user's site scope, the others from their F2 list. */
export interface ParentSpec extends FieldSpec {
  kind: 'parent';
  source: 'sites' | MasterResource;
  /** the field of the record that holds the parent's id */
  field: 'familyId' | 'siteId' | 'lineId' | 'categoryId' | 'productFamilyId';
  /** whether the parent can change once the record exists */
  changeable: boolean;
}

export interface ResourceSpec {
  labelKey: MessageKey;
  /** said when a record is added, or before one is deactivated */
  addNoteKey?: MessageKey;
  deactivateNoteKey?: MessageKey;
  parent?: ParentSpec;
  /** fields after the ones every list has (code and the three names) */
  extra: FieldSpec[];
}

/** Lengths and required fields are those of `Named` in backend/apps/masterdata/models.py. */
export const NAMED_FIELDS: FieldSpec[] = [
  { key: 'code', labelKey: 'admin.fields.code', kind: 'text', required: true, maxLength: 40, dir: 'ltr', mono: true, fixed: true },
  { key: 'nameFr', labelKey: 'admin.fields.nameFr', kind: 'text', required: true, maxLength: 200, dir: 'ltr' },
  { key: 'nameAr', labelKey: 'admin.fields.nameAr', helpKey: 'admin.help.nameAr', kind: 'text', maxLength: 200, dir: 'rtl' },
  { key: 'nameEn', labelKey: 'admin.fields.nameEn', helpKey: 'admin.help.nameEn', kind: 'text', maxLength: 200, dir: 'ltr' },
];

/** The screens are built from this table: a new list needs its `MasterResource` name and one entry here. */
export const RESOURCES: Record<MasterResource, ResourceSpec> = {
  'product-families': { labelKey: 'admin.resources.product-families', extra: [] },
  products: {
    labelKey: 'admin.resources.products',
    parent: { key: 'family', labelKey: 'admin.fields.family', kind: 'parent', source: 'product-families', field: 'familyId', changeable: true },
    extra: [],
  },
  suppliers: { labelKey: 'admin.resources.suppliers', extra: [] },
  units: {
    labelKey: 'admin.resources.units',
    extra: [{ key: 'symbol', labelKey: 'admin.fields.symbol', kind: 'text', required: true, maxLength: 20, dir: 'ltr' }],
  },
  sites: { labelKey: 'admin.resources.sites', addNoteKey: 'admin.notes.siteAdd', deactivateNoteKey: 'admin.notes.siteDeactivate', extra: [] },
  lines: {
    labelKey: 'admin.resources.lines',
    parent: { key: 'site', labelKey: 'admin.fields.site', kind: 'parent', required: true, source: 'sites', field: 'siteId', changeable: false },
    extra: [],
  },
  stations: {
    labelKey: 'admin.resources.stations',
    parent: { key: 'line', labelKey: 'admin.fields.line', kind: 'parent', required: true, source: 'lines', field: 'lineId', changeable: false },
    extra: [],
  },
  shifts: {
    labelKey: 'admin.resources.shifts',
    parent: { key: 'site', labelKey: 'admin.fields.site', kind: 'parent', required: true, source: 'sites', field: 'siteId', changeable: false },
    extra: [
      { key: 'startsAt', labelKey: 'admin.fields.startsAt', kind: 'time', required: true, dir: 'ltr' },
      { key: 'endsAt', labelKey: 'admin.fields.endsAt', helpKey: 'admin.help.shift', kind: 'time', required: true, dir: 'ltr' },
    ],
  },
  'defect-categories': {
    labelKey: 'admin.resources.defect-categories',
    extra: [{ key: 'isOther', labelKey: 'admin.fields.isOther', helpKey: 'admin.help.isOther', kind: 'checkbox' }],
  },
  'defect-codes': {
    labelKey: 'admin.resources.defect-codes',
    parent: { key: 'category', labelKey: 'admin.fields.category', kind: 'parent', required: true, source: 'defect-categories', field: 'categoryId', changeable: true },
    extra: [{ key: 'defaultSeverity', labelKey: 'admin.fields.defaultSeverity', helpKey: 'admin.help.defaultSeverity', kind: 'severity', required: true }],
  },
  'part-zones': {
    labelKey: 'admin.resources.part-zones',
    parent: { key: 'productFamily', labelKey: 'admin.fields.family', kind: 'parent', source: 'product-families', field: 'productFamilyId', changeable: true },
    extra: [{ key: 'position', labelKey: 'admin.fields.position', helpKey: 'admin.help.position', kind: 'number', required: true, max: 999, dir: 'ltr' }],
  },
};

export const RESOURCE_NAMES = Object.keys(RESOURCES) as MasterResource[];
export const isMasterResource = (v: string): v is MasterResource => Object.hasOwn(RESOURCES, v);

/** Fields of the form: the parent first. */
export const fieldsOf = (resource: MasterResource): FieldSpec[] => {
  const { parent, extra } = RESOURCES[resource];
  return [...(parent ? [parent] : []), ...NAMED_FIELDS, ...extra];
};

/** French is the fallback for a missing translation, as on the server (apps/core/i18n.py). */
export const nameOf = (r: Pick<MasterRecord, 'nameFr' | 'nameAr' | 'nameEn'>, locale: string): string =>
  (locale === 'ar' ? r.nameAr : locale === 'en' ? r.nameEn : r.nameFr) || r.nameFr;

/** `08:00:00` and `08:00` are the same wall time; seconds are kept only when they are not zero. */
export const shortTime = (time: string): string => time.replace(/^(\d\d:\d\d):00(\.0+)?$/, '$1');
