import type { NamedRef } from '@/types/api';

export type KpiId =
  | 'defect_rate'
  | 'first_pass_yield'
  | 'open_ncrs'
  | 'capa_on_time'
  | 'inspections_today'
  | 'held_lots'
  | 'overdue_actions';

export type MetricStatus = 'OK' | 'INSUFFICIENT_DATA' | 'NO_DATA';

/** One KPI as calculated by the metrics service. The client only formats it. */
export interface Kpi {
  id: KpiId;
  status: MetricStatus;
  value: number | null;
  previous: number | null;
  /** difference vs previous period, as returned by the backend */
  delta: number | null;
  unit: 'percent' | 'count';
  /** which direction is an improvement, as declared by the backend */
  improvement: 'down' | 'up' | null;
  /** optional breakdown counts returned with the KPI */
  breakdown?: Partial<Record<'critical' | 'completed' | 'inProgress' | 'planned' | 'oldestHours' | 'overdueVsPrevious', number>>;
  definition: {
    endpoint: string;
    /** false until the formula is confirmed with the client (blueprint §15) */
    formulaConfirmed: boolean;
    basis: string | null;
  };
  sampleBase: number | null;
}

export interface DashboardFilters {
  site: string;
  line: string;
  product: string;
  shift: string;
  period: 'today' | 'yesterday' | '7d' | '30d' | 'month';
}

/** Scope options the user may filter by (server applies site/role scoping). */
export interface FilterOptions {
  sites: NamedRef[];
  lines: NamedRef[];
  products: NamedRef[];
  shifts: NamedRef[];
  defaultSite: string;
}

export interface KpiResponse {
  period: { from: string; to: string };
  generatedAt: string;
  kpis: Kpi[];
}

export interface ParetoCategory {
  id: string;
  label: string;
  count: number;
  /** share and cumulative share in percent, from the backend */
  share: number;
  cumulative: number;
}

export interface ParetoResponse {
  status: MetricStatus;
  total: number;
  categories: ParetoCategory[];
  /** vital-few reference line, if configured server-side */
  referenceLine: number | null;
}

export type TrendGranularity = 'day' | 'week' | 'month';

export interface TrendResponse {
  status: MetricStatus;
  granularity: TrendGranularity;
  points: Array<{ bucketStart: string; defects: number; previousDefects: number | null; defectRate: number | null }>;
}

export interface AttentionResponse {
  heldLots: Array<{ code: string; product: string; line: string; reason: string; heldAt: string }>;
  criticalDefects: Array<{ ref: string; title: string; lotCode: string | null; detectedAt: string }>;
}

/** NO_DATA (e.g. before CAPA exists) carries null counts, never zeros. */
export type CapaStatusResponse =
  | { status: 'NO_DATA'; open: null; dueSoon: null; overdue: null; completedOnTime: null }
  | { status: 'OK' | 'INSUFFICIENT_DATA'; open: number; dueSoon: number; overdue: number; completedOnTime: number };

export interface RecentInspection {
  id: string;
  lotCode: string;
  line: string;
  inspector: string;
  outcome: 'ACCEPTED' | 'REJECTED' | 'PENDING';
  at: string;
}

export interface ActivityItem {
  id: string;
  kind: 'hold' | 'accepted' | 'evidence' | 'disposition' | 'plan' | 'defect';
  text: string;
  at: string;
  ref: string;
}

export type DrillRecordKind = 'defect' | 'inspection' | 'ncr' | 'action' | 'lot';

export interface DrillRecord {
  kind: DrillRecordKind;
  ref: string;
  title: string;
  status: string;
  statusTone: 'ok' | 'bad' | 'warn' | 'info' | 'neutral';
  line: string;
  at: string;
  /** client route if the record's page exists in this release */
  linkable: boolean;
}

export interface DrilldownResponse {
  kpi: KpiId;
  kpiValue: Kpi;
  count: number;
  records: DrillRecord[];
}
