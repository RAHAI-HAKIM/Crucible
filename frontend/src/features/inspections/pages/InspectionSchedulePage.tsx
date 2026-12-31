import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  ButtonLink, Callout, ClearFilters, DataTable, FilterBar, FilterCount, FilterSelect, FilterToggle, Icon, PageHeader, Pagination, SearchInput, StateBlock, Tabs, type Column, type SortState,
} from '@/design-system';
import { ApiErrorState, MockDataPill, OutcomeTag, PriorityTag, TaskStatusTag } from '@/components';
import { useAuth } from '@/features/auth';
import { useShiftLabel } from '@/features/defects/shiftLabel';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { useNetwork } from '@/lib/offline';
import { useScheduleFilters, useTasks } from '../hooks/useInspectionQueries';
import type { InspectionTask, TaskListParams, TaskStatus } from '../types';

const TABS: Array<TaskStatus | 'all'> = ['all', 'PENDING', 'ASSIGNED', 'IN_PROGRESS', 'OVERDUE', 'COMPLETED'];
const INITIAL: TaskListParams = { status: 'all', line: 'all', priority: 'all', shift: 'all', mine: false, q: '', ordering: 'dueAt', page: 1 };

/** F4.0 — Inspection schedule: what is due, and who owns it. */
export function InspectionSchedulePage() {
  const { t } = useI18n();
  const shiftLabel = useShiftLabel();
  const f = useFormat();
  const nav = useNavigate();
  const { can } = useAuth();
  const { online } = useNetwork();
  const [p, setP] = useState<TaskListParams>(INITIAL);
  const q = useTasks(p);
  const ctx = useScheduleFilters(); // read-only options; start-context needs inspection.execute (Stage 6.2)
  const set = (patch: Partial<TaskListParams>) => setP((x) => ({ ...x, page: 1, ...patch }));
  const sort: SortState = { key: (p.ordering ?? 'dueAt').replace('-', ''), dir: p.ordering?.startsWith('-') ? 'desc' : 'asc' };
  const canExec = can('inspection.execute');

  const action = (r: InspectionTask) => {
    if (r.status === 'COMPLETED' && r.inspectionId)
      return <ButtonLink size="sm" to={`/inspections/${r.inspectionId}`} icon={<Icon name="eye" />}>{t('ui.f4.q.view')}</ButtonLink>;
    if (!canExec) return r.inspectionId ? <ButtonLink size="sm" to={`/inspections/${r.inspectionId}`} icon={<Icon name="eye" />}>{t('ui.f4.q.view')}</ButtonLink> : <span className="muted" style={{ fontSize: 12 }}>—</span>;
    if (r.inspectionId)
      return <ButtonLink size="sm" variant="primary" to={`/inspections/${r.inspectionId}/execute`} icon={<Icon name="play" />}>{t('ui.f4.q.resume')}</ButtonLink>;
    return <ButtonLink size="sm" to={`/inspections/new?task=${r.id}`} icon={<Icon name="play" />}>{t('ui.f4.q.start')}</ButtonLink>;
  };

  const columns: Column<InspectionTask>[] = [
    { id: 'task', header: t('ui.f4.q.task'), primary: true, two: true, cell: (r) => <><b className="id">{r.id}</b><small>{r.inspectionId ? <span className="id">{r.inspectionId}</span> : r.site.name}</small></> },
    { id: 'prio', header: t('ui.f4.q.prio'), sortKey: 'priority', cell: (r) => <PriorityTag priority={r.priority} /> },
    { id: 'due', header: t('ui.f4.q.due'), sortKey: 'dueAt', two: true, cell: (r) => <><b className="mono">{f.dateTime(r.dueAt)}</b><small>{r.shift.name.split(' · ')[0]}</small></> },
    { id: 'lot', header: t('ui.f4.q.lotwo'), sortKey: 'lot', two: true, cell: (r) => <><b className="id">{r.lotCode}</b><small className="id">{r.workOrder}</small></> },
    { id: 'product', header: t('ui.f4.q.prodstage'), two: true, cell: (r) => <><b>{r.product.name}</b><small>{t(`enums.stage.${r.stage}`)}</small></> },
    { id: 'line', header: t('ui.p.col_line'), hideOnMobile: true, cell: (r) => r.line.name.split(' · ')[0] },
    { id: 'who', header: t('ui.f4.q.inspector'), cell: (r) => r.assignee?.name ?? <span className="muted">{t('ui.f4.q.unassigned')}</span> },
    { id: 'status', header: t('ui.p.col_status'), sortKey: 'status', badge: true, cell: (r) => <><TaskStatusTag status={r.status} />{r.outcome && <> <OutcomeTag outcome={r.outcome} /></>}</> },
    { id: 'act', header: <span className="visually-hidden">{t('common.actions.label')}</span>, align: 'end', action: true, cell: action },
  ];

  const counts = q.data?.counts;
  const all = t('common.filters.all');
  const filtered = p.line !== 'all' || p.priority !== 'all' || p.shift !== 'all' || p.mine || !!p.q;

  return (
    <>
      <PageHeader
        crumbs={[{ label: t('ui.nav.insp'), to: '/inspections' }, { label: t('ui.f4.q.crumb') }]}
        crumbsLabel={t('shell.breadcrumbs')}
        code="F4.0"
        eyebrow={t('inspections.eyebrow')}
        title={t('ui.f4.q.title')}
        title2={t('ui.f4.q.title2')}
        lead={t('ui.f4.q.lede')}
        actions={canExec && <ButtonLink to="/inspections/new" icon={<Icon name="plus" />}>{t('ui.f4.q.unsched')}</ButtonLink>}
      />
      {!online && (
        <Callout tone="warn" style={{ marginBottom: 14 }} title={t('ui.f4.q.offT')}>
          {t('inspections.schedule.offlineCache')}
        </Callout>
      )}
      <Tabs
        label={t('inspections.schedule.tabsLabel')}
        value={p.status ?? 'all'}
        onChange={(v) => set({ status: v })}
        items={TABS.map((k) => ({ value: k, label: k === 'all' ? all : t(`enums.taskStatus.${k}`), count: counts ? counts[k === 'all' ? 'ALL' : k] : undefined, countTone: k === 'OVERDUE' && counts?.OVERDUE ? 'bad' : undefined }))}
      />
      <FilterBar
        end={<><FilterCount>{q.data ? `${q.data.results.length} / ${q.data.count}` : '…'}</FilterCount><MockDataPill /></>}
      >
        <SearchInput value={p.q ?? ''} onChange={(v) => set({ q: v })} placeholder={t('inspections.schedule.search')} label={t('common.search')} />
        <FilterSelect label={t('common.filters.line')} value={p.line ?? 'all'} onChange={(v) => set({ line: v })} options={[{ value: 'all', label: all }, ...(ctx.data?.lines ?? []).map((l) => ({ value: l.id, label: l.name }))]} />
        <FilterSelect label={t('ui.f4.q.prio')} value={p.priority ?? 'all'} onChange={(v) => set({ priority: v })} options={[{ value: 'all', label: all }, ...(['HIGH', 'NORMAL', 'LOW'] as const).map((x) => ({ value: x, label: t(`enums.priority.${x}`) }))]} />
        <FilterSelect label={t('common.filters.shift')} value={p.shift ?? 'all'} onChange={(v) => set({ shift: v })} options={[{ value: 'all', label: all }, ...(ctx.data?.shifts ?? []).map((l) => ({ value: l.id, label: shiftLabel(l.name) }))]} />
        <FilterToggle on={!!p.mine} onClick={() => set({ mine: !p.mine })} icon="user">{t('ui.f4.q.mine')}</FilterToggle>
        {filtered && <ClearFilters onClick={() => setP(INITIAL)}>{t('common.filters.clear')}</ClearFilters>}
      </FilterBar>
      {q.isError && !q.data ? (
        <ApiErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <div className="card">
          <DataTable
            caption={t('inspections.schedule.title')}
            columns={columns}
            rows={q.data?.results}
            rowKey={(r) => r.id}
            loading={q.isPending}
            sort={sort}
            onSortChange={(x) => set({ ordering: `${x.dir === 'desc' ? '-' : ''}${x.key}` })}
            onRowClick={(r) => (r.inspectionId ? nav(`/inspections/${r.inspectionId}`) : canExec ? nav(`/inspections/new?task=${r.id}`) : undefined)}
            rowFlag={(r) => (r.status === 'OVERDUE' ? 'bad' : undefined)}
            empty={
              <StateBlock
                icon={<Icon name="cal" size={26} />}
                title={t('ui.f4.q.emptyT')}
                description={t('ui.f4.q.emptyP')}
                actions={filtered ? <ClearFilters onClick={() => setP(INITIAL)}>{t('common.filters.clear')}</ClearFilters> : undefined}
              />
            }
          />
          {q.data && q.data.count > 0 && (
            <Pagination
              page={q.data.page}
              pageSize={q.data.pageSize}
              count={q.data.count}
              onPageChange={(page) => setP((x) => ({ ...x, page }))}
              summary={t('common.pagination.summary', { from: (q.data.page - 1) * q.data.pageSize + 1, to: Math.min(q.data.count, q.data.page * q.data.pageSize), total: q.data.count })}
              prevLabel={t('common.pagination.prev')}
              nextLabel={t('common.pagination.next')}
            />
          )}
        </div>
      )}
    </>
  );
}
