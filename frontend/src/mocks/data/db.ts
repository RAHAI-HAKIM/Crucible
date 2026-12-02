/* MOCK BACKEND — in-memory database. Reset on page reload. Illustrative records only. */
import type { ResultValue, TaskPriority, TaskStatus, UnitState } from '@/features/inspections/types';
import type { DefectStatus, Recurrence } from '@/features/defects/types';
import type { DetectionSource, InspectionOutcome, InspectionStage, LotStatus, Severity, UserRole } from '@/types/domain';
import { DEFECT_CODES, LINES, PRODUCTS, SHIFTS } from './master';
import { mockSamplingService, planFor, type MockChar, type MockPlan } from './plans';
import { hoursAgo, hoursAhead, l, pad, rng, todayAt, type L } from './util';

/* ---------------------------------------------------------------- lots */
export interface MLot {
  code: string;
  workOrder: string;
  productId: string;
  lineId: string;
  quantity: number;
  producedAt: string | null;
  status: LotStatus;
  hold: null | { trigger: 'INSPECTION_REJECTED' | 'CRITICAL_DEFECT'; sourceRef: string; reason: L; heldAt: string; placedBy: string; responsible: string };
  release: null | { by: string; at: string; reason: string };
  containment: Array<{ id: string; label: L; done: boolean; by: string | null; at: string | null }>;
  ncrRef: string | null;
  version: number;
  updatedAt: string;
  history: Array<{ id: string; at: string; action: string; actor: string; ref?: string; reason?: string }>;
}

export const WORK_ORDERS = [
  { id: 'WO-2026-3318', lineId: 'L1', productId: 'DS-20', quantity: 2000, openedAt: '2026-11-24T06:00:00Z' },
  { id: 'WO-2026-3317', lineId: 'L1', productId: 'DS-20', quantity: 800, openedAt: '2026-11-17T06:00:00Z' },
  { id: 'WO-2026-3321', lineId: 'L1', productId: 'HSG-12', quantity: 600, openedAt: '2026-11-28T06:00:00Z' },
  { id: 'WO-2026-3309', lineId: 'L2', productId: 'BRK-40', quantity: 1200, openedAt: '2026-11-20T06:00:00Z' },
  { id: 'WO-2026-3312', lineId: 'L3', productId: 'HSG-12', quantity: 900, openedAt: '2026-11-21T06:00:00Z' },
  { id: 'WO-2026-3315', lineId: 'L4', productId: 'BRK-40', quantity: 1500, openedAt: '2026-11-25T06:00:00Z' },
];

const containmentDefault = (done: number, by = 'K. Touati') =>
  [
    l('Lot segregated in quarantine area Q-02', 'Lot isolé en zone de quarantaine Q-02', 'عُزلت الدفعة في منطقة الحجر Q-02'),
    l('Hold label applied to every container', 'Étiquette de blocage apposée sur chaque bac', 'وُضع ملصق الإيقاف على كل حاوية'),
    l('Work-in-progress from the same work order checked', 'En-cours du même ordre de fabrication vérifiés', 'فُحص الإنتاج الجاري من أمر العمل نفسه'),
  ].map((label, i) => ({ id: `cs-${i + 1}`, label, done: i < done, by: i < done ? by : null, at: i < done ? hoursAgo(20 - i * 2) : null }));

const lot = (code: string, wo: string, qty: number, producedH: number | null, status: LotStatus): MLot => {
  const w = WORK_ORDERS.find((x) => x.id === wo)!;
  return {
    code, workOrder: wo, productId: w.productId, lineId: w.lineId, quantity: qty, producedAt: producedH == null ? null : hoursAgo(producedH), status,
    hold: null, release: null, containment: [], ncrRef: null, version: 1, updatedAt: hoursAgo(1),
    history: producedH == null ? [] : [{ id: `${code}-h0`, at: hoursAgo(producedH), action: 'LOT_PRODUCED', actor: 'MES' }],
  };
};

