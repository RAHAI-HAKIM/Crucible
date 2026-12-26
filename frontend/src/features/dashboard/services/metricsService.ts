import { apiClient } from '@/lib/api';
import type {
  ActivityItem, AttentionResponse, FilterOptions, CapaStatusResponse, DashboardFilters, DrilldownResponse, KpiId, KpiResponse, ParetoResponse, RecentInspection, TrendGranularity, TrendResponse,
} from '../types';

/** All metric values and formulas are owned by the backend metrics service. */
const q = (f: DashboardFilters) => ({ site: f.site, line: f.line, product: f.product, shift: f.shift, period: f.period });

export const metricsService = {
  filterOptions: () => apiClient.get<FilterOptions>('/metrics/filter-options'),
  kpis: (f: DashboardFilters) => apiClient.get<KpiResponse>('/metrics/kpis', q(f)),
  pareto: (f: DashboardFilters) => apiClient.get<ParetoResponse>('/metrics/defect-pareto', q(f)),
  trend: (f: DashboardFilters, granularity: TrendGranularity) => apiClient.get<TrendResponse>('/metrics/defect-trend', { ...q(f), granularity }),
  attention: (f: DashboardFilters) => apiClient.get<AttentionResponse>('/metrics/attention', q(f)),
  capaStatus: (f: DashboardFilters) => apiClient.get<CapaStatusResponse>('/metrics/capa-status', q(f)),
  recentInspections: (f: DashboardFilters) => apiClient.get<RecentInspection[]>('/metrics/recent-inspections', q(f)),
  activity: (f: DashboardFilters) => apiClient.get<ActivityItem[]>('/metrics/activity', { site: f.site }), // only the site applies to activity
  drilldown: (kpi: KpiId, f: DashboardFilters) => apiClient.get<DrilldownResponse>(`/metrics/kpis/${kpi}/records`, q(f)),
};

export const metricsKeys = {
  options: ['metrics', 'options'] as const,
  kpis: (f: DashboardFilters) => ['metrics', 'kpis', f] as const,
  pareto: (f: DashboardFilters) => ['metrics', 'pareto', f] as const,
  trend: (f: DashboardFilters, g: TrendGranularity) => ['metrics', 'trend', g, f] as const,
  attention: (f: DashboardFilters) => ['metrics', 'attention', f] as const,
  capa: (f: DashboardFilters) => ['metrics', 'capa', f] as const,
  recent: (f: DashboardFilters) => ['metrics', 'recent', f] as const,
  activity: (f: DashboardFilters) => ['metrics', 'activity', f.site] as const,
  drill: (k: KpiId, f: DashboardFilters) => ['metrics', 'drill', k, f] as const,
};
