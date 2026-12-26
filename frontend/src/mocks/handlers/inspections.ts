/* MOCK BACKEND — F4 inspection endpoints. */
import type {
  Eligibility, InspectionTask, LotOption, Recommendation, ResultEntry, SaveResultPayload, SignPayload, ScheduleFilters, SignResult, StartContext, TaskListResponse, TaskStatus,
} from '@/features/inspections/types';
import type { CreateInspectionPayload } from '@/features/inspections/types';
import type { InspectionStage } from '@/types/domain';
import { counters, createInspection, evaluate, fillUnits, inspections, lots, tasks, unitState, WORK_ORDERS, type MInspection } from '../data/db';
import { LINES, PEOPLE, SHIFTS, STATIONS } from '../data/master';
import { planFor } from '../data/plans';
import { hoursAgo, loc, pad } from '../data/util';
import { roleCan } from '../permissions';
import { assertVersion, MockHttpError, paginate, route } from '../router';
import { inspection, lineRef, person, personName, productRef, shiftRef, siteRef, units } from './serialize';

const find = (id: string): MInspection => {
  const x = inspections.find((i) => i.id === id);
  if (!x) throw new MockHttpError(404, { detail: 'Inspection not found' });
  return x;
};
const guard = (role: Parameters<typeof roleCan>[0], action: string) => {
  if (!roleCan(role, action)) throw new MockHttpError(403, { code: 'forbidden', detail: 'Not allowed for this role' });
};

