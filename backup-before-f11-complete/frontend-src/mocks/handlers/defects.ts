/* MOCK BACKEND — F5 defect endpoints. */
import type {
  CreateDefectPayload, CreateDefectResult, DefectCatalogue, DefectDetail, DefectInspectionContext, DefectListResponse, InitiateNcrPayload, ShiftAtTime, TriagePayload,
} from '@/features/defects/types';
import type { UserRole } from '@/types/domain';
import { attachments, counters, defects, inspections, lots, ncrs, type MDefect } from '../data/db';
import { CATEGORIES, DEFECT_CODES, LINES, PART_ZONES, PEOPLE, SHIFTS, SITE, STATIONS } from '../data/master';
import { hoursAgo, loc, pad } from '../data/util';
import { roleCan } from '../permissions';
import { mockScenario } from '../scenario';
import { assertVersion, MockHttpError, paginate, route } from '../router';
import { catRef, char, defectSummary, lineRef, productRef, shiftRef, siteRef } from './serialize';

const find = (ref: string) => {
  const d = defects.find((x) => x.ref === ref);
  if (!d) throw new MockHttpError(404, { detail: 'Defect not found' });
  return d;
};
const open = (d: MDefect) => !['CLOSED', 'REJECTED', 'VERIFIED'].includes(d.status);
const periodHours: Record<string, number> = { '24h': 24, '7d': 168, '30d': 720 };

route('GET', '/defects', ({ query, locale, role }): DefectListResponse => {
  if (!roleCan(role, 'defect.view')) throw new MockHttpError(403, { detail: 'forbidden' });
  const heldLots = new Set(lots.filter((x) => x.status === 'HELD').map((x) => x.code));
  let rows = defects.slice();
  const summary = {
    awaitingTriage: rows.filter((d) => d.status === 'NEW').length,
    criticalOpen: rows.filter((d) => d.severity === 'CRITICAL' && open(d)).length,
    onHeldLots: rows.filter((d) => d.lotCode && heldLots.has(d.lotCode)).length,
    possibleRecurrence: rows.filter((d) => d.recurrence === 'POSSIBLE').length,
  };
  const preset = query.preset;
  if (preset === 'mine') rows = rows.filter((d) => d.status === 'NEW');
  if (preset === 'critical') rows = rows.filter((d) => d.severity === 'CRITICAL' && open(d));
  if (preset === 'inspection') rows = rows.filter((d) => d.source === 'INSPECTION');
  if (preset === 'routine') rows = rows.filter((d) => d.source === 'ROUTINE_OPERATION');
  if (preset === 'recurrence') rows = rows.filter((d) => d.recurrence === 'POSSIBLE' || d.recurrence === 'CONFIRMED');
  if (preset === 'held') rows = rows.filter((d) => d.lotCode && heldLots.has(d.lotCode));
  if (query.severity) rows = rows.filter((d) => d.severity === query.severity);
  if (query.status) rows = rows.filter((d) => d.status === query.status);
  if (query.source) rows = rows.filter((d) => d.source === query.source);
  if (query.category) rows = rows.filter((d) => d.categoryId === query.category);
  if (query.line) rows = rows.filter((d) => d.lineId === query.line);
  if (query.shift) rows = rows.filter((d) => d.shiftId === query.shift);
  if (query.lot) rows = rows.filter((d) => d.lotCode === query.lot);
  if (query.product) rows = rows.filter((d) => d.productId === query.product);
  const ph = query.period ? periodHours[query.period] : undefined;
  if (ph) rows = rows.filter((d) => Date.now() - new Date(d.detectedAt).getTime() <= ph * 3600e3);
  if (query.q) {
    const q = query.q.toLowerCase();
    rows = rows.filter((d) => [d.ref, d.code, d.lotCode ?? '', d.inspectionId ?? '', typeof d.title === 'string' ? d.title : loc(d.title, locale)].some((x) => x.toLowerCase().includes(q)));
  }
  const ord = query.ordering ?? '-detectedAt';
  const desc = ord.startsWith('-');
  const k = ord.replace('-', '');
  const sevW = { CRITICAL: 0, MAJOR: 1, MINOR: 2 };
  rows.sort((a, b) => {
    const va = k === 'severity' ? sevW[a.severity] : k === 'quantity' ? a.quantity : k === 'ref' ? a.ref : k === 'lot' ? a.lotCode ?? '' : k === 'status' ? a.status : a.detectedAt;
    const vb = k === 'severity' ? sevW[b.severity] : k === 'quantity' ? b.quantity : k === 'ref' ? b.ref : k === 'lot' ? b.lotCode ?? '' : k === 'status' ? b.status : b.detectedAt;
    return (va < vb ? -1 : va > vb ? 1 : 0) * (desc ? -1 : 1);
  });
  const p = paginate(rows, Number(query.page ?? 1), 10);
  return { ...p, summary, results: p.results.map((d) => defectSummary(d, locale)) };
});

