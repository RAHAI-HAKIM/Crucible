import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  ButtonLink, ClearFilters, DataTable, FilterBar, FilterSelect, Icon, PageHeader, Pagination, SearchInput, StateBlock, Tag, type Column,
} from '@/design-system';
import { ApiErrorState } from '@/components';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { PlanStatusTag } from '../components/PlanStatusTag';
import { nameOf } from '../format';
import { usePlanOptions, usePlanRights, usePlans } from '../hooks/usePlans';
import { PLAN_STATUSES, STAGES, type PlanListParams, type PlanSummary } from '../types';

const INITIAL: PlanListParams = { q: '', product: 'all', stage: 'all', status: 'all', page: 1 };

/** F3: every inspection plan the user may see. The server decides who can read plans. */
export function PlanListPage() {
  const { t, locale } = useI18n();
  const f = useFormat();
  const nav = useNavigate();
  const { canEdit } = usePlanRights();
  const [p, setP] = useState<PlanListParams>(INITIAL);
  const q = usePlans(p);
  const options = usePlanOptions();
  const set = (patch: Partial<PlanListParams>) => setP((x) => ({ ...x, page: 1, ...patch }));
  const filtered = p.q.trim() !== '' || p.product !== 'all' || p.stage !== 'all' || p.status !== 'all';
  const all = { value: 'all', label: t('common.filters.all') };
  const title = `${t('plans.title')} ${t('plans.title2')}`;

  const columns: Column<PlanSummary>[] = [
    { id: 'code', header: t('plans.cols.code'), primary: true, cell: (r) => <b className="id">{r.code}</b> },
    { id: 'name', header: t('plans.cols.name'), cell: (r) => <><bdi>{nameOf(r, locale)}</bdi>{!r.active && <> <Tag icon={<Icon name="pause" size={13} />}>{t('plans.inactive')}</Tag></>}</> },
    { id: 'product', header: t('plans.cols.product'), cell: (r) => <bdi className="id">{r.product.code}</bdi> },
    { id: 'stage', header: t('plans.cols.stage'), cell: (r) => t(`enums.stage.${r.stage}`) },
    { id: 'version', header: t('plans.cols.version'), cell: (r) => (r.approvedVersion == null ? <span className="muted">{t('plans.noApproved')}</span> : t('plans.version.label', { n: r.approvedVersion })) },
    {
      id: 'status', header: t('plans.cols.status'), badge: true,
      cell: (r) =>
        r.latestVersion ? (
          <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <PlanStatusTag status={r.latestVersion.status} />
            {r.latestVersion.number !== r.approvedVersion && <small className="muted">{t('plans.version.label', { n: r.latestVersion.number })}</small>}
          </span>
        ) : (
          <Tag>{t('plans.version.none')}</Tag>
        ),
    },
    { id: 'updated', header: t('plans.cols.updated'), hideOnMobile: true, cell: (r) => <span className="mono" style={{ fontSize: 12.5 }}>{f.date(r.updatedAt)}</span> },
  ];

  return (
    <>
      <PageHeader
        eyebrow={t('plans.eyebrow')}
        title={title}
        lead={t('plans.lead')}
        actions={canEdit && <ButtonLink to="/inspection-plans/new" variant="brand" icon={<Icon name="plus" />}>{t('plans.new')}</ButtonLink>}
      />
      <FilterBar end={filtered && <ClearFilters onClick={() => setP(INITIAL)}>{t('common.filters.clear')}</ClearFilters>}>
        {/* display: a shared style for the header search hides every search field on phones */}
        <SearchInput value={p.q} onChange={(v) => set({ q: v })} placeholder={t('plans.filters.search')} label={t('common.search')} style={{ display: 'block' }} />
        {options.data && (
          <FilterSelect label={t('plans.filters.product')} value={p.product} onChange={(v) => set({ product: v })} options={[all, ...options.data.products.map((x) => ({ value: x.id, label: `${x.code} · ${x.name}` }))]} />
        )}
        <FilterSelect label={t('plans.filters.stage')} value={p.stage} onChange={(v) => set({ stage: v as PlanListParams['stage'] })} options={[all, ...STAGES.map((x) => ({ value: x, label: t(`enums.stage.${x}`) }))]} />
        <FilterSelect label={t('plans.filters.status')} value={p.status} onChange={(v) => set({ status: v as PlanListParams['status'] })} options={[all, ...PLAN_STATUSES.map((x) => ({ value: x, label: t(`enums.planStatus.${x}`) }))]} />
      </FilterBar>
      {q.isError ? (
        <ApiErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <div className="card">
          <DataTable
            caption={title}
            columns={columns}
            rows={q.data?.results}
            rowKey={(r) => r.id}
            loading={q.isPending}
            onRowClick={(r) => void nav(`/inspection-plans/${r.id}`)}
            empty={
              <StateBlock
                title={t(filtered ? 'plans.emptyFiltered' : 'plans.empty')}
                description={t(filtered ? 'common.filters.emptyHelp' : 'plans.emptyHelp')}
                actions={filtered ? <ClearFilters onClick={() => setP(INITIAL)}>{t('common.filters.clear')}</ClearFilters> : undefined}
              />
            }
            footer={
              q.data && q.data.count > 0 ? (
                <Pagination
                  page={q.data.page}
                  pageSize={q.data.pageSize}
                  count={q.data.count}
                  onPageChange={(page) => setP((x) => ({ ...x, page }))}
                  summary={t('common.pagination.summary', { from: (q.data.page - 1) * q.data.pageSize + 1, to: Math.min(q.data.count, q.data.page * q.data.pageSize), total: q.data.count })}
                  prevLabel={t('common.pagination.prev')}
                  nextLabel={t('common.pagination.next')}
                />
              ) : undefined
            }
          />
        </div>
      )}
    </>
  );
}
