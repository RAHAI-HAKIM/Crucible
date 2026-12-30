import { useState } from 'react';
import { Link, useParams } from 'react-router';
import {
  Button, ButtonLink, ClearFilters, ConfirmDialog, DataTable, FilterBar, FilterSelect, Icon, PageHeader, Pagination, SearchInput, StateBlock, Tag, useToast,
  type Column,
} from '@/design-system';
import { ApiErrorState, SeverityBadge } from '@/components';
import { useI18n } from '@/i18n';
import { isApiError } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { cx } from '@/lib/utils/cx';
import { MasterDataFormDialog, SaveError } from '../components/MasterDataFormDialog';
import { useMasterRecords, useSetMasterRecordActive } from '../hooks/useMasterData';
import { useParents } from '../hooks/useParents';
import { isMasterResource, nameOf, RESOURCE_NAMES, RESOURCES, shortTime } from '../resources';
import type { ActiveFilter, MasterListParams, MasterRecord, MasterResource } from '../types';

const INITIAL: MasterListParams = { active: 'true', q: '', page: 1 };

/** F2 master data. The route's `:resource` parameter picks the list; without it, the first one opens. */
export function MasterDataPage() {
  const { t } = useI18n();
  const resource = useParams().resource ?? RESOURCE_NAMES[0] ?? '';
  if (!isMasterResource(resource)) return <StateBlock code="404" title={t('states.notFound.title')} description={t('states.notFound.route')} />;
  // the key gives each list its own filters and dialogs
  return <MasterList key={resource} resource={resource} />;
}