route('GET', '/defects/export', ({ locale, role }) => {
  if (!roleCan(role, 'defect.export')) throw new MockHttpError(403, { detail: 'forbidden' });
  const head = 'reference,code,title,severity,quantity,status,source,line,lot,detected_at';
  const rows = defects.map((d) => {
    const s = defectSummary(d, locale);
    return [s.ref, s.code, `"${s.title}"`, s.severity, s.quantity, s.status, s.source, s.line.id, s.lot?.code ?? '', s.detectedAt].join(',');
  });
  return { filename: 'defects-mock-export.csv', content: [head, ...rows].join('\n') };
});

route('GET', '/defects/catalogue', ({ locale, role }): DefectCatalogue => {
  // read-only master data: defect.view or defect.report, as the backend (Stage 6.1.1, D4)
  if (!roleCan(role, 'defect.view') && !roleCan(role, 'defect.report')) throw new MockHttpError(403, { detail: 'forbidden' });
  return catalogueFor(locale);
});

const catalogueFor = (locale: string): DefectCatalogue => ({
  // the mock user has one site, Oran, which holds every mock line and shift (decision 36 shape)
  sites: [{ id: SITE.id, name: loc(SITE.name, locale) }],
  codes: DEFECT_CODES.map((c) => ({ code: c.code, title: loc(c.title, locale), defaultSeverity: c.severity, categoryId: c.categoryId, characteristicIds: c.characteristicIds })),
  categories: CATEGORIES.map((c) => ({ id: c.id, name: loc(c.name, locale) })),
  lines: LINES.map((c) => ({ id: c.id, name: loc(c.name, locale), siteId: c.siteId })),
  shifts: SHIFTS.map((c) => ({ id: c.id, name: loc(c.name, locale), siteId: c.siteId, startsAt: c.startsAt, endsAt: c.endsAt })),
  stations: STATIONS,
  partZones: PART_ZONES.map((z) => ({ id: z.id, name: loc(z.name, locale) })),
  policy: { futureDetectionAllowed: false, maxPhotos: 5, maxPhotoMb: 10, criticalAutoHold: true },
});

/**
 * Decisions 35 and 36: GET /defects/shift-at, the mock of the backend rule. Exactly one of `line` or `site`
 * (both: 400 site conflict; neither: 400 site required); an unknown line or site is 404; `at` must parse. The answer
 * lists the site's shifts containing the time in site-local (Africa/Algiers) wall-clock time, earliest start first,
 * and names a shift only when exactly one contains it.
 */
const fieldError = (field: string, code: string) =>
  new MockHttpError(400, { code: 'validation_error', detail: 'Some fields are not valid.', errors: { [field]: [code] } });
const algiersHHMM = (d: Date) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Algiers', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
const contains = (s: { startsAt: string; endsAt: string }, t: string) =>
  s.startsAt < s.endsAt ? s.startsAt <= t && t < s.endsAt : t >= s.startsAt || t < s.endsAt;

route('GET', '/defects/shift-at', ({ query, role }): ShiftAtTime => {
  if (!roleCan(role, 'defect.report')) throw new MockHttpError(403, { detail: 'forbidden' });
  const line = (query.line ?? '').trim();
  const site = (query.site ?? '').trim();
  if (line && site) throw fieldError('site', 'conflict');
  if (!line && !site) throw fieldError('site', 'required');
  const siteId = line ? LINES.find((x) => x.id === line)?.siteId : site === SITE.id ? SITE.id : undefined;
  if (!siteId) throw new MockHttpError(404, { code: 'not_found', detail: 'Not found.' });
  const at = new Date(query.at ?? '');
  if (!query.at || Number.isNaN(at.getTime())) throw fieldError('at', 'invalid');
  const t = algiersHHMM(at);
  const candidates = SHIFTS.filter((s) => s.siteId === siteId && contains(s, t))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .map((s) => s.id);
  return { siteId, shiftId: candidates.length === 1 ? candidates[0]! : null, candidates };
});

