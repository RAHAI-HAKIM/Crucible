import { z } from 'zod';
import type { PlanErrorCode } from '../services/planErrors';
import { trimDecimal } from '../format';
import type {
  Characteristic, CharacteristicKind, CharacteristicPayload, CreatePlanPayload, PlanFrequency, PlanOptions, PlanVersion, RulesPayload, SamplingRule,
} from '../types';

/*
 * Completeness and format checks that mirror the rules of backend/apps/plans/models.py, so that a mistake shows before
 * sending. The server checks everything again. Messages are codes of `plans.errors`.
 */

const E = (code: PlanErrorCode) => code;
const text = (max: number) => z.string().trim().max(max, E('tooLong'));
const requiredText = (max: number) => text(max).min(1, E('required'));
const chosen = z.string().min(1, E('required'));

const MAX_INTEGER = 2147483647;
/** A whole number of 0 or more, or empty. */
const wholeOrEmpty = z.string().trim().refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) <= MAX_INTEGER), E('wholeNumber'));
/** Up to 8 digits and 6 decimals (the database column), with a point or a comma; or empty. */
const decimalOrEmpty = z
  .string()
  .trim()
  .transform((v) => v.replace(',', '.'))
  .refine((v) => v === '' || /^[+-]?\d{1,8}(\.\d{1,6})?$/.test(v), E('number'));

type Issues = z.core.$RefinementCtx;
const issue = (ctx: Issues, path: string, code: PlanErrorCode) => ctx.addIssue({ code: 'custom', path: [path], message: code });

/* ---- New plan ---- */

export const planSchema = z.object({
  siteId: chosen,
  productId: chosen,
  stage: chosen,
  code: requiredText(40),
  nameFr: requiredText(200),
  nameAr: text(200),
  nameEn: text(200),
});
export type PlanForm = z.infer<typeof planSchema>;
export const toPlanPayload = (v: PlanForm) => v as CreatePlanPayload;

/* ---- Sampling and frequency ---- */

export interface RulesForm {
  samplingRule: SamplingRule | '';
  inspectionLevel: string;
  aql: string;
  fixedSampleSize: string;
  fixedAcceptanceNumber: string;
  frequency: PlanFrequency;
  frequencyValue: string;
}

export const needsValue = (f: PlanFrequency) => f === 'EVERY_N_UNITS' || f === 'EVERY_N_HOURS';

export const rulesSchema: z.ZodType<RulesForm, RulesForm> = z
  .object({
    samplingRule: z.custom<SamplingRule | ''>().refine((v) => !!v, E('required')),
    inspectionLevel: z.string(),
    aql: z.string(),
    fixedSampleSize: wholeOrEmpty,
    fixedAcceptanceNumber: wholeOrEmpty,
    frequency: z.custom<PlanFrequency>(),
    frequencyValue: wholeOrEmpty,
  })
  .superRefine((v, ctx) => {
    if (v.samplingRule === 'ISO_2859_1') {
      if (!v.inspectionLevel) issue(ctx, 'inspectionLevel', 'required');
      if (!v.aql) issue(ctx, 'aql', 'required');
    }
    if (v.samplingRule === 'FIXED') {
      if (!v.fixedSampleSize) issue(ctx, 'fixedSampleSize', 'required');
      else if (Number(v.fixedSampleSize) < 1) issue(ctx, 'fixedSampleSize', 'wholeNumber');
      else if (v.fixedAcceptanceNumber && Number(v.fixedAcceptanceNumber) >= Number(v.fixedSampleSize)) issue(ctx, 'fixedAcceptanceNumber', 'acceptance');
    }
    if (needsValue(v.frequency)) {
      if (!v.frequencyValue) issue(ctx, 'frequencyValue', 'required');
      else if (Number(v.frequencyValue) < 1) issue(ctx, 'frequencyValue', 'wholeNumber');
    }
  });

const toText = (n: number | null) => (n == null ? '' : String(n));
const toNumber = (v: string) => (v === '' ? null : Number(v));

/** The AQL as the server's list writes it (`1.0`), since the database returns `1.000`. */
export const aqlLabel = (aql: string, options: Pick<PlanOptions, 'aqlValues'> | undefined) =>
  aql && (options?.aqlValues.find((o) => Number(o) === Number(aql)) ?? trimDecimal(aql));

export const rulesValues = (v: PlanVersion | undefined, options: PlanOptions | undefined): RulesForm => ({
  samplingRule: v?.samplingRule ?? '',
  inspectionLevel: v?.inspectionLevel ?? '',
  aql: aqlLabel(v?.aql ?? '', options),
  fixedSampleSize: toText(v?.fixedSampleSize ?? null),
  fixedAcceptanceNumber: toText(v?.fixedAcceptanceNumber ?? null),
  frequency: v?.frequency ?? 'EVERY_LOT',
  frequencyValue: toText(v?.frequencyValue ?? null),
});