export const lots: MLot[] = [
  lot('LOT-24-1188', 'WO-2026-3318', 500, 2, 'AWAITING'),
  lot('LOT-24-1187', 'WO-2026-3318', 500, 6, 'IN_INSPECTION'),
  lot('LOT-24-1186', 'WO-2026-3318', 500, 24, 'ACCEPTED'),
  lot('LOT-24-1189', 'WO-2026-3318', 500, null, 'IN_PRODUCTION'),
  lot('LOT-24-1163', 'WO-2026-3317', 400, 300, 'CLOSED'),
  lot('LOT-24-1191', 'WO-2026-3321', 300, 3, 'AWAITING'),
  lot('LOT-24-1173', 'WO-2026-3309', 600, 60, 'HELD'),
  lot('LOT-24-1184', 'WO-2026-3309', 600, 8, 'AWAITING'),
  lot('LOT-24-1183', 'WO-2026-3309', 600, 12, 'AWAITING'),
  lot('LOT-24-1180', 'WO-2026-3312', 300, 18, 'HELD'),
  lot('LOT-24-1192', 'WO-2026-3315', 500, 5, 'AWAITING'),
];
{
  const l1173 = lots.find((x) => x.code === 'LOT-24-1173')!;
  l1173.hold = { trigger: 'CRITICAL_DEFECT', sourceRef: 'DEF-2026-0879', reason: l('Critical defect DEF-2026-0879 · crack at fillet radius', 'Défaut critique DEF-2026-0879 · fissure au rayon', 'عيب حرج DEF-2026-0879 · شرخ عند نصف القطر'), heldAt: hoursAgo(26), placedBy: 'System · critical-defect policy', responsible: 'Amel Haddad' };
  l1173.containment = containmentDefault(3);
  l1173.ncrRef = 'NCR-2026-0064';
  l1173.history.push({ id: 'h1173', at: hoursAgo(26), action: 'LOT_HELD', actor: 'System', ref: 'DEF-2026-0879' });
  const l1180 = lots.find((x) => x.code === 'LOT-24-1180')!;
  l1180.hold = { trigger: 'INSPECTION_REJECTED', sourceRef: 'INS-2026-0137', reason: l('Inspection INS-2026-0137 rejected · 3 nonconforming units ≥ Re 2', 'Inspection INS-2026-0137 rejetée · 3 unités non conformes ≥ Re 2', 'رُفض الفحص INS-2026-0137 · 3 وحدات غير مطابقة ≥ Re 2'), heldAt: hoursAgo(7), placedBy: 'System · on signature by R. Ouali', responsible: 'Amel Haddad' };
  l1180.containment = containmentDefault(1, 'R. Ouali');
  l1180.history.push({ id: 'h1180', at: hoursAgo(7), action: 'LOT_HELD', actor: 'System', ref: 'INS-2026-0137' });
}

/* --------------------------------------------------------------- tasks */
export interface MTask {
  id: string;
  lotCode: string;
  workOrder: string;
  lineId: string;
  productId: string;
  stage: InspectionStage;
  status: TaskStatus;
  priority: TaskPriority;
  assignee: UserRole | string | null;
  dueAt: string;
  shiftId: string;
  inspectionId: string | null;
  outcome: 'ACCEPTED' | 'REJECTED' | null;
}

