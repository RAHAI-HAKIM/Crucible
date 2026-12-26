/*
 * MOCK BACKEND — F9 metrics endpoints.
 * The real formulas live in the backend metrics service and are still to be
 * confirmed (blueprint §15). These numbers are deterministic illustrations only.
 */
import type {
  ActivityItem, AttentionResponse, FilterOptions, CapaStatusResponse, DrilldownResponse, DrillRecord, Kpi, KpiId, KpiResponse, ParetoResponse, RecentInspection, TrendGranularity, TrendResponse,
} from '@/features/dashboard/types';
import { defects, inspections, lots } from '../data/db';
import { CATEGORIES, LINES, PRODUCTS, SHIFTS, SITES } from '../data/master';
import { hash, hoursAgo, loc, rng } from '../data/util';
import { roleCan } from '../permissions';
import { mockScenario } from '../scenario';
import { MockHttpError, route } from '../router';
import { lineRef, personName, productRef } from './serialize';

const scopeKey = (q: Record<string, string>) => [q.site, q.line, q.product, q.shift, q.period].join('|');
const scale = (q: Record<string, string>) => (q.line ? 0.35 : 1) * (q.product ? 0.45 : 1) * (q.shift ? 0.4 : 1) * ({ today: 0.15, yesterday: 0.15, '30d': 4, month: 1.6 }[q.period ?? '7d'] ?? 1);
const mode = () => mockScenario.get().dashboard;
const guard = (role: Parameters<typeof roleCan>[0]) => {
  if (!roleCan(role, 'dashboard.view')) throw new MockHttpError(403, { detail: 'forbidden' });
};

function kpis(q: Record<string, string>): Kpi[] {
  const r = rng(hash(scopeKey(q)));
  const sc = scale(q);
  const thin = mode() === 'insufficient' || sc < 0.06;
  const none = mode() === 'empty';
  const held = lots.filter((x) => x.status === 'HELD' && (!q.line || x.lineId === q.line)).length;
  const def = (endpoint: string, basis: string | null = null) => ({ endpoint, formulaConfirmed: false, basis });
  const base = (id: KpiId, value: number | null, previous: number | null, unit: Kpi['unit'], improvement: Kpi['improvement'], extra: Partial<Kpi> = {}): Kpi => ({
    id, status: none ? 'NO_DATA' : thin && unit === 'percent' ? 'INSUFFICIENT_DATA' : 'OK',
    value: none || (thin && unit === 'percent') ? null : value, previous, delta: value != null && previous != null ? +(value - previous).toFixed(2) : null,
    unit, improvement, definition: def(`/metrics/kpis?kpi=${id}`), sampleBase: null, ...extra,
  });
  const dr = q.line || q.product || q.shift ? +(1.1 + r() * 1.6).toFixed(2) : 1.69;
  const inspected = Math.round(7400 * sc);
  return [
    base('defect_rate', dr, dr + (r() < 0.6 ? 0.46 : -0.3), 'percent', 'down', { sampleBase: inspected, definition: def('/metrics/kpis?kpi=defect_rate', 'nonconforming units / units inspected') }),
    base('first_pass_yield', +(96.2 + r() * 2.4).toFixed(1), 95.9, 'percent', 'up', { sampleBase: Math.round(310 * sc) }),
    base('open_ncrs', Math.max(0, Math.round(15 * Math.min(1, sc + 0.3))), 17, 'count', 'down', { breakdown: { critical: Math.min(3, held + 1) } }),
    base('capa_on_time', 81, 77, 'percent', 'up', { breakdown: {} }),
    base('inspections_today', inspections.length + 24, null, 'count', null, { breakdown: { completed: 19, inProgress: inspections.filter((i) => i.status === 'IN_PROGRESS').length + 4, planned: 3 } }),
    base('held_lots', held, null, 'count', 'down', { breakdown: { oldestHours: 26 } }),
    base('overdue_actions', 6, 4, 'count', 'down', { breakdown: { overdueVsPrevious: 2 } }),
  ];
}

route('GET', '/metrics/kpis', ({ query, role }): KpiResponse => {
  guard(role);
  const days = { today: 1, yesterday: 1, '7d': 7, '30d': 30, month: new Date().getDate() }[query.period ?? '7d'] ?? 7;
  return { period: { from: hoursAgo(days * 24), to: new Date().toISOString() }, generatedAt: new Date().toISOString(), kpis: kpis(query) };
});

