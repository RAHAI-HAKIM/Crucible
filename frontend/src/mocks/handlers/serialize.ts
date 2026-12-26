/* MOCK BACKEND — shapes internal mock records into API payloads, per Accept-Language. */
import type { Characteristic, Inspection, SampleUnit } from '@/features/inspections/types';
import type { DefectSummary } from '@/features/defects/types';
import type { NamedRef, PersonRef } from '@/types/api';
import type { UserRole } from '@/types/domain';
import { lots, unitState, type MDefect, type MInspection } from '../data/db';
import { CATEGORIES, LINES, PEOPLE, PRODUCTS, SHIFTS, SITE } from '../data/master';
import type { MockChar } from '../data/plans';
import { roleCan } from '../permissions';
import { loc, type L } from '../data/util';

export const ref = (list: Array<{ id: string; name: L }>, id: string | null | undefined, locale: string): NamedRef => {
  const x = list.find((i) => i.id === id);
  return { id: id ?? '', name: x ? loc(x.name, locale) : id ?? '—' };
};
export const lineRef = (id: string, locale: string) => ref(LINES, id, locale);
export const productRef = (id: string, locale: string) => ref(PRODUCTS, id, locale);
export const shiftRef = (id: string, locale: string) => ref(SHIFTS, id, locale);
export const catRef = (id: string | null, locale: string) => (id ? ref(CATEGORIES, id, locale) : null);
export const siteRef = (locale: string): NamedRef => ({ id: SITE.id, name: loc(SITE.name, locale) });

/** person stored either as a role key (seeded demo users) or a plain name */
export const personName = (p: UserRole | string | null): string => (p && p in PEOPLE ? PEOPLE[p as UserRole].name : p ?? '—');
export const person = (p: UserRole | string, locale: string): PersonRef => {
  if (p in PEOPLE) {
    const x = PEOPLE[p as UserRole];
    return { id: x.id, name: x.name, workId: x.workId, roleLabel: loc(x.roleLabel, locale) };
  }
  return { id: p, name: p };
};

export const char = (c: MockChar, locale: string): Characteristic => ({
  id: c.id, code: c.code, name: loc(c.name, locale), type: c.type, unit: c.unit, lsl: c.lsl, usl: c.usl, nominal: c.nominal,
  decimals: c.decimals, criterion: c.criterion ? loc(c.criterion, locale) : undefined, photoOnFail: c.photoOnFail,
});

export function progress(ins: MInspection) {
  const states = ins.units.map(unitState);
  return {
    unitsTotal: ins.units.length,
    unitsComplete: states.filter((s) => s !== 'EMPTY' && s !== 'PARTIAL').length,
    passedUnits: states.filter((s) => s === 'PASS').length,
    failedUnits: states.filter((s) => s === 'FAIL').length,
    remainingUnits: states.filter((s) => s === 'EMPTY' || s === 'PARTIAL').length,
    notMeasured: states.filter((s) => s === 'NOT_MEASURED').length,
    defectsLogged: ins.units.flatMap((u) => u.results).filter((r) => r.defectRef).length,
  };
}

export const units = (ins: MInspection): SampleUnit[] =>
  ins.units.map((u) => ({ unit: u.unit, serial: u.serial, state: unitState(u), results: u.results }));

const SWITCHING = ['LOT-24-1186', 'LOT-24-1185', 'LOT-24-1184', 'LOT-24-1179', 'LOT-24-1178'];

