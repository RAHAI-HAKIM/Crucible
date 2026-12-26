import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { metricsKeys, metricsService } from '../services/metricsService';
import type { DashboardFilters, KpiId, TrendGranularity } from '../types';

const PERIODS: DashboardFilters['period'][] = ['today', 'yesterday', '7d', '30d', 'month'];
const GRAN: TrendGranularity[] = ['day', 'week', 'month'];

/** Dashboard scope lives in the URL so views can be shared and drilldowns keep context. */
export function useDashboardFilters() {
  const [sp, setSp] = useSearchParams();
  const period = sp.get('period') as DashboardFilters['period'] | null;
  const g = sp.get('granularity') as TrendGranularity | null;
  const filters: DashboardFilters = {
    site: sp.get('site') ?? 'all',
    line: sp.get('line') ?? 'all',
    product: sp.get('product') ?? 'all',
    shift: sp.get('shift') ?? 'all',
    period: period && PERIODS.includes(period) ? period : '7d',
  };
  const granularity: TrendGranularity = g && GRAN.includes(g) ? g : 'day';
  const update = (patch: Partial<DashboardFilters> & { granularity?: TrendGranularity }) =>
    setSp(
      (prev) => {
        const next = new URLSearchParams(prev);
        Object.entries(patch).forEach(([k, v]) => (v && v !== 'all' ? next.set(k, v) : next.delete(k)));
        return next;
      },
      { replace: true },
    );
  const reset = () => setSp(new URLSearchParams(), { replace: true });
  const isFiltered = filters.line !== 'all' || filters.product !== 'all' || filters.shift !== 'all' || filters.site !== 'all' || filters.period !== '7d';
  return { filters, granularity, update, reset, isFiltered, search: sp.toString() };
}

const opts = { placeholderData: keepPreviousData, staleTime: 60e3 } as const;
export const useFilterOptions = () => useQuery({ queryKey: metricsKeys.options, queryFn: metricsService.filterOptions, staleTime: 30 * 60e3 });
export const useKpis = (f: DashboardFilters) => useQuery({ queryKey: metricsKeys.kpis(f), queryFn: () => metricsService.kpis(f), ...opts });
export const usePareto = (f: DashboardFilters) => useQuery({ queryKey: metricsKeys.pareto(f), queryFn: () => metricsService.pareto(f), ...opts });
export const useTrend = (f: DashboardFilters, g: TrendGranularity) => useQuery({ queryKey: metricsKeys.trend(f, g), queryFn: () => metricsService.trend(f, g), ...opts });
export const useAttention = (f: DashboardFilters) => useQuery({ queryKey: metricsKeys.attention(f), queryFn: () => metricsService.attention(f), ...opts });
export const useCapaStatus = (f: DashboardFilters) => useQuery({ queryKey: metricsKeys.capa(f), queryFn: () => metricsService.capaStatus(f), ...opts });
export const useRecentInspections = (f: DashboardFilters) => useQuery({ queryKey: metricsKeys.recent(f), queryFn: () => metricsService.recentInspections(f), ...opts });
export const useActivity = (f: DashboardFilters) => useQuery({ queryKey: metricsKeys.activity(f), queryFn: () => metricsService.activity(f), staleTime: 30e3 });
export const useDrilldown = (k: KpiId, f: DashboardFilters) => useQuery({ queryKey: metricsKeys.drill(k, f), queryFn: () => metricsService.drilldown(k, f), ...opts });