route('GET', '/metrics/defect-pareto', ({ query, locale, role }): ParetoResponse => {
  guard(role);
  if (mode() === 'empty') return { status: 'NO_DATA', total: 0, categories: [], referenceLine: 80 };
  const r = rng(hash(`p${scopeKey(query)}`));
  const sc = scale(query);
  const counts = [42, 34, 19, 17, 7, 7, 5, 3, 4].map((v) => Math.max(0, Math.round(v * sc * (0.75 + r() * 0.5))));
  const total = counts.reduce((a, b) => a + b, 0);
  if (mode() === 'insufficient' || total < 8) return { status: 'INSUFFICIENT_DATA', total, categories: [], referenceLine: 80 };
  const sorted = CATEGORIES.map((c, i) => ({ c, n: counts[i]! })).sort((a, b) => (a.c.id === 'oth' ? 1 : b.c.id === 'oth' ? -1 : b.n - a.n));
  let cum = 0;
  return {
    status: 'OK', total, referenceLine: 80,
    categories: sorted.map(({ c, n }) => {
      cum += n;
      return { id: c.id, label: loc(c.name, locale), count: n, share: +((n / total) * 100).toFixed(1), cumulative: +((cum / total) * 100).toFixed(1) };
    }),
  };
});

route('GET', '/metrics/defect-trend', ({ query, role }): TrendResponse => {
  guard(role);
  const g = (query.granularity ?? 'day') as TrendGranularity;
  if (mode() === 'empty') return { status: 'NO_DATA', granularity: g, points: [] };
  if (mode() === 'insufficient') return { status: 'INSUFFICIENT_DATA', granularity: g, points: [] };
  const r = rng(hash(`t${g}${scopeKey(query)}`));
  const n = g === 'day' ? 30 : g === 'week' ? 12 : 12;
  const stepH = g === 'day' ? 24 : g === 'week' ? 168 : 730;
  const mult = (g === 'day' ? 1 : g === 'week' ? 7 : 30) * Math.max(0.2, scale({ ...query, period: '7d' }));
  return {
    status: 'OK', granularity: g,
    points: Array.from({ length: n }, (_, i) => {
      const defects = Math.round((8 + r() * 8) * mult);
      return { bucketStart: hoursAgo((n - 1 - i) * stepH), defects, previousDefects: Math.round((8 + r() * 8) * mult), defectRate: +(1.2 + r() * 1.3).toFixed(2) };
    }),
  };
});

route('GET', '/metrics/attention', ({ locale, query }): AttentionResponse => ({
  heldLots: lots
    .filter((x) => x.status === 'HELD' && x.hold && (!query.line || x.lineId === query.line))
    .map((x) => ({ code: x.code, product: productRef(x.productId, locale).name, line: lineRef(x.lineId, locale).name, reason: loc(x.hold!.reason, locale), heldAt: x.hold!.heldAt })),
  criticalDefects: defects
    .filter((d) => d.severity === 'CRITICAL' && !['CLOSED', 'REJECTED'].includes(d.status))
    .slice(0, 4)
    .map((d) => ({ ref: d.ref, title: typeof d.title === 'string' ? d.title : loc(d.title, locale), lotCode: d.lotCode, detectedAt: d.detectedAt })),
}));

route('GET', '/metrics/capa-status', (): CapaStatusResponse =>
  mode() === 'empty' ? { status: 'NO_DATA', open: null, dueSoon: null, overdue: null, completedOnTime: null } : { status: 'OK', open: 18, dueSoon: 5, overdue: 6, completedOnTime: 23 },
);

route('GET', '/metrics/recent-inspections', (): RecentInspection[] => {
  const real = inspections.map((i) => {
    const L = lots.find((x) => x.code === i.lotCode)!;
    return { id: i.id, lotCode: i.lotCode, line: L.lineId, inspector: personName(i.inspector), outcome: i.outcome, at: i.signature?.at ?? i.startedAt };
  });
  return real.sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 6);
});