export function inspection(ins: MInspection, locale: string, role: UserRole): Inspection {
  const L = lots.find((x) => x.code === ins.lotCode)!;
  const fr = locale === 'fr';
  const ar = locale === 'ar';
  const s = ins.sampling;
  const explanation = ar
    ? [`حجم الدفعة ${s.lotSize} عند مستوى الفحص العام ${ins.plan.inspectionLevel} يعطي حرف الرمز ${s.codeLetter}.`, `الحرف ${s.codeLetter} مع AQL ${ins.plan.aql}، معاينة مفردة، شدة عادية: n = ${s.sampleSize}، Ac = ${s.acceptanceNumber}، Re = ${s.rejectionNumber}.`, `تُفحص ${s.sampleSize} وحدة. كل وحدة فيها خاصية فاشلة واحدة على الأقل تُعدّ غير مطابقة مرة واحدة.`]
    : fr
      ? [`Taille de lot ${s.lotSize} au niveau général ${ins.plan.inspectionLevel} : lettre-code ${s.codeLetter}.`, `Lettre ${s.codeLetter}, NQA ${ins.plan.aql}, échantillonnage simple, sévérité normale : n = ${s.sampleSize}, Ac = ${s.acceptanceNumber}, Re = ${s.rejectionNumber}.`, `${s.sampleSize} unités à contrôler. Une unité avec au moins une caractéristique en échec compte une fois comme non conforme.`]
      : [`Lot size ${s.lotSize} at general inspection level ${ins.plan.inspectionLevel} gives code letter ${s.codeLetter}.`, `Code letter ${s.codeLetter}, AQL ${ins.plan.aql}, single sampling, normal severity gives n = ${s.sampleSize}, Ac = ${s.acceptanceNumber}, Re = ${s.rejectionNumber}.`, `Inspect ${s.sampleSize} units. A unit with at least one failed characteristic counts once as nonconforming.`];
  return {
    id: ins.id, taskId: ins.taskId, status: ins.status, stage: ins.stage, site: siteRef(locale),
    lot: { code: L.code, quantity: L.quantity, workOrder: L.workOrder, status: L.status },
    product: productRef(L.productId, locale), line: lineRef(L.lineId, locale), station: ins.station, shift: shiftRef(ins.shiftId, locale),
    plan: { id: ins.plan.id, version: ins.plan.version, approvedBy: ins.plan.approvedBy, approvedAt: ins.plan.approvedAt },
    inspector: person(ins.inspector, locale),
    sampling: {
      standard: 'ISO 2859-1', edition: null, samplingType: 'SINGLE', severity: 'NORMAL', inspectionLevel: ins.plan.inspectionLevel, aql: ins.plan.aql,
      lotSize: s.lotSize, codeLetter: s.codeLetter, sampleSize: s.sampleSize, acceptanceNumber: s.acceptanceNumber, rejectionNumber: s.rejectionNumber,
      tableReference: 'Table II-A', calculatedAt: s.calculatedAt, serviceVersion: 'sampling-svc 2.3 (mock)', requestId: s.requestId, explanation,
      switchingHistory: SWITCHING.map((code, i) => ({ lotCode: code, outcome: 'ACCEPTED', severity: 'NORMAL', at: new Date(Date.now() - (i + 1) * 30 * 3600e3).toISOString() })),
    },
    characteristics: ins.plan.characteristics.map((c) => char(c, locale)),
    progress: progress(ins),
    outcome: ins.outcome,
    signature: ins.signature ? { by: person(ins.signature.by, locale), at: ins.signature.at, decision: ins.signature.decision } : null,
    startedAt: ins.startedAt,
    resumeAt: { unit: ins.resume.unit, characteristicId: ins.resume.characteristicId },
    version: ins.version,
    updatedAt: ins.updatedAt,
    allowedActions: {
      canExecute: ins.status === 'IN_PROGRESS' && roleCan(role, 'inspection.execute') && L.status !== 'HELD',
      canSign: ins.status === 'IN_PROGRESS' && roleCan(role, 'inspection.sign'),
      // as the backend: only the quality manager may decide against the proposal (decision 18)
      canOverride: ins.status === 'IN_PROGRESS' && L.status !== 'HELD' && roleCan(role, 'inspection.sign') && roleCan(role, 'inspection.override'),
    },
  };
}

export function defectSummary(d: MDefect, locale: string): DefectSummary {
  const L = d.lotCode ? lots.find((x) => x.code === d.lotCode) : null;
  return {
    ref: d.ref, code: d.code, title: typeof d.title === 'string' ? d.title : loc(d.title, locale), severity: d.severity, quantity: d.quantity,
    status: d.status, triage: d.status === 'NEW' ? 'AWAITING' : d.status === 'REJECTED' ? 'REJECTED' : 'DONE',
    category: catRef(d.categoryId, locale), source: d.source, site: siteRef(locale), line: lineRef(d.lineId, locale), station: d.station,
    shift: shiftRef(d.shiftId, locale), product: productRef(d.productId, locale),
    lot: d.lotCode ? { code: d.lotCode, held: L?.status === 'HELD' } : null, inspectionRef: d.inspectionId, detectedAt: d.detectedAt,
    reportedBy: person(d.reportedBy, locale), recurrence: d.recurrence, ncrRef: d.ncrRef, photoCount: d.attachments.length,
  };
}
