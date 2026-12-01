import { useParams } from 'react-router';
import { Breadcrumbs, DataTable, MetricRow, PageHeader, StateBlock, Tag, type Column } from '@/design-system';
import { ApiErrorState, IntegrationQuestion, MockDataPill, PageSkeleton, RecordId } from '@/components';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { KpiCell } from '../components/Kpi';
import { useDashboardFilters, useDrilldown } from '../hooks/useDashboard';
import type { DrillRecord, KpiId } from '../types';
import s from '../components/dashboard.module.css';

const KPIS: KpiId[] = ['defect_rate', 'first_pass_yield', 'open_ncrs', 'capa_on_time', 'inspections_today', 'held_lots', 'overdue_actions'];
const ROUTE: Partial<Record<DrillRecord['kind'], string>> = { defect: '/defects/', inspection: '/inspections/', lot: '/lots/' };

/** F9.1 — KPI drilldown: the records behind a number, in the same scope as the dashboard. */
export function KpiDrilldownPage() {
  const { kpi = '' } = useParams();
  const { t } = useI18n();
  const f = useFormat();
  const { filters, search } = useDashboardFilters();
  const valid = (KPIS as string[]).includes(kpi);
  const q = useDrilldown(kpi as KpiId, filters);
  const back = `/dashboard${search ? `?${search}` : ''}`;

  if (!valid) return <StateBlock title={t('states.notFound.title')} description={t('dashboard.drill.unknown')} />;
  if (q.isPending) return <PageSkeleton />;
  if (q.isError) return <ApiErrorState error={q.error} onRetry={() => void q.refetch()} backTo={back} />;

  const id = kpi as KpiId;
  const cols: Column<DrillRecord>[] = [
    {
      id: 'ref', header: t('dashboard.drill.ref'), primary: true,
      cell: (r) => {
        const base = ROUTE[r.kind];
        return r.linkable && base ? <RecordId to={`${base}${r.ref}`}>{r.ref}</RecordId> : <span title={t('common.notConnected')}><RecordId>{r.ref}</RecordId></span>;
      },
    },
    { id: 'kind', header: t('dashboard.drill.kind'), hideOnMobile: true, cell: (r) => t(`dashboard.drill.kinds.${r.kind}`) },
    { id: 'title', header: t('dashboard.drill.title'), cell: (r) => r.title },
    { id: 'status', header: t('dashboard.drill.status'), cell: (r) => <Tag tone={r.statusTone}>{r.status}</Tag> },
    { id: 'line', header: t('common.filters.line'), hideOnMobile: true, cell: (r) => r.line },
    { id: 'at', header: t('dashboard.drill.when'), align: 'end', cell: (r) => f.dateTime(r.at) },
  ];
  const unlinked = q.data.records.some((r) => !r.linkable);

  return (
    <div className={s.stack}>
      <Breadcrumbs label={t('shell.breadcrumbs')} items={[{ label: t('nav.dashboard'), to: back }, { label: t(`dashboard.kpi.${id}`) }]} />
      <PageHeader code={`F9.${KPIS.indexOf(id) + 1}`} eyebrow={t('dashboard.drill.eyebrow')} title={t(`dashboard.kpi.${id}`)} lead={t(`dashboard.def.${id}`)} meta={<MockDataPill />} />
      <MetricRow label={t(`dashboard.kpi.${id}`)}>
        <KpiCell kpi={q.data.kpiValue} to={back} />
      </MetricRow>
      <DataTable
        caption={t('dashboard.drill.caption', { kpi: t(`dashboard.kpi.${id}`) })}
        columns={cols}
        rows={q.data.records}
        rowKey={(r) => `${r.kind}-${r.ref}`}
        rowFlag={(r) => (r.statusTone === 'bad' ? 'bad' : undefined)}
        empty={<StateBlock title={t('dashboard.drill.empty')} description={t('common.filters.emptyHelp')} />}
      />
      <span className={s.muted}>{t('dashboard.drill.count', { n: q.data.count })}</span>
      {unlinked && <IntegrationQuestion kind="contract">{t('dashboard.drill.unlinked')}</IntegrationQuestion>}
      {!q.data.kpiValue.definition.formulaConfirmed && <IntegrationQuestion>{t('dashboard.drill.formula')}</IntegrationQuestion>}
    </div>
  );
}