route('GET', '/metrics/activity', ({ locale, query }): ActivityItem[] => {
  // like the API, `site` narrows the feed; every mock record is on the first site (decision 36)
  if (query.site && query.site !== SITES[0]!.id) return [];
  const t = (en: string, fr: string, ar: string) => loc({ en, fr, ar }, locale);
  return [
    { id: 'a1', kind: 'hold', ref: 'LOT-24-1180', at: hoursAgo(7), text: t('LOT-24-1180 placed on hold on signature by R. Ouali', 'LOT-24-1180 bloqué à la signature de R. Ouali', 'أوقفت LOT-24-1180 عند توقيع R. Ouali') },
    { id: 'a2', kind: 'accepted', ref: 'INS-2026-0139', at: hoursAgo(21), text: t('INS-2026-0139 accepted and signed', 'INS-2026-0139 acceptée et signée', 'قُبل INS-2026-0139 ووُقّع') },
    { id: 'a3', kind: 'evidence', ref: 'CA-0311', at: hoursAgo(3), text: t('CA-0311 evidence uploaded by Y. Kaci', 'Preuve CA-0311 téléversée par Y. Kaci', 'رفع Y. Kaci دليل CA-0311') },
    { id: 'a4', kind: 'disposition', ref: 'NCR-2026-0064', at: hoursAgo(5), text: t('NCR-2026-0064 disposition: rework', 'NCR-2026-0064 décision : retouche', 'NCR-2026-0064 القرار: إعادة تشغيل') },
    { id: 'a5', kind: 'plan', ref: 'IP-HSG12-INC', at: hoursAgo(9), text: t('Plan IP-HSG12-INC v3 approved', 'Plan IP-HSG12-INC v3 approuvé', 'اعتُمدت الخطة IP-HSG12-INC v3') },
  ];
});

route('GET', '/metrics/kpis/:kpi/records', ({ params, query, locale, role }): DrilldownResponse => {
  guard(role);
  const kpi = params.kpi as KpiId;
  const k = kpis(query).find((x) => x.id === kpi);
  if (!k) throw new MockHttpError(404, { detail: 'Unknown KPI' });
  const L = (id: string) => LINES.find((x) => x.id === id)?.id ?? id;
  let records: DrillRecord[] = [];
  if (kpi === 'defect_rate' || kpi === 'first_pass_yield') {
    records = defects
      .filter((d) => (!query.line || d.lineId === query.line) && d.status !== 'REJECTED')
      .slice(0, 25)
      .map((d) => ({ kind: 'defect', ref: d.ref, title: typeof d.title === 'string' ? d.title : loc(d.title, locale), status: d.severity, statusTone: d.severity === 'CRITICAL' ? 'bad' : d.severity === 'MAJOR' ? 'warn' : 'neutral', line: L(d.lineId), at: d.detectedAt, linkable: true }));
  } else if (kpi === 'inspections_today') {
    records = inspections.map((i) => ({ kind: 'inspection', ref: i.id, title: i.lotCode, status: i.outcome, statusTone: i.outcome === 'ACCEPTED' ? 'ok' : i.outcome === 'REJECTED' ? 'bad' : 'warn', line: L(lots.find((x) => x.code === i.lotCode)!.lineId), at: i.startedAt, linkable: true }));
  } else if (kpi === 'held_lots') {
    records = lots.filter((x) => x.status === 'HELD').map((x) => ({ kind: 'lot', ref: x.code, title: loc(x.hold!.reason, locale), status: 'HELD', statusTone: 'bad', line: L(x.lineId), at: x.hold!.heldAt, linkable: true }));
  } else if (kpi === 'open_ncrs') {
    records = Array.from({ length: k.value ?? 0 }, (_, i) => ({ kind: 'ncr', ref: `NCR-2026-00${64 - i}`, title: i === 0 ? 'LOT-24-1173 · crack at fillet radius' : `NCR ${64 - i}`, status: 'OPEN', statusTone: 'info', line: LINES[i % 4]!.id, at: hoursAgo(24 + i * 11), linkable: false }));
  } else {
    records = Array.from({ length: kpi === 'overdue_actions' ? 6 : 12 }, (_, i) => ({ kind: 'action', ref: `CA-0${311 - i}`, title: `Corrective action ${311 - i}`, status: kpi === 'overdue_actions' || i % 4 === 0 ? 'OVERDUE' : 'ON_TIME', statusTone: kpi === 'overdue_actions' || i % 4 === 0 ? 'bad' : 'ok', line: LINES[i % 4]!.id, at: hoursAgo(48 + i * 20), linkable: false }));
  }
  return { kpi, kpiValue: k, count: records.length, records };
});

route('GET', '/metrics/filter-options', ({ locale, role }): FilterOptions => {
  guard(role);
  const m = (xs: Array<{ id: string; name: Parameters<typeof loc>[0] }>) => xs.map((x) => ({ id: x.id, name: loc(x.name, locale) }));
  return { sites: m(SITES), lines: m(LINES), products: m(PRODUCTS), shifts: m(SHIFTS), defaultSite: SITES[0]!.id };
});