/** Values of a rule that is no longer chosen are cleared, so they cannot stay behind unseen. */
export function toRulesPayload(v: RulesForm): RulesPayload {
  const iso = v.samplingRule === 'ISO_2859_1';
  const fixed = v.samplingRule === 'FIXED';
  return {
    samplingRule: v.samplingRule as SamplingRule,
    inspectionLevel: iso ? v.inspectionLevel : '',
    aql: iso ? v.aql : null,
    fixedSampleSize: fixed ? toNumber(v.fixedSampleSize) : null,
    fixedAcceptanceNumber: fixed ? toNumber(v.fixedAcceptanceNumber) : null,
    frequency: v.frequency,
    frequencyValue: needsValue(v.frequency) ? toNumber(v.frequencyValue) : null,
  };
}

/* ---- Characteristic ---- */

export interface CharacteristicForm {
  code: string;
  nameFr: string;
  nameAr: string;
  nameEn: string;
  kind: CharacteristicKind;
  unitId: string;
  lsl: string;
  usl: string;
  nominal: string;
  decimals: string;
  criterion: string;
  severityId: string;
  defaultDefectCodeId: string;
  photoOnFail: boolean;
  failureInstruction: string;
}

/** Fields of one type only. */
export const VARIABLE_FIELDS = ['unitId', 'lsl', 'usl', 'nominal'] as const;

const base = z.object({
  code: requiredText(40),
  nameFr: requiredText(200),
  nameAr: text(200),
  nameEn: text(200),
  severityId: chosen,
  defaultDefectCodeId: z.string(),
  photoOnFail: z.boolean(),
  failureInstruction: z.string().trim(),
});
const variable = base.extend({
  kind: z.literal('VARIABLE'),
  unitId: chosen,
  lsl: decimalOrEmpty,
  usl: decimalOrEmpty,
  nominal: decimalOrEmpty,
  decimals: z.string().trim().regex(/^[0-6]$/, E('decimals')),
  criterion: z.string(),
});
// the hidden fields of the other type are not checked: they are not sent
const attribute = base.extend({
  kind: z.literal('ATTRIBUTE'),
  unitId: z.string(),
  lsl: z.string(),
  usl: z.string(),
  nominal: z.string(),
  decimals: z.string(),
  criterion: z.string().trim(),
});

export const characteristicSchema: z.ZodType<CharacteristicForm, CharacteristicForm> = z
  .discriminatedUnion('kind', [variable, attribute])
  .superRefine((v, ctx) => {
    if (v.kind !== 'VARIABLE') return;
    if (!v.lsl && !v.usl) issue(ctx, 'lsl', 'oneLimit');
    // a value equal to a limit passes, but the two limits cannot be equal
    else if (v.lsl && v.usl && Number(v.lsl) >= Number(v.usl)) issue(ctx, 'usl', 'limitsOrder');
  });

export const characteristicValues = (c: Characteristic | undefined): CharacteristicForm => ({
  code: c?.code ?? '',
  nameFr: c?.nameFr ?? '',
  nameAr: c?.nameAr ?? '',
  nameEn: c?.nameEn ?? '',
  kind: c?.kind ?? 'VARIABLE',
  unitId: c?.unit?.id ?? '',
  lsl: trimDecimal(c?.lsl ?? null),
  usl: trimDecimal(c?.usl ?? null),
  nominal: trimDecimal(c?.nominal ?? null),
  decimals: String(c?.decimals ?? 2),
  criterion: c?.criterion ?? '',
  severityId: c?.severity.id ?? '',
  defaultDefectCodeId: c?.defaultDefectCode?.id ?? '',
  photoOnFail: c?.photoOnFail ?? false,
  failureInstruction: c?.failureInstruction ?? '',
});

/** `before`: the type the saved characteristic had. A type change clears the fields of the old type. */
export function toCharacteristicPayload(v: CharacteristicForm, before: CharacteristicKind | undefined): CharacteristicPayload {
  const common = {
    code: v.code,
    kind: v.kind,
    nameFr: v.nameFr,
    nameAr: v.nameAr,
    nameEn: v.nameEn,
    severityId: v.severityId,
    defaultDefectCodeId: v.defaultDefectCodeId || null,
    photoOnFail: v.photoOnFail,
    failureInstruction: v.failureInstruction,
  };
  const changed = before !== undefined && before !== v.kind;
  if (v.kind === 'VARIABLE')
    return {
      ...common,
      unitId: v.unitId, lsl: v.lsl || null, usl: v.usl || null, nominal: v.nominal || null, decimals: Number(v.decimals),
      ...(changed && { criterion: '' }),
    };
  return { ...common, criterion: v.criterion, ...(changed && { unitId: null, lsl: null, usl: null, nominal: null }) };
}
