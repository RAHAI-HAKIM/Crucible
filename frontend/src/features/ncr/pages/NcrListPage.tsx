import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { ButtonLink, ClearFilters, DataTable, FilterBar, FilterSelect, Icon, PageHeader, Pagination, SearchInput, StateBlock, type Column } from '@/design-system';
import { ApiErrorState, HoldTag } from '@/components';
import { usePermissions } from '@/features/auth';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { NcrStatusTag } from '../components/NcrTags';
import { useNcrs } from '../hooks/useNcr';
import { DISPOSITIONS, NCR_STATUSES, type NcrListParams, type NcrSummary } from '../types';

const INITIAL: NcrListParams = { q: '', status: 'all', disposition: 'all', page: 1 };

/** F6: the NCRs of the user's sites, newest first. */
export function NcrListPage() {
  const { t } = useI18n();
  const f = useFormat();
  const nav = useNavigate();
  const can = usePermissions();
  const [sp] = useSearchParams();
  const [p, setP] = useState<NcrListParams>({ ...INITIAL, q: sp.get('q') ?? '' });
  const q = useNcrs(p);
  const set = (patch: Partial<NcrListParams>) => setP((x) => ({ ...x, page: 1, ...patch }));
  const filtered = p.q.trim() !== '' || p.status !== 'all' || p.disposition !== 'all';
  const all = { value: 'all', label: t('common.filters.all') };
  const title = `${t('ncr.title')} ${t('ncr.title2')}`;
  const clear = <ClearFilters onClick={() => setP(INITIAL)}>{t('common.filters.clear')}</ClearFilters>;

  const columns: Column<NcrSummary>[] = [
    { id: 'ref', header: t('ncr.cols.ref'), primary: true, cell: (r) => <b className="id">{r.reference}</b> },
    { id: 'title', header: t('ncr.cols.title'), cell: (r) => <bdi style={{ overflowWrap: 'anywhere' }}>{r.title}</bdi> },
    { id: 'lot', header: t('ncr.cols.lot'), cell: (r) => <span className="row" style={{ display: 'inline-flex', gap: 6 }}><bdi className="id">{r.lotCode}</bdi>{r.lotHeld && <HoldTag />}</span> },
    { id: 'status', header: t('ncr.cols.status'), badge: true, cell: (r) => <NcrStatusTag status={r.status} /> },
    { id: 'disposition', header: t('ncr.cols.disposition'), cell: (r) => (r.disposition ? t(`enums.ncrDisposition.${r.disposition}`) : '—') },
    { id: 'qty', header: t('ncr.cols.qty'), align: 'num', hideOnMobile: true, cell: (r) => f.number(r.affectedQuantity) },
    { id: 'opened', header: t('ncr.cols.openedAt'), cell: (r) => f.date(r.createdAt) },
  ];

  return (
    <>
      <PageHeader
        eyebrow={t('ncr.eyebrow')}
        title={title}
        lead={t('ncr.lead')}
        actions={can('ncr.open') && <ButtonLink to="/ncr/new" variant="brand" icon={<Icon name="plus" />}>{t('ncr.open')}</ButtonLink>}
      />
      {q.isError ? (
        <ApiErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <>
          <FilterBar end={filtered && clear}>
            <SearchInput value={p.q} onChange={(v) => set({ q: v })} placeholder={t('ncr.filters.search')} label={t('common.search')} />
            <FilterSelect label={t('ncr.filters.status')} value={p.status} onChange={(v) => set({ status: v as NcrListParams['status'] })} options={[all, ...NCR_STATUSES.map((x) => ({ value: x, label: t(`enums.ncrStatus.${x}`) }))]} />
            <FilterSelect label={t('ncr.filters.disposition')} value={p.disposition} onChange={(v) => set({ disposition: v as NcrListParams['disposition'] })} options={[all, ...DISPOSITIONS.map((x) => ({ value: x, label: t(`enums.ncrDisposition.${x}`) }))]} />
          </FilterBar>
          <div className="card">
            <DataTable
              caption={title}
              columns={columns}
              rows={q.data?.results}
              rowKey={(r) => r.reference}
              loading={q.isPending}
              onRowClick={(r) => void nav(`/ncr/${encodeURIComponent(r.reference)}`)}
              rowFlag={(r) => (r.status === 'OPEN' ? 'bad' : undefined)}
              empty={<StateBlock title={t(filtered ? 'ncr.emptyFiltered' : 'ncr.empty')} description={t(filtered ? 'common.filters.emptyHelp' : 'ncr.emptyHelp')} actions={filtered ? clear : undefined} />}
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
        </>
      )}
    </>
  );
}