function MasterList({ resource }: { resource: MasterResource }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const toast = useToast();
  const [p, setP] = useState<MasterListParams>(INITIAL);
  const [form, setForm] = useState<{ record?: MasterRecord } | null>(null);
  const [toDeactivate, setToDeactivate] = useState<MasterRecord | null>(null);
  const q = useMasterRecords(resource, p);
  const setActive = useSetMasterRecordActive(resource);
  const set = (patch: Partial<MasterListParams>) => setP((x) => ({ ...x, page: 1, ...patch }));
  const { labelKey, parent, extra, deactivateNoteKey } = RESOURCES[resource];
  const has = (key: string) => extra.some((f) => f.key === key);
  const parents = useParents(parent);
  const title = t(labelKey);
  // the F2 API is on a team branch: a server without it answers 404 to every list
  if (isApiError(q.error) && q.error.kind === 'not_found') return <StateBlock title={t('future.body.title')} description={t('future.body.text')} />;
  const filtered = p.q.trim() !== '' || p.active !== INITIAL.active;
  const parentName = (r: MasterRecord) => {
    return parents.options?.find((o) => parent && o.id === r[parent.field])?.label;
  };

  const activate = (record: MasterRecord) =>
    setActive.mutate({ record, active: true }, {
      onSuccess: () => {
        toast.show('ok', t('admin.activated', { code: record.code }));
        if (p.active !== 'all' && p.page > 1 && q.data?.results.length === 1) setP((x) => ({ ...x, page: x.page - 1 }));
      },
      onError: (e) => toast.show('bad', isApiError(e) && e.kind === 'conflict' ? t('states.conflict.body') : isApiError(e) && e.kind === 'validation' ? t('admin.errors.parentInactive', { code: record.code }) : t('admin.errors.saveFailed')),
    });
  const deactivate = (selected: MasterRecord) => {
    // after a version conflict the refreshed list holds the current version, so a second try can succeed
    const record = q.data?.results.find((r) => r.id === selected.id) ?? selected;
    setActive.mutate({ record, active: false }, {
      onSuccess: () => {
        toast.show('ok', t('admin.deactivated', { code: record.code }));
        setToDeactivate(null);
        // the last row of a page leaves the "active" list: that page no longer exists
        if (p.active !== 'all' && p.page > 1 && q.data?.results.length === 1) setP((x) => ({ ...x, page: x.page - 1 }));
      },
    });
  };

  const columns: Column<MasterRecord>[] = [
    { id: 'code', header: t('admin.fields.code'), primary: true, cell: (r) => <b className="id">{r.code}</b> },
    { id: 'name', header: t('admin.fields.name'), cell: (r) => <><bdi>{nameOf(r, locale)}</bdi>{r.isOther && <> <Tag>{t('admin.fields.isOther')}</Tag></>}</> },
    ...(parent ? [{ id: 'parent', header: t(parent.labelKey), cell: (r: MasterRecord) => <bdi>{parentName(r) ?? '—'}</bdi> }] : []),
    ...(resource === 'shifts'
      ? [{ id: 'hours', header: t('admin.fields.hours'), cell: (r: MasterRecord) => <bdi dir="ltr" className="mono">{shortTime(r.startsAt ?? '')} – {shortTime(r.endsAt ?? '')}</bdi> }]
      : []),
    ...(has('symbol') ? [{ id: 'symbol', header: t('admin.fields.symbol'), cell: (r: MasterRecord) => <bdi dir="ltr" className="mono">{r.symbol}</bdi> }] : []),
    ...(has('defaultSeverity') ? [{ id: 'severity', header: t('admin.fields.defaultSeverity'), cell: (r: MasterRecord) => r.defaultSeverity && <SeverityBadge severity={r.defaultSeverity} /> }] : []),
    ...(has('position') ? [{ id: 'position', header: t('admin.fields.position'), align: 'num' as const, cell: (r: MasterRecord) => f.number(r.position ?? 0) }] : []),
    {
      id: 'status', header: t('admin.fields.status'), badge: true,
      cell: (r) => <Tag tone={r.active ? 'ok' : 'neutral'} icon={<Icon name={r.active ? 'checkc' : 'pause'} size={13} />}>{t(r.active ? 'admin.status.active' : 'admin.status.inactive')}</Tag>,
    },
    {
      id: 'actions', header: t('common.actions.label'), align: 'end',
      cell: (r) => (
        <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
          <Button size="sm" variant="ghost" icon={<Icon name="pen" />} aria-label={t('admin.editTitle', { code: r.code })} onClick={() => setForm({ record: r })}>{t('admin.edit')}</Button>
          {r.active ? (
            <Button size="sm" variant="ghost" icon={<Icon name="pause" />} onClick={() => { setActive.reset(); setToDeactivate(r); }}>{t('admin.deactivate')}</Button>
          ) : (
            <Button size="sm" variant="ghost" icon={<Icon name="play" />} disabled={setActive.isPending} onClick={() => activate(r)}>{t('admin.activate')}</Button>
          )}
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        crumbs={[{ label: t('ui.nav.admin') }, { label: t('ui.sub.masterdata') }, { label: title }]}
        crumbsLabel={t('shell.breadcrumbs')}
        eyebrow={t('ui.sub.masterdata')}
        title={title}
        lead={t('admin.lead')}
        actions={
          <>
            <ButtonLink to="/admin/master-data/import" icon={<Icon name="upload" />}>{t('admin.openImport')}</ButtonLink>
            <Button variant="brand" icon={<Icon name="plus" />} onClick={() => setForm({})}>{t('admin.add')}</Button>
          </>
        }
      />
      {RESOURCE_NAMES.length > 1 && (
        <nav className="row" aria-label={t('admin.listsLabel')} style={{ marginBottom: 12 }}>
          {RESOURCE_NAMES.map((r) => (
            <Link key={r} to={`/admin/master-data/${r}`} className={cx('btn sm', r === resource ? 'p' : 's')} aria-current={r === resource ? 'page' : undefined}>{t(RESOURCES[r].labelKey)}</Link>
          ))}
        </nav>
      )}
      <FilterBar
        end={filtered && <ClearFilters onClick={() => setP(INITIAL)}>{t('common.filters.clear')}</ClearFilters>}
      >
        <SearchInput value={p.q} onChange={(v) => set({ q: v })} placeholder={t('admin.search')} label={t('common.search')} />
        <FilterSelect
          label={t('admin.filterStatus.label')}
          value={p.active}
          neutralValue={INITIAL.active}
          onChange={(v) => set({ active: v as ActiveFilter })}
          options={[
            { value: 'true', label: t('admin.filterStatus.active') },
            { value: 'false', label: t('admin.filterStatus.inactive') },
            { value: 'all', label: t('admin.filterStatus.all') },
          ]}
        />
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
            empty={
              <StateBlock
                title={t(filtered ? 'admin.emptyFiltered' : 'admin.empty')}
                description={t(filtered ? 'common.filters.emptyHelp' : 'admin.emptyHelp')}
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
      {form && <MasterDataFormDialog resource={resource} record={form.record} onClose={() => setForm(null)} />}
      <ConfirmDialog
        open={toDeactivate !== null}
        onClose={() => setToDeactivate(null)}
        onConfirm={() => toDeactivate && deactivate(toDeactivate)}
        busy={setActive.isPending}
        tone="warn"
        icon={<Icon name="pause" />}
        title={t('admin.deactivateTitle', { code: toDeactivate?.code ?? '' })}
        description={deactivateNoteKey ? `${t('admin.deactivateBody')} ${t(deactivateNoteKey)}` : t('admin.deactivateBody')}
        confirmLabel={t('admin.deactivate')}
        cancelLabel={t('common.actions.cancel')}
        closeLabel={t('common.actions.close')}
        error={setActive.isError ? <SaveError error={setActive.error} /> : undefined}
      />
    </>
  );
}