export const tasks: MTask[] = (() => {
  const r = rng(21);
  const fixed: MTask[] = [
    { id: 'TSK-2026-0412', lotCode: 'LOT-24-1187', workOrder: 'WO-2026-3318', lineId: 'L1', productId: 'DS-20', stage: 'FINAL', status: 'IN_PROGRESS', priority: 'HIGH', assignee: 'QUALITY_INSPECTOR', dueAt: todayAt(15), shiftId: 'A', inspectionId: 'INS-2026-0142', outcome: null },
    { id: 'TSK-2026-0413', lotCode: 'LOT-24-1188', workOrder: 'WO-2026-3318', lineId: 'L1', productId: 'DS-20', stage: 'FINAL', status: 'ASSIGNED', priority: 'HIGH', assignee: 'QUALITY_INSPECTOR', dueAt: todayAt(17, 30), shiftId: 'A', inspectionId: null, outcome: null },
    { id: 'TSK-2026-0414', lotCode: 'LOT-24-1184', workOrder: 'WO-2026-3309', lineId: 'L2', productId: 'BRK-40', stage: 'FINAL', status: 'ASSIGNED', priority: 'NORMAL', assignee: 'M. Kaci', dueAt: todayAt(18), shiftId: 'B', inspectionId: null, outcome: null },
    { id: 'TSK-2026-0407', lotCode: 'LOT-24-1183', workOrder: 'WO-2026-3309', lineId: 'L2', productId: 'BRK-40', stage: 'FINAL', status: 'OVERDUE', priority: 'HIGH', assignee: null, dueAt: todayAt(10), shiftId: 'A', inspectionId: null, outcome: null },
    { id: 'TSK-2026-0409', lotCode: 'LOT-24-1180', workOrder: 'WO-2026-3312', lineId: 'L3', productId: 'HSG-12', stage: 'FINAL', status: 'COMPLETED', priority: 'NORMAL', assignee: 'R. Ouali', dueAt: todayAt(8), shiftId: 'C', inspectionId: 'INS-2026-0137', outcome: 'REJECTED' },
    { id: 'TSK-2026-0411', lotCode: 'LOT-24-1192', workOrder: 'WO-2026-3315', lineId: 'L4', productId: 'BRK-40', stage: 'FINAL', status: 'PENDING', priority: 'LOW', assignee: null, dueAt: todayAt(21), shiftId: 'B', inspectionId: null, outcome: null },
    { id: 'TSK-2026-0415', lotCode: 'LOT-24-1191', workOrder: 'WO-2026-3321', lineId: 'L1', productId: 'HSG-12', stage: 'FINAL', status: 'PENDING', priority: 'NORMAL', assignee: null, dueAt: todayAt(7, 0, 1), shiftId: 'C', inspectionId: null, outcome: null },
    { id: 'TSK-2026-0410', lotCode: 'LOT-24-1186', workOrder: 'WO-2026-3318', lineId: 'L1', productId: 'DS-20', stage: 'FINAL', status: 'COMPLETED', priority: 'NORMAL', assignee: 'M. Kaci', dueAt: todayAt(16, 0, -1), shiftId: 'B', inspectionId: 'INS-2026-0139', outcome: 'ACCEPTED' },
  ];
  const statuses: TaskStatus[] = ['ASSIGNED', 'PENDING', 'COMPLETED', 'COMPLETED', 'OVERDUE', 'COMPLETED', 'ASSIGNED'];
  const people = ['M. Kaci', 'R. Ouali', 'QUALITY_INSPECTOR'];
  const extra: MTask[] = Array.from({ length: 18 }, (_, i) => {
    const w = WORK_ORDERS[Math.floor(r() * WORK_ORDERS.length)]!;
    const st = statuses[Math.floor(r() * statuses.length)]!;
    const dueH = st === 'COMPLETED' ? -(6 + i * 3) : st === 'OVERDUE' ? -(2 + i) : 2 + i * 2;
    return {
      id: `TSK-2026-0${406 - i}`, lotCode: `LOT-24-${1179 - i}`, workOrder: w.id, lineId: w.lineId, productId: w.productId,
      stage: r() < 0.7 ? 'FINAL' : 'IN_PROCESS', status: st, priority: r() < 0.2 ? 'HIGH' : r() < 0.85 ? 'NORMAL' : 'LOW',
      assignee: st === 'PENDING' ? null : people[Math.floor(r() * people.length)]!, dueAt: st === 'COMPLETED' ? hoursAgo(-dueH) : hoursAhead(dueH),
      shiftId: SHIFTS[Math.floor(r() * 3)]!.id, inspectionId: st === 'COMPLETED' ? `INS-2026-0${136 - i}` : null,
      outcome: st === 'COMPLETED' ? (r() < 0.85 ? 'ACCEPTED' : 'REJECTED') : null,
    };
  });
  return [...fixed, ...extra];
})();

