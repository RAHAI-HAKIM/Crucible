import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  ButtonLink, ClearFilters, DataTable, FilterBar, FilterSelect, FilterToggle, Icon, PageHeader, Pagination, SearchInput, StateBlock, Tag, type Column,
} from '@/design-system';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { CapaLoadError } from '../components/CapaErrors';
import { CapaStatusTag } from '../components/CapaStatusTag';
import { useCapaPeople, useCapas } from '../hooks/useCapa';
import { localDay } from '../rules';
import { CAPA_STATUSES, type CapaListParams, type CapaSummary } from '../types';

const INITIAL: CapaListParams = { q: '', status: 'all', owner: 'all', overdue: false, ncr: '', lot: '', page: 1 };

/** F7: the CAPAs the user may see. The server decides who reads them and gives their order. */
export function CapaListPage() {
  const { t } = useI18n();
  const f = useFormat();
  const nav = useNavigate();
  const [p, setP] = useState<CapaListParams>(INITIAL);
  const q = useCapas(p);
  // the owner filter is only an aid: without the list of people, it is not shown
  const people = useCapaPeople(undefined, q.isSuccess);
  const set = (patch: Partial<CapaListParams>) => setP((x) => ({ ...x, page: 1, ...patch }));
  const filtered = p.q.trim() !== '' || p.ncr.trim() !== '' || p.status !== 'all' || p.owner !== 'all' || p.overdue;
  const all = { value: 'all', label: t('common.filters.all') };
  const title = `${t('capa.title')} ${t('capa.title2')}`;

  const columns: Column<CapaSummary>[] = [
    { id: 'ref', header: t('capa.cols.ref'), primary: true, cell: (r) => <b className="id">{r.ref}</b> },
    { id: 'problem', header: t('capa.cols.problem'), cell: (r) => <bdi style={{ overflowWrap: 'anywhere' }}>{r.problem.split('\n')[0]}</bdi> },
    { id: 'ncrs', header: t('capa.cols.ncrs'), cell: (r) => <bdi className="id">{r.ncrRefs.join(', ')}</bdi> },
    { id: 'status', header: t('capa.cols.status'), badge: true, cell: (r) => <CapaStatusTag status={r.status} /> },
    { id: 'actions', header: t('capa.cols.actions'), cell: (r) => t('capa.actionsDone', { done: r.actionsCompleted, total: r.actionsTotal }) },
    {
      id: 'due', header: t('capa.cols.nextDue'),
      cell: (r) => (
        <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {r.nextDueDate ? f.date(localDay(r.nextDueDate)) : '—'}
          {r.overdue && <Tag tone="bad" icon={<Icon name="clock" size={13} />}>{t('capa.actions.overdue')}</Tag>}
        </span>
      ),
    },
    { id: 'by', header: t('capa.cols.openedBy'), hideOnMobile: true, two: true, cell: (r) => <><b><bdi>{r.openedBy.name}</bdi></b><small>{f.date(r.openedAt)}</small></> },
  ];

  return (
    <>
      <PageHeader
        eyebrow={t('capa.eyebrow')}
        title={title}
        lead={t('capa.lead')}
        actions={q.data?.allowedActions.canOpen && <ButtonLink to="/capa/new" variant="brand" icon={<Icon name="plus" />}>{t('capa.open')}</ButtonLink>}
      />
      {q.isError ? (
        <CapaLoadError error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <>
          <FilterBar end={filtered && <ClearFilters onClick={() => setP(INITIAL)}>{t('common.filters.clear')}</ClearFilters>}>
            {/* display: a shared style for the header search hides every search field on phones */}
            <SearchInput value={p.q} onChange={(v) => set({ q: v })} placeholder={t('capa.filters.search')} label={t('common.search')} style={{ display: 'block' }} />
            <SearchInput value={p.ncr} onChange={(v) => set({ ncr: v })} placeholder={t('capa.filters.ncr')} label={t('capa.filters.ncr')} style={{ display: 'block' }} />
            <FilterSelect label={t('capa.filters.status')} value={p.status} onChange={(v) => set({ status: v })} options={[all, ...CAPA_STATUSES.map((x) => ({ value: x, label: t(`enums.capaStatus.${x}`) }))]} />
            {people.data && people.data.results.length > 0 && (
              <FilterSelect label={t('capa.filters.owner')} value={p.owner} onChange={(v) => set({ owner: v })} options={[all, ...people.data.results.map((x) => ({ value: x.id, label: x.name }))]} />
            )}
            <FilterToggle on={p.overdue} onClick={() => set({ overdue: !p.overdue })} icon="clock">{t('capa.filters.overdue')}</FilterToggle>
          </FilterBar>
          <div className="card">
            <DataTable
              caption={title}
              columns={columns}
              rows={q.data?.results}
              rowKey={(r) => r.ref}
              loading={q.isPending}
              onRowClick={(r) => void nav(`/capa/${encodeURIComponent(r.ref)}`)}
              rowFlag={(r) => (r.overdue ? 'bad' : undefined)}
              empty={
                <StateBlock
                  title={t(filtered ? 'capa.emptyFiltered' : 'capa.empty')}
                  description={t(filtered ? 'common.filters.emptyHelp' : 'capa.emptyHelp')}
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
        </>
      )}
    </>
  );
}
