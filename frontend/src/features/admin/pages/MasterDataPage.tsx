import { useState } from 'react';
import { Link, useParams } from 'react-router';
import {
  Button, ButtonLink, Callout, ClearFilters, ConfirmDialog, DataTable, FilterBar, FilterSelect, Icon, PageHeader, Pagination, SearchInput, StateBlock, Tag, useToast,
  type Column,
} from '@/design-system';
import { ApiErrorState, PageSkeleton, PermissionDenied } from '@/components';
import { useAuth } from '@/features/auth';
import { useI18n } from '@/i18n';
import { cx } from '@/lib/utils/cx';
import { MasterDataFormDialog, SaveError } from '../components/MasterDataFormDialog';
import { useCanManageMasterData, useMasterRecords, useSetMasterRecordActive } from '../hooks/useMasterData';
import { useParents } from '../hooks/useParents';
import { canCreate, isMasterResource, nameOf, RESOURCE_NAMES, RESOURCES, shortTime } from '../resources';
import type { ActiveFilter, MasterListParams, MasterRecord, MasterResource } from '../types';

const INITIAL: MasterListParams = { active: 'true', q: '', page: 1 };

/** F2 master data. The route's `:resource` parameter picks the list; without it, the first one opens. */
export function MasterDataPage() {
  const { t } = useI18n();
  const { user, loading } = useAuth();
  const allowed = useCanManageMasterData();
  const resource = useParams().resource ?? RESOURCE_NAMES[0] ?? '';
  if (loading) return <PageSkeleton />;
  if (!user || !allowed) return <PermissionDenied />;
  if (!isMasterResource(resource)) return <StateBlock code="404" title={t('states.notFound.title')} description={t('states.notFound.route')} />;
  // the key gives each list its own filters and dialogs
  return <MasterList key={resource} resource={resource} />;
}

function MasterList({ resource }: { resource: MasterResource }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const [p, setP] = useState<MasterListParams>(INITIAL);
  const [form, setForm] = useState<{ record?: MasterRecord } | null>(null);
  const [toDeactivate, setToDeactivate] = useState<MasterRecord | null>(null);
  const q = useMasterRecords(resource, p);
  const setActive = useSetMasterRecordActive(resource);
  const set = (patch: Partial<MasterListParams>) => setP((x) => ({ ...x, page: 1, ...patch }));
  const { labelKey, parent } = RESOURCES[resource];
  const parents = useParents(parent);
  const title = t(labelKey);
  const creatable = canCreate(resource);
  const filtered = p.q.trim() !== '' || p.active !== INITIAL.active;
  const parentName = (r: MasterRecord) => {
    const ref = parent?.api?.read(r);
    return ref && (ref.name ?? parents.options?.find((o) => o.id === ref.id)?.label);
  };

  const activate = (record: MasterRecord) =>
    setActive.mutate({ record, active: true }, {
      onSuccess: () => {
        toast.show('ok', t('admin.activated', { code: record.code }));
        if (p.active !== 'all' && p.page > 1 && q.data?.results.length === 1) setP((x) => ({ ...x, page: x.page - 1 }));
      },
      onError: () => toast.show('bad', t('admin.errors.saveFailed')),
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
    ...(parent?.api ? [{ id: 'parent', header: t(parent.labelKey), cell: (r: MasterRecord) => <bdi>{parentName(r) ?? '—'}</bdi> }] : []),
    ...(resource === 'shifts'
      ? [{ id: 'hours', header: t('admin.fields.hours'), cell: (r: MasterRecord) => <bdi dir="ltr" className="mono">{shortTime(r.startsAt ?? '')} – {shortTime(r.endsAt ?? '')}</bdi> }]
      : []),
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
            {creatable && <Button variant="brand" icon={<Icon name="plus" />} onClick={() => setForm({})}>{t('admin.add')}</Button>}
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
      {parent && !parent.api && (
        <Callout tone="info" style={{ marginBottom: 12 }}>{t(creatable ? 'admin.noParent' : 'admin.noCreate', { field: t(parent.labelKey) })}</Callout>
      )}
      <FilterBar
        end={filtered && <ClearFilters onClick={() => setP(INITIAL)}>{t('common.filters.clear')}</ClearFilters>}
      >
        {/* display: a shared style for the header search hides every search field on phones */}
        <SearchInput value={p.q} onChange={(v) => set({ q: v })} placeholder={t('admin.search')} label={t('common.search')} style={{ display: 'block' }} />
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
                description={filtered ? t('common.filters.emptyHelp') : creatable ? t('admin.emptyHelp') : undefined}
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
        description={t('admin.deactivateBody')}
        confirmLabel={t('admin.deactivate')}
        cancelLabel={t('common.actions.cancel')}
        closeLabel={t('common.actions.close')}
        error={setActive.isError ? <SaveError error={setActive.error} /> : undefined}
      />
    </>
  );
}