/* --------------------------------------------------------- inspections */
export interface MResult {
  characteristicId: string;
  value: number | null;
  attribute: 'PASS' | 'FAIL' | null;
  result: ResultValue | null;
  recordedAt?: string;
  recordedBy?: string;
  defectRef?: string | null;
  notMeasuredReason?: string | null;
  corrections: Array<{ at: string; by: string; previous: string; next: string; reason: string }>;
  version: number;
}
export interface MUnit {
  unit: number;
  serial: string | null;
  results: MResult[];
}
export interface MInspection {
  id: string;
  taskId: string | null;
  status: 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  stage: InspectionStage;
  lotCode: string;
  station: string;
  shiftId: string;
  plan: MockPlan;
  inspector: UserRole | string;
  sampling: ReturnType<typeof mockSamplingService> & { lotSize: number; calculatedAt: string; requestId: string };
  units: MUnit[];
  outcome: InspectionOutcome;
  signature: null | { by: string; at: string; decision: 'ACCEPTED' | 'REJECTED' };
  startedAt: string;
  version: number;
  updatedAt: string;
  resume: { unit: number; characteristicId: string };
  audit: Array<{ id: string; at: string; actor: string; action: string; detail?: string; before?: string; after?: string; reason?: string }>;
}

const emptyResult = (c: MockChar): MResult => ({ characteristicId: c.id, value: null, attribute: null, result: null, corrections: [], version: 0 });

export function evaluate(c: MockChar, value: number | null, attribute: 'PASS' | 'FAIL' | null): ResultValue | null {
  if (c.type === 'VARIABLE') {
    if (value == null) return null;
    return (c.lsl != null && value < c.lsl) || (c.usl != null && value > c.usl) ? 'FAIL' : 'PASS';
  }
  return attribute;
}

export function unitState(u: MUnit): UnitState {
  const rs = u.results.map((x) => x.result);
  if (rs.includes('FAIL')) return 'FAIL';
  if (rs.every((x) => x == null)) return 'EMPTY';
  if (rs.some((x) => x == null)) return 'PARTIAL';
  if (rs.includes('NOT_MEASURED')) return 'NOT_MEASURED';
  return 'PASS';
}

export function createInspection(init: {
  id: string; taskId: string | null; lotCode: string; stage: InspectionStage; station: string; shiftId: string; inspector: UserRole | string; startedAt: string;
}): MInspection {
  const L = lots.find((x) => x.code === init.lotCode)!;
  const plan = planFor(L.productId, init.stage)!;
  const s = mockSamplingService(L.quantity, plan.aql);
  return {
    ...init,
    status: 'IN_PROGRESS',
    plan,
    sampling: { ...s, lotSize: L.quantity, calculatedAt: init.startedAt, requestId: `smp-${init.id.slice(-4)}c2` },
    units: Array.from({ length: s.sampleSize }, (_, i) => ({ unit: i + 1, serial: null, results: plan.characteristics.map(emptyResult) })),
    outcome: 'PENDING',
    signature: null,
    version: 1,
    updatedAt: init.startedAt,
    resume: { unit: 1, characteristicId: plan.characteristics[0]!.id },
    audit: [
      { id: `${init.id}-a1`, at: init.startedAt, actor: 'System', action: 'INSPECTION_CREATED', detail: `${plan.id} v${plan.version}` },
      { id: `${init.id}-a2`, at: init.startedAt, actor: 'Sampling service', action: 'SAMPLING_CALCULATED', detail: `n ${s.sampleSize} · Ac ${s.acceptanceNumber} · Re ${s.rejectionNumber}` },
    ],
  };
}

/** MOCK: fill units with plausible values (in-limit except where `failUnits` says). */
export function fillUnits(ins: MInspection, from: number, to: number, seed: number, failUnits: number[] = [], who = 'Samir Benali', startH = 2) {
  const r = rng(seed);
  for (let u = from; u < Math.min(to, ins.units.length); u++) {
    const unit = ins.units[u]!;
    unit.serial = unit.serial ?? `SN-${ins.plan.productId.replace('-', '')}-${118400 + u}`;
    unit.results = ins.plan.characteristics.map((c, ci) => {
      const prev = unit.results[ci]!;
      if (prev.result) return prev;
      const fail = failUnits.includes(u + 1) && ci === 0;
      let value: number | null = null;
      let attribute: 'PASS' | 'FAIL' | null = null;
      if (c.type === 'VARIABLE') {
        const span = (c.usl! - c.lsl!) / 2;
        value = +(c.nominal! + (r() - 0.5) * span * 0.9).toFixed(c.decimals ?? 2);
        if (fail) value = +(c.usl! + span * 0.3).toFixed(c.decimals ?? 2);
      } else attribute = fail ? 'FAIL' : 'PASS';
      return { ...prev, value, attribute, result: evaluate(c, value, attribute), recordedAt: hoursAgo(startH - u * 0.04), recordedBy: who, version: 1 };
    });
  }
}