route('GET', '/inspection-tasks', ({ query, locale, role }): TaskListResponse => {
  guard(role, 'inspection.view');
  const me = role;
  let rows = tasks.slice();
  const counts = { ALL: rows.length } as Record<TaskStatus | 'ALL', number>;
  (['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'OVERDUE', 'COMPLETED'] as TaskStatus[]).forEach((s) => (counts[s] = rows.filter((t) => t.status === s).length));
  if (query.status) rows = rows.filter((t) => t.status === query.status);
  if (query.line) rows = rows.filter((t) => t.lineId === query.line);
  if (query.priority) rows = rows.filter((t) => t.priority === query.priority);
  if (query.shift) rows = rows.filter((t) => t.shiftId === query.shift);
  if (query.mine === 'true') rows = rows.filter((t) => t.assignee === me);
  if (query.q) {
    const q = query.q.toLowerCase();
    rows = rows.filter((t) => [t.id, t.lotCode, t.workOrder, t.inspectionId ?? ''].some((x) => x.toLowerCase().includes(q)));
  }
  const ord = query.ordering ?? 'dueAt';
  const desc = ord.startsWith('-');
  const key = ord.replace('-', '');
  const prio = { HIGH: 0, NORMAL: 1, LOW: 2 };
  rows.sort((a, b) => {
    const va = key === 'priority' ? prio[a.priority] : key === 'status' ? a.status : key === 'lot' ? a.lotCode : a.dueAt;
    const vb = key === 'priority' ? prio[b.priority] : key === 'status' ? b.status : key === 'lot' ? b.lotCode : b.dueAt;
    return (va < vb ? -1 : va > vb ? 1 : 0) * (desc ? -1 : 1);
  });
  const page = Number(query.page ?? 1);
  const p = paginate(rows, page, 10);
  return {
    ...p,
    counts,
    results: p.results.map(
      (t): InspectionTask => ({
        id: t.id, site: siteRef(locale), lotCode: t.lotCode, workOrder: t.workOrder, line: lineRef(t.lineId, locale), product: productRef(t.productId, locale),
        stage: t.stage, status: t.status, priority: t.priority, assignee: t.assignee ? person(t.assignee, locale) : null, dueAt: t.dueAt,
        shift: shiftRef(t.shiftId, locale), inspectionId: t.inspectionId, outcome: t.outcome,
      }),
    ),
  };
});

route('GET', '/inspection-tasks/:id', ({ params, locale }): InspectionTask => {
  const t = tasks.find((x) => x.id === params.id);
  if (!t) throw new MockHttpError(404, { detail: 'Task not found' });
  return {
    id: t.id, site: siteRef(locale), lotCode: t.lotCode, workOrder: t.workOrder, line: lineRef(t.lineId, locale), product: productRef(t.productId, locale),
    stage: t.stage, status: t.status, priority: t.priority, assignee: t.assignee ? person(t.assignee, locale) : null, dueAt: t.dueAt,
    shift: shiftRef(t.shiftId, locale), inspectionId: t.inspectionId, outcome: t.outcome,
  };
});

route('GET', '/inspections/schedule-filters', ({ locale }): ScheduleFilters => ({
  lines: LINES.map((x) => ({ id: x.id, name: loc(x.name, locale) })),
  shifts: SHIFTS.map((x) => ({ id: x.id, name: loc(x.name, locale) })),
}));

route('GET', '/inspections/start-context', ({ locale }): StartContext => ({
  lines: LINES.map((x) => ({ id: x.id, name: loc(x.name, locale) })),
  shifts: SHIFTS.map((x) => ({ id: x.id, name: loc(x.name, locale) })),
  stages: ['INCOMING', 'IN_PROCESS', 'FINAL'],
  workOrders: WORK_ORDERS.map((w) => ({ id: w.id, lineId: w.lineId, product: productRef(w.productId, locale), quantity: w.quantity, openedAt: w.openedAt })),
  stations: STATIONS,
}));

route('GET', '/lots', ({ query }): LotOption[] =>
  lots
    .filter((x) => !query.workOrder || x.workOrder === query.workOrder)
    .map((x) => ({ code: x.code, workOrder: x.workOrder, quantity: x.quantity, producedAt: x.producedAt, status: x.status })),
);

route('GET', '/lots/:code/eligibility', ({ params, query }): Eligibility => {
  const L = lots.find((x) => x.code === params.code);
  if (!L) throw new MockHttpError(404, { detail: 'Lot not found' });
  const stage = (query.stage ?? 'FINAL') as InspectionStage;
  const p = planFor(L.productId, stage);
  const plan = p ? { id: p.id, version: p.version, approvedBy: p.approvedBy, approvedAt: p.approvedAt, characteristicsCount: p.characteristics.length, aql: p.aql, inspectionLevel: p.inspectionLevel } : null;
  const no = (reason: Eligibility['reason'], related: string | null = null): Eligibility => ({ eligible: false, reason, relatedInspectionId: related, plan });
  if (L.status === 'HELD') return no('LOT_HELD');
  if (L.status === 'CLOSED') return no('LOT_CLOSED');
  if (L.status === 'IN_PRODUCTION') return no('LOT_NOT_COMPLETE');
  const existing = inspections.find((i) => i.lotCode === L.code && i.stage === stage);
  if (existing) return no(existing.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'ALREADY_INSPECTED', existing.id);
  if (!plan) return no('NO_APPROVED_PLAN');
  return { eligible: true, reason: null, relatedInspectionId: null, plan };
});

route('POST', '/inspections', ({ body, role }) => {
  guard(role, 'inspection.execute');
  const b = body as CreateInspectionPayload;
  const L = lots.find((x) => x.code === b.lotCode);
  if (!L) throw new MockHttpError(400, { errors: { lotCode: ['Unknown lot'] } });
  if (L.status === 'HELD') throw new MockHttpError(409, { code: 'lot_held', detail: 'Lot on hold' });
  const dup = inspections.find((i) => i.lotCode === b.lotCode && i.stage === b.stage);
  if (dup) throw new MockHttpError(409, { code: 'duplicate_inspection', detail: dup.id, inspectionId: dup.id });
  const id = `INS-2026-${pad(counters.inspection++)}`;
  const ins = createInspection({ id, taskId: b.taskId, lotCode: b.lotCode, stage: b.stage, station: b.station, shiftId: b.shiftId, inspector: role, startedAt: new Date().toISOString() });
  inspections.unshift(ins);
  L.status = 'IN_INSPECTION';
  L.history.push({ id: `${id}-start`, at: ins.startedAt, action: 'INSPECTION_STARTED', actor: PEOPLE[role].name, ref: id });
  const t = tasks.find((x) => x.id === b.taskId);
  if (t) Object.assign(t, { status: 'IN_PROGRESS', inspectionId: id, assignee: t.assignee ?? role });
  return { id };
});

route('GET', '/inspections/:id', ({ params, locale, role }) => {
  guard(role, 'inspection.view');
  return inspection(find(params.id!), locale, role);
});

route('GET', '/inspections/:id/results', ({ params, locale }) => {
  const ins = find(params.id!);
  return { inspectionId: ins.id, characteristics: inspection(ins, locale, 'QUALITY_MANAGER').characteristics, units: units(ins) };
});

route('PUT', '/inspections/:id/results', ({ params, body, role }) => {
  guard(role, 'inspection.execute');
  const ins = find(params.id!);
  if (ins.status !== 'IN_PROGRESS') throw new MockHttpError(409, { code: 'inspection_signed', detail: 'Inspection already signed' });
  const L = lots.find((x) => x.code === ins.lotCode)!;
  if (L.status === 'HELD') throw new MockHttpError(409, { code: 'lot_held', detail: 'Lot placed on hold' });
  const b = body as SaveResultPayload;
  const u = ins.units[b.unit - 1];
  const ci = ins.plan.characteristics.findIndex((c) => c.id === b.characteristicId);
  if (!u || ci < 0) throw new MockHttpError(400, { detail: 'Unknown unit or characteristic' });
  const c = ins.plan.characteristics[ci]!;
  const cur = u.results[ci]!;
  assertVersion(cur.version, b.expectedVersion);
  if (cur.result && !b.correctionReason) throw new MockHttpError(409, { code: 'already_recorded', detail: 'Result already recorded; a correction reason is required.' });
  if (c.type === 'VARIABLE' && b.value != null && c.decimals != null) {
    const dec = (String(b.value).split('.')[1] ?? '').length;
    if (dec > c.decimals) throw new MockHttpError(400, { errors: { value: [`max_decimals:${c.decimals}`] } });
  }
  const who = PEOPLE[role].name;
  const now = new Date().toISOString();
  const fmt = (e: ResultEntry | typeof cur) => (e.result === 'NOT_MEASURED' ? 'NOT_MEASURED' : c.type === 'VARIABLE' ? String(e.value) : String(e.attribute));
  const next: ResultEntry = b.notMeasuredReason
    ? { ...cur, value: null, attribute: null, result: 'NOT_MEASURED', notMeasuredReason: b.notMeasuredReason }
    : { ...cur, value: b.value ?? null, attribute: b.attribute ?? null, result: evaluate(c, b.value ?? null, b.attribute ?? null), notMeasuredReason: null };
  if (cur.result && b.correctionReason) {
    next.corrections = [...cur.corrections, { at: now, by: who, previous: fmt(cur), next: fmt(next), reason: b.correctionReason }];
    ins.audit.push({ id: `${ins.id}-c${Date.now()}`, at: now, actor: who, action: 'RESULT_CORRECTED', detail: `Unit ${pad(b.unit, 2)} · ${c.code}`, before: fmt(cur), after: fmt(next), reason: b.correctionReason });
  } else {
    ins.audit.push({ id: `${ins.id}-r${Date.now()}`, at: now, actor: who, action: 'RESULT_RECORDED', detail: `Unit ${pad(b.unit, 2)} · ${c.code} · ${fmt(next)}` });
  }
  next.recordedAt = now;
  next.recordedBy = who;
  next.version = cur.version + 1;
  u.results[ci] = next;
  ins.version++;
  ins.updatedAt = now;
  const nextChar = ins.plan.characteristics[ci + 1];
  ins.resume = nextChar ? { unit: b.unit, characteristicId: nextChar.id } : { unit: Math.min(b.unit + 1, ins.units.length), characteristicId: ins.plan.characteristics[0]!.id };
  return { entry: next, unitState: unitState(u), version: ins.version };
});

route('POST', '/inspections/:id/units/:unit/serial', ({ params, body }) => {
  const ins = find(params.id!);
  const serial = String((body as { serial: string }).serial).trim();
  const dup = ins.units.find((u) => u.serial === serial);
  if (dup) throw new MockHttpError(409, { code: 'duplicate_serial', detail: `Already assigned to unit ${dup.unit}`, unit: dup.unit });
  ins.units[Number(params.unit) - 1]!.serial = serial;
  return { unit: Number(params.unit), serial };
});

route('GET', '/inspections/:id/recommendation', ({ params, locale }): Recommendation => {
  const ins = find(params.id!);
  const states = ins.units.map(unitState);
  const nonconforming = states.filter((s) => s === 'FAIL').length;
  const incomplete = states.filter((s) => s === 'EMPTY' || s === 'PARTIAL').length;
  const s = ins.sampling;
  return {
    status: incomplete > 0 ? 'NOT_AVAILABLE' : nonconforming >= s.rejectionNumber ? 'REJECT' : 'ACCEPT',
    nonconformingUnits: nonconforming,
    acceptanceNumber: s.acceptanceNumber,
    rejectionNumber: s.rejectionNumber,
    incompleteUnits: incomplete,
    failedUnits: ins.units
      .filter((u) => unitState(u) === 'FAIL')
      .map((u) => ({
        unit: u.unit,
        characteristics: u.results
          .map((r, i) => ({ r, c: ins.plan.characteristics[i]! }))
          .filter((x) => x.r.result === 'FAIL')
          .map((x) => ({ id: x.c.id, code: x.c.code, name: loc(x.c.name, locale), defectRef: x.r.defectRef ?? null })),
      })),
    computedAt: new Date().toISOString(),
  };
});

const pinAttempts = new Map<string, number>();
const MOCK_PIN = '2468';
route('POST', '/inspections/:id/sign', ({ params, body, role }): SignResult => {
  guard(role, 'inspection.sign');
  const ins = find(params.id!);
  const b = body as SignPayload;
  assertVersion(ins.version, b.expectedVersion);
  if (ins.status !== 'IN_PROGRESS') throw new MockHttpError(409, { code: 'inspection_signed', detail: 'Already signed' });
  const key = `${ins.id}:${role}`;
  const used = pinAttempts.get(key) ?? 0;
  if (used >= 3) throw new MockHttpError(423, { code: 'pin_locked', attemptsRemaining: 0, locked: true });
  if (b.pin !== MOCK_PIN) {
    pinAttempts.set(key, used + 1);
    const left = 3 - used - 1;
    throw new MockHttpError(left <= 0 ? 423 : 422, { code: left <= 0 ? 'pin_locked' : 'pin_invalid', attemptsRemaining: left, locked: left <= 0 });
  }
  const states = ins.units.map(unitState);
  if (states.some((s) => s === 'EMPTY' || s === 'PARTIAL')) throw new MockHttpError(409, { code: 'incomplete', detail: 'Results incomplete' });
  // as the backend (decision 18): deciding against the proposal is for the QM only, with a reason
  const proposed = states.filter((s) => s === 'FAIL').length >= ins.sampling.rejectionNumber ? 'REJECTED' : 'ACCEPTED';
  if (b.decision !== proposed) {
    if (!roleCan(role, 'inspection.override')) throw new MockHttpError(403, { code: 'override_not_allowed', detail: 'Only a quality manager may decide against the proposal.' });
    if (!b.overrideReason?.trim()) throw new MockHttpError(400, { code: 'validation_error', detail: 'Invalid input.', errors: { overrideReason: ['required'] } });
  }
  const now = new Date().toISOString();
  const who = PEOPLE[role].name;
  ins.status = 'COMPLETED';
  ins.outcome = b.decision;
  ins.signature = { by: role, at: now, decision: b.decision };
  ins.version++;
  ins.audit.push({ id: `${ins.id}-sig`, at: now, actor: who, action: 'SIGNED', detail: b.decision });
  const L = lots.find((x) => x.code === ins.lotCode)!;
  const t = tasks.find((x) => x.id === ins.taskId);
  if (t) Object.assign(t, { status: 'COMPLETED', outcome: b.decision });
  if (b.decision === 'REJECTED') {
    const nc = states.filter((s) => s === 'FAIL').length;
    L.status = 'HELD';
    L.hold = {
      trigger: 'INSPECTION_REJECTED', sourceRef: ins.id, heldAt: now, placedBy: `System · on signature by ${who}`, responsible: PEOPLE.QUALITY_MANAGER.name,
      reason: { en: `${nc} nonconforming units ≥ Re ${ins.sampling.rejectionNumber} · AQL ${ins.plan.aql}`, fr: `${nc} unités non conformes ≥ Re ${ins.sampling.rejectionNumber} · NQA ${ins.plan.aql}`, ar: `${nc} وحدات غير مطابقة ≥ Re ${ins.sampling.rejectionNumber} · AQL ${ins.plan.aql}` },
    };
    L.containment = [
      { id: 'cs-1', label: { en: 'Lot segregated in quarantine area Q-02', fr: 'Lot isolé en zone de quarantaine Q-02', ar: 'عُزلت الدفعة في منطقة الحجر Q-02' }, done: false, by: null, at: null },
      { id: 'cs-2', label: { en: 'Hold label applied to every container', fr: 'Étiquette de blocage apposée sur chaque bac', ar: 'وُضع ملصق الإيقاف على كل حاوية' }, done: false, by: null, at: null },
      { id: 'cs-3', label: { en: 'Work-in-progress from the same work order checked', fr: 'En-cours du même OF vérifiés', ar: 'فُحص الإنتاج الجاري من أمر العمل نفسه' }, done: false, by: null, at: null },
    ];
    L.history.push({ id: `${ins.id}-held`, at: now, action: 'LOT_HELD', actor: 'System', ref: ins.id });
    ins.audit.push({ id: `${ins.id}-held`, at: now, actor: 'System', action: 'LOT_HELD', detail: L.code });
  } else {
    L.status = 'ACCEPTED';
    L.history.push({ id: `${ins.id}-acc`, at: now, action: 'LOT_ACCEPTED', actor: who, ref: ins.id });
  }
  L.version++;
  return { outcome: b.decision, signedAt: now, lotStatus: L.status, lotHeld: L.status === 'HELD' };
});

route('GET', '/inspections/:id/audit', ({ params }) => find(params.id!).audit.slice().reverse());

/** MOCK-ONLY developer shortcut: complete the remaining units so review and signing can be demonstrated. */
route('POST', '/__mock/inspections/:id/fill', ({ params, body }) => {
  const ins = find(params.id!);
  const failUnit = (body as { failUnit?: number } | undefined)?.failUnit;
  fillUnits(ins, 0, ins.units.length, 99, failUnit ? [failUnit] : [], personName('QUALITY_INSPECTOR'), 0.5);
  ins.version++;
  ins.resume = { unit: ins.units.length, characteristicId: ins.plan.characteristics[0]!.id };
  ins.audit.push({ id: `${ins.id}-fill${Date.now()}`, at: hoursAgo(0), actor: 'Mock', action: 'MOCK_FILL', detail: 'Remaining units filled by the mock backend' });
  return { ok: true };
});