route('GET', '/defects/inspection-context', ({ query, locale }): DefectInspectionContext => {
  const ins = inspections.find((i) => i.id === query.inspection);
  if (!ins) throw new MockHttpError(404, { detail: 'Inspection not found' });
  const unit = Number(query.unit);
  const ci = ins.plan.characteristics.findIndex((c) => c.id === query.characteristic);
  const c = ins.plan.characteristics[ci];
  const r = ins.units[unit - 1]?.results[ci];
  if (!c || !r) throw new MockHttpError(404, { detail: 'Result not found' });
  const L = lots.find((x) => x.code === ins.lotCode)!;
  const proposed = DEFECT_CODES.find((d) => d.characteristicIds.includes(c.id) && (L.productId === 'DS-20' || d.characteristicIds.length === 0));
  return {
    inspectionId: ins.id, unit, characteristic: char(c, locale), value: r.value, attribute: r.attribute, lotCode: L.code, site: siteRef(locale),
    line: lineRef(L.lineId, locale), station: ins.station, shift: shiftRef(ins.shiftId, locale), product: productRef(L.productId, locale),
    detectedAt: r.recordedAt ?? new Date().toISOString(), proposedCode: proposed?.code ?? null,
  };
});

route('POST', '/attachments', async ({ file, onUploadProgress }) => {
  if (!file) throw new MockHttpError(400, { detail: 'file required' });
  for (let i = 1; i <= 5; i++) {
    await new Promise((r) => setTimeout(r, 160));
    onUploadProgress?.(i / 5);
  }
  if (mockScenario.get().uploadFailure) throw new MockHttpError(500, { code: 'upload_failed', detail: 'Upload failed (mock scenario)' });
  if (!file.type.startsWith('image/')) throw new MockHttpError(400, { errors: { file: ['type'] } });
  const id = `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  // MOCK: the blob URL stands in for protected server storage
  attachments.set(id, { id, name: file.name, size: file.size, url: URL.createObjectURL(file), uploadedAt: new Date().toISOString(), uploadedBy: '—' });
  return { id };
});

route('POST', '/defects', ({ body, role }): CreateDefectResult => {
  if (!roleCan(role, 'defect.report')) throw new MockHttpError(403, { code: 'forbidden', detail: 'Not allowed to report defects' });
  const b = body as CreateDefectPayload;
  const errors: Record<string, string[]> = {};
  if (!b.code) errors.code = ['required'];
  if (!b.title?.trim()) errors.title = ['required'];
  if (!(b.quantity > 0)) errors.quantity = ['positive'];
  if (new Date(b.detectedAt).getTime() > Date.now() + 60e3) errors.detectedAt = ['future'];
  if (b.attachmentIds.length > 5) errors.attachments = ['max5'];
  if (Object.keys(errors).length) throw new MockHttpError(400, { errors });
  const ref = `DEF-2026-${pad(counters.defect++)}`;
  const L = b.lotCode ? lots.find((x) => x.code === b.lotCode) : null;
  const now = new Date().toISOString();
  const who = PEOPLE[role].name;
  const d: MDefect = {
    ref, code: b.code, title: b.title, description: b.description, severity: b.severity, reportedSeverity: b.severity, quantity: b.quantity, reportedQuantity: b.quantity,
    status: 'NEW', categoryId: null, suggestedCategoryId: b.suggestedCategoryId, source: b.source, lineId: b.lineId, reportedLineId: b.lineId, station: b.station,
    shiftId: b.shiftId, productId: L?.productId ?? 'DS-20', lotCode: b.lotCode, inspectionId: b.inspectionId, unit: b.unit, characteristicId: b.characteristicId,
    detectedAt: b.detectedAt, reportedBy: role, recurrence: 'NOT_ASSESSED', ncrRef: null, zoneId: b.locationZoneId, attachments: b.attachmentIds,
    classification: null, rejection: null, version: 1, updatedAt: now,
    history: [{ id: `${ref}-c`, at: now, actor: who, action: 'DEFECT_REPORTED', detail: ref }],
  };
  b.attachmentIds.forEach((id) => {
    const a = attachments.get(id);
    if (a) a.uploadedBy = who;
  });
  defects.unshift(d);
  // link back into the inspection result
  if (b.inspectionId && b.unit && b.characteristicId) {
    const ins = inspections.find((i) => i.id === b.inspectionId);
    const ci = ins?.plan.characteristics.findIndex((c) => c.id === b.characteristicId) ?? -1;
    const r = ins?.units[b.unit - 1]?.results[ci];
    if (ins && r) {
      r.defectRef = ref;
      ins.audit.push({ id: `${ins.id}-d${ref}`, at: now, actor: who, action: 'DEFECT_LOGGED', detail: ref });
    }
  }
  let lotHeld = false;
  // Blueprint: critical defects place the lot on hold (policy flag returned by the catalogue).
  if (b.severity === 'CRITICAL' && L && L.status !== 'HELD') {
    L.status = 'HELD';
    L.hold = { trigger: 'CRITICAL_DEFECT', sourceRef: ref, reason: { en: `Critical defect ${ref}`, fr: `Défaut critique ${ref}`, ar: `عيب حرج ${ref}` }, heldAt: now, placedBy: 'System · critical-defect policy', responsible: PEOPLE.QUALITY_MANAGER.name };
    L.history.push({ id: `${L.code}-h${ref}`, at: now, action: 'LOT_HELD', actor: 'System', ref });
    L.version++;
    d.history.push({ id: `${ref}-h`, at: now, actor: 'System', action: 'LOT_HELD', detail: L.code });
    lotHeld = true;
  }
  return { reference: ref, status: 'NEW', createdAt: now, lotHeld };
});

function detail(d: MDefect, locale: string, role: UserRole): DefectDetail {
  const s = defectSummary(d, locale);
  const ins = d.inspectionId ? inspections.find((i) => i.id === d.inspectionId) : null;
  const ci = ins && d.characteristicId ? ins.plan.characteristics.findIndex((c) => c.id === d.characteristicId) : -1;
  const r = ins && d.unit && ci >= 0 ? ins.units[d.unit - 1]?.results[ci] : null;
  const zone = PART_ZONES.find((z) => z.id === d.zoneId);
  const ncr = d.ncrRef ? ncrs.get(d.ncrRef) : null;
  const isOpen = !['CLOSED', 'REJECTED', 'VERIFIED'].includes(d.status);
  return {
    ...s,
    description: d.description,
    location: zone ? { zoneId: zone.id, label: loc(zone.name, locale) } : null,
    reported: { severity: d.reportedSeverity, categorySuggested: catRef(d.suggestedCategoryId, locale), line: lineRef(d.reportedLineId, locale), station: d.station, quantity: d.reportedQuantity },
    classification: d.classification
      ? { category: catRef(d.classification.categoryId, locale)!, severity: d.classification.severity, processArea: lineRef(d.classification.processAreaId, locale), note: d.classification.note, by: d.classification.by, at: d.classification.at }
      : null,
    rejection: d.rejection,
    inspectionContext: ins && ci >= 0 && r ? { inspectionId: ins.id, unit: d.unit!, characteristic: char(ins.plan.characteristics[ci]!, locale), value: r.value, attribute: r.attribute } : null,
    evidence: d.attachments.map((id) => attachments.get(id)).filter((a): a is NonNullable<typeof a> => !!a),
    ncr: ncr ? { ref: ncr.ref, status: ncr.status, affectedQuantity: ncr.affectedQuantity, disposition: ncr.disposition, containment: ncr.containment } : d.ncrRef ? { ref: d.ncrRef, status: 'OPEN', affectedQuantity: d.quantity, disposition: null, containment: [] } : null,
    related: {
      inspections: ins ? [{ id: ins.id, outcome: ins.outcome, at: ins.startedAt }] : [],
      defects: defects.filter((x) => x.ref !== d.ref && x.lotCode && x.lotCode === d.lotCode).slice(0, 5).map((x) => defectSummary(x, locale)),
    },
    history: d.history.slice().reverse(),
    version: d.version,
    updatedAt: d.updatedAt,
    allowedActions: {
      canTriage: roleCan(role, 'defect.triage') && isOpen,
      canReject: roleCan(role, 'defect.triage') && d.status === 'NEW',
      canInitiateNcr: false, // NCR initiation unavailable until F6 (decision 7), as the backend sends
      canCorrect: d.status === 'NEW' && d.reportedBy === role,
      canAddEvidence: roleCan(role, 'defect.report') && isOpen,
    },
  };
}

route('GET', '/defects/:ref', ({ params, locale, role }) => {
  if (!roleCan(role, 'defect.view')) throw new MockHttpError(403, { detail: 'forbidden' });
  return detail(find(params.ref!), locale, role);
});

route('POST', '/defects/:ref/triage', ({ params, body, role, locale }) => {
  if (!roleCan(role, 'defect.triage')) throw new MockHttpError(403, { detail: 'Only a Quality Manager can classify.' });
  const d = find(params.ref!);
  const b = body as TriagePayload;
  assertVersion(d.version, b.expectedVersion);
  const now = new Date().toISOString();
  const who = PEOPLE[role].name;
  const before = d.classification ? `${d.classification.severity}/${d.classification.categoryId}` : `${d.reportedSeverity}/—`;
  d.classification = { categoryId: b.categoryId, severity: b.severity, processAreaId: b.processAreaId, note: b.note, by: who, at: now };
  d.categoryId = b.categoryId;
  d.severity = b.severity;
  d.lineId = b.processAreaId;
  d.recurrence = b.recurrence;
  if (d.status === 'NEW') d.status = 'CLASSIFIED';
  d.version++;
  d.updatedAt = now;
  d.history.push({ id: `${d.ref}-t${Date.now()}`, at: now, actor: who, action: 'DEFECT_CLASSIFIED', before, after: `${b.severity}/${b.categoryId}`, reason: b.note || undefined });
  return detail(d, locale, role);
});

route('POST', '/defects/:ref/reject', ({ params, body, role, locale }) => {
  if (!roleCan(role, 'defect.triage')) throw new MockHttpError(403, { detail: 'forbidden' });
  const d = find(params.ref!);
  const b = body as { reason: string; expectedVersion: number };
  assertVersion(d.version, b.expectedVersion);
  if (!b.reason?.trim()) throw new MockHttpError(400, { errors: { reason: ['required'] } });
  const now = new Date().toISOString();
  d.status = 'REJECTED';
  d.rejection = { reason: b.reason, by: PEOPLE[role].name, at: now };
  d.version++;
  d.history.push({ id: `${d.ref}-r${Date.now()}`, at: now, actor: PEOPLE[role].name, action: 'DEFECT_REJECTED', reason: b.reason });
  return detail(d, locale, role);
});

route('POST', '/defects/:ref/ncr', ({ params, body, role, locale }) => {
  if (!roleCan(role, 'ncr.initiate')) throw new MockHttpError(403, { detail: 'NCR initiation is not available (decision 7).' });
  const d = find(params.ref!);
  const b = body as InitiateNcrPayload;
  assertVersion(d.version, b.expectedVersion);
  const ref = `NCR-2026-${pad(counters.ncr++)}`;
  const now = new Date().toISOString();
  ncrs.set(ref, { ref, defectRefs: [d.ref], affectedQuantity: b.affectedQuantity, containment: b.containment ? [b.containment] : [], status: 'OPEN', disposition: null, createdAt: now });
  d.ncrRef = ref;
  if (d.status === 'CLASSIFIED') d.status = 'IN_PROGRESS';
  d.version++;
  d.history.push({ id: `${d.ref}-n${Date.now()}`, at: now, actor: PEOPLE[role].name, action: 'NCR_INITIATED', detail: ref });
  const L = d.lotCode ? lots.find((x) => x.code === d.lotCode) : null;
  if (L && !L.ncrRef) L.ncrRef = ref;
  return detail(d, locale, role);
});

route('POST', '/defects/:ref/attachments', ({ params, body, role, locale }) => {
  const d = find(params.ref!);
  const ids = (body as { attachmentIds: string[] }).attachmentIds;
  if (d.attachments.length + ids.length > 5) throw new MockHttpError(400, { errors: { attachments: ['max5'] } });
  d.attachments.push(...ids);
  d.history.push({ id: `${d.ref}-e${Date.now()}`, at: hoursAgo(0), actor: PEOPLE[role].name, action: 'EVIDENCE_ADDED', detail: `${ids.length}` });
  d.version++;
  return detail(d, locale, role);
});