export const inspections: MInspection[] = [];
{
  // INS-2026-0142 — in progress on LOT-24-1187: 7 units done, unit 3 surface finish failed (DEF-2026-0887)
  const a = createInspection({ id: 'INS-2026-0142', taskId: 'TSK-2026-0412', lotCode: 'LOT-24-1187', stage: 'FINAL', station: 'ST-07', shiftId: 'A', inspector: 'QUALITY_INSPECTOR', startedAt: hoursAgo(2) });
  fillUnits(a, 0, 7, 42);
  const u3 = a.units[2]!.results[2]!;
  Object.assign(u3, { attribute: 'FAIL', result: 'FAIL', defectRef: 'DEF-2026-0887' });
  a.resume = { unit: 8, characteristicId: 'C-01' };
  a.version = 9;
  a.audit.push(
    { id: 'a142-3', at: hoursAgo(1.8), actor: 'Samir Benali', action: 'RESULT_RECORDED', detail: 'Unit 03 · C-03 · FAIL' },
    { id: 'a142-4', at: hoursAgo(1.7), actor: 'Samir Benali', action: 'DEFECT_LOGGED', detail: 'DEF-2026-0887' },
  );
  inspections.push(a);

  // INS-2026-0139 — accepted on LOT-24-1186
  const b = createInspection({ id: 'INS-2026-0139', taskId: 'TSK-2026-0410', lotCode: 'LOT-24-1186', stage: 'FINAL', station: 'ST-06', shiftId: 'B', inspector: 'M. Kaci', startedAt: hoursAgo(24) });
  fillUnits(b, 0, 50, 11, [], 'M. Kaci', 23);
  Object.assign(b, { status: 'COMPLETED', outcome: 'ACCEPTED', signature: { by: 'M. Kaci', at: hoursAgo(21), decision: 'ACCEPTED' } });
  b.audit.push({ id: 'a139-s', at: hoursAgo(21), actor: 'M. Kaci', action: 'SIGNED', detail: 'ACCEPTED' });
  inspections.push(b);

  // INS-2026-0137 — rejected on LOT-24-1180 (held)
  const c = createInspection({ id: 'INS-2026-0137', taskId: 'TSK-2026-0409', lotCode: 'LOT-24-1180', stage: 'FINAL', station: 'HT-02', shiftId: 'C', inspector: 'R. Ouali', startedAt: hoursAgo(9) });
  fillUnits(c, 0, c.units.length, 77, [4, 19, 33], 'R. Ouali', 8.5);
  Object.assign(c, { status: 'COMPLETED', outcome: 'REJECTED', signature: { by: 'R. Ouali', at: hoursAgo(7), decision: 'REJECTED' } });
  c.audit.push({ id: 'a137-s', at: hoursAgo(7), actor: 'R. Ouali', action: 'SIGNED', detail: 'REJECTED' }, { id: 'a137-h', at: hoursAgo(7), actor: 'System', action: 'LOT_HELD', detail: 'LOT-24-1180' });
  inspections.push(c);

  const l1187 = lots.find((x) => x.code === 'LOT-24-1187')!;
  l1187.history.push({ id: 'h1187', at: hoursAgo(2), action: 'INSPECTION_STARTED', actor: 'Samir Benali', ref: 'INS-2026-0142' });
}

/* ------------------------------------------------------------- defects */
export interface MDefect {
  ref: string;
  code: string;
  title: L | string;
  description: string;
  severity: Severity;
  reportedSeverity: Severity;
  quantity: number;
  reportedQuantity: number;
  status: DefectStatus;
  categoryId: string | null;
  suggestedCategoryId: string | null;
  source: DetectionSource;
  lineId: string;
  reportedLineId: string;
  station: string;
  shiftId: string;
  productId: string;
  lotCode: string | null;
  inspectionId: string | null;
  unit: number | null;
  characteristicId: string | null;
  detectedAt: string;
  reportedBy: UserRole | string;
  recurrence: Recurrence;
  ncrRef: string | null;
  zoneId: string | null;
  attachments: string[];
  classification: null | { categoryId: string; severity: Severity; processAreaId: string; note: string; by: string; at: string };
  rejection: null | { reason: string; by: string; at: string };
  version: number;
  updatedAt: string;
  history: MInspection['audit'];
}

export interface MAttachment {
  id: string;
  name: string;
  size: number;
  url: string;
  uploadedAt: string;
  uploadedBy: string;
}
export const attachments = new Map<string, MAttachment>();

/** grayscale technical "photo" placeholders (SVG data URIs) for seeded evidence */
export function samplePhoto(seed: number, label: string): string {
  const r = rng(seed);
  let lines = '';
  for (let i = 0; i < 46; i++) {
    const y = Math.round(r() * 240);
    lines += `<line x1='0' y1='${y}' x2='320' y2='${y + Math.round((r() - 0.5) * 8)}' stroke='rgb(255,255,255)' stroke-opacity='${(0.04 + r() * 0.12).toFixed(2)}' stroke-width='${(1 + r() * 3).toFixed(1)}'/>`;
  }
  const cx = 80 + Math.round(r() * 160);
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 240'><defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#2a2c2e'/><stop offset='.45' stop-color='#8a8d90'/><stop offset='.55' stop-color='#cfd1d2'/><stop offset='1' stop-color='#1d1f21'/></linearGradient></defs><rect width='320' height='240' fill='#111'/><rect y='50' width='320' height='140' fill='url(#g)'/>${lines}<path d='M${cx - 40} 118 q20 -14 40 2 t44 -4' stroke='#0b0b0b' stroke-width='3' fill='none'/><circle cx='${cx}' cy='116' r='34' fill='none' stroke='#ff4a3b' stroke-width='2' stroke-dasharray='5 4'/><text x='10' y='228' fill='#f3f0e8' font-family='monospace' font-size='11'>${label}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const defects: MDefect[] = (() => {
  const r = rng(7);
  const statuses: DefectStatus[] = ['NEW', 'NEW', 'CLASSIFIED', 'IN_PROGRESS', 'IN_PROGRESS', 'PENDING_VERIFICATION', 'CLOSED', 'REJECTED'];
  const people = ['QUALITY_INSPECTOR', 'M. Kaci', 'R. Ouali', 'PRODUCTION_SUPERVISOR'];
  const out: MDefect[] = [];
  for (let i = 0; i < 34; i++) {
    const dc = i === 0 ? DEFECT_CODES[2]! : DEFECT_CODES[Math.floor(r() * DEFECT_CODES.length)]!;
    const sev: Severity = dc.code === 'D-CRK-01' ? 'CRITICAL' : r() < 0.1 ? 'CRITICAL' : r() < 0.55 ? 'MAJOR' : 'MINOR';
    const src: DetectionSource = r() < 0.62 ? 'INSPECTION' : 'ROUTINE_OPERATION';
    const line = LINES[Math.floor(r() * 4)]!.id;
    const product = PRODUCTS[line === 'L1' ? 0 : line === 'L2' ? 1 : Math.floor(r() * 3)]!.id;
    const status = i === 0 ? 'NEW' : statuses[Math.floor(r() * statuses.length)]!;
    const classified = !['NEW', 'REJECTED'].includes(status);
    const ref = `DEF-2026-${pad(887 - i)}`;
    const detectedAt = hoursAgo(1.7 + i * 5.3 + r() * 4);
    const photos = Math.floor(r() * 4);
    const att: string[] = [];
    for (let p = 0; p < photos; p++) {
      const id = `att-${ref}-${p}`;
      attachments.set(id, { id, name: `IMG_${2000 + i * 7 + p}.jpg`, size: 1.2e6 + r() * 2e6, url: samplePhoto(i * 13 + p, `${ref} · ${p + 1}`), uploadedAt: detectedAt, uploadedBy: 'Samir Benali' });
      att.push(id);
    }
    const reporter = people[Math.floor(r() * people.length)]!;
    out.push({
      ref, code: dc.code, title: dc.title, description: '', severity: sev, reportedSeverity: sev,
      quantity: 1 + Math.floor(r() * (sev === 'MINOR' ? 10 : 3)), reportedQuantity: 0,
      status, categoryId: classified ? dc.categoryId : null, suggestedCategoryId: null, source: src,
      lineId: line, reportedLineId: line, station: `ST-0${1 + Math.floor(r() * 8)}`, shiftId: SHIFTS[Math.floor(r() * 3)]!.id, productId: product,
      lotCode: `LOT-24-${1186 - Math.floor(i / 2.4)}`, inspectionId: src === 'INSPECTION' ? `INS-2026-0${141 - Math.floor(i / 1.5)}` : null,
      unit: null, characteristicId: null, detectedAt, reportedBy: reporter,
      recurrence: classified ? (r() < 0.25 ? 'POSSIBLE' : r() < 0.1 ? 'CONFIRMED' : 'NONE') : 'NOT_ASSESSED',
      ncrRef: classified && r() < 0.25 ? `NCR-2026-00${40 + i}` : null, zoneId: null, attachments: att,
      classification: classified ? { categoryId: dc.categoryId, severity: sev, processAreaId: line, note: '', by: 'Amel Haddad', at: hoursAgo(1 + i * 5) } : null,
      rejection: status === 'REJECTED' ? { reason: 'Not a defect: cosmetic mark within visual standard VS-04.', by: 'Amel Haddad', at: hoursAgo(i * 5) } : null,
      version: 2, updatedAt: detectedAt,
      history: [{ id: `${ref}-c`, at: detectedAt, actor: 'Samir Benali', action: 'DEFECT_REPORTED', detail: ref }],
    });
    const last = out[out.length - 1]!;
    last.reportedQuantity = last.quantity;
    if (classified) last.history.push({ id: `${ref}-k`, at: last.classification!.at, actor: 'Amel Haddad', action: 'DEFECT_CLASSIFIED' });
    if (last.rejection) last.history.push({ id: `${ref}-r`, at: last.rejection.at, actor: 'Amel Haddad', action: 'DEFECT_REJECTED', reason: last.rejection.reason });
  }
  // DEF-2026-0887: from INS-2026-0142 unit 03 surface finish
  Object.assign(out[0]!, {
    lotCode: 'LOT-24-1187', lineId: 'L1', reportedLineId: 'L1', productId: 'DS-20', source: 'INSPECTION', inspectionId: 'INS-2026-0142',
    unit: 3, characteristicId: 'C-03', severity: 'MINOR', reportedSeverity: 'MINOR', station: 'ST-07', shiftId: 'A', quantity: 1, reportedQuantity: 1, reportedBy: 'QUALITY_INSPECTOR',
    description: 'Fine scratch along the bearing journal, about 6 mm long.', zoneId: 'Z2',
  });
  // DEF-2026-0879: critical, held lot
  const crit = out.find((d) => d.severity === 'CRITICAL' && d.ref !== 'DEF-2026-0887') ?? out[8]!;
  const crk = DEFECT_CODES.find((x) => x.code === 'D-CRK-01')!;
  Object.assign(crit, {
    ref: 'DEF-2026-0879', code: 'D-CRK-01', title: crk.title, severity: 'CRITICAL', reportedSeverity: 'CRITICAL', lotCode: 'LOT-24-1173', lineId: 'L2', reportedLineId: 'L2',
    productId: 'BRK-40', status: 'IN_PROGRESS', ncrRef: 'NCR-2026-0064', categoryId: 'dim', detectedAt: hoursAgo(26),
    classification: { categoryId: 'dim', severity: 'CRITICAL', processAreaId: 'L2', note: 'Confirmed under dye penetrant.', by: 'Amel Haddad', at: hoursAgo(25) },
  });
  return out;
})();

export const ncrs = new Map<string, { ref: string; defectRefs: string[]; affectedQuantity: number; containment: string[]; status: string; disposition: string | null; createdAt: string }>([
  ['NCR-2026-0064', { ref: 'NCR-2026-0064', defectRefs: ['DEF-2026-0879'], affectedQuantity: 600, containment: ['Lot segregated in quarantine area Q-02'], status: 'OPEN', disposition: 'REWORK', createdAt: hoursAgo(24) }],
]);

export const counters = { defect: 888, inspection: 143, ncr: 65 };
