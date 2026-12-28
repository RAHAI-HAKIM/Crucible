import { useState } from 'react';
import { ClearFilters, DataTable, FilterBar, FilterSelect, Pagination, Section, StateBlock, type Column } from '@/design-system';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { useBackupRuns } from '../hooks/useBackup';
import { endMissing, safeCode, shownStatus } from '../rules';
import { RUN_STATUSES, type BackupLocation, type BackupRun, type RunFilter } from '../types';
import { BackupLoadError } from './BackupErrors';
import { DurationText, LocationText, RestoreTestText, RunStatusTag } from './BackupParts';

/** Only what the server recorded, in the server's order. `location`: the present one; a run shows its own only when it differs. */
export function HistorySection({ location }: { location: BackupLocation | null }) {
  const { t } = useI18n();
  const f = useFormat();
  const [status, setStatus] = useState<RunFilter>('all');
  const [page, setPage] = useState(1);
  const q = useBackupRuns(status, page);
  const filter = (v: RunFilter) => {
    setStatus(v);
    setPage(1);
  };
  const clear = <ClearFilters onClick={() => filter('all')}>{t('common.filters.clear')}</ClearFilters>;

  const columns: Column<BackupRun>[] = [
    { id: 'ref', header: t('backup.title'), primary: true, cell: (r) => <b className="id" style={{ overflowWrap: 'anywhere' }}><bdi>{r.ref}</bdi></b> },
    {
      id: 'status', header: t('backup.history.status'), badge: true,
      cell: (r) => <RunStatusTag run={r} />,
    },
    {
      id: 'started', header: t('backup.startedAt'),
      cell: (r) => (
        <>
          {f.dateTimeFull(r.startedAt)}
          {safeCode(r.errorCode) && <small className="muted" style={{ display: 'block' }}>{t('backup.errorCode')} · <bdi>{safeCode(r.errorCode)}</bdi></small>}
          {r.location && r.location.label !== location?.label && <small className="muted" style={{ display: 'block' }}>{t('backup.location')} · <LocationText location={r.location} /></small>}
          {endMissing(r) && <small className="muted" style={{ display: 'block' }}>{t('backup.noEnd')}</small>}
        </>
      ),
    },
    { id: 'duration', header: t('backup.duration'), cell: (r) => <DurationText run={r} /> },
    { id: 'size', header: t('backup.size'), cell: (r) => (r.sizeBytes === null ? '—' : <bdi style={{ whiteSpace: 'nowrap' }}>{f.fileSize(r.sizeBytes)}</bdi>) },
    { id: 'test', header: t('backup.test.label'), cell: (r) => (shownStatus(r) === 'completed' ? <RestoreTestText test={r.restoreTest} /> : '—') },
  ];

  return (
    <Section id="history" title={t('backup.sections.history')} pad={false}>
      {q.isError ? (
        <BackupLoadError error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <>
          <div style={{ padding: '12px 16px 0' }}>
            <FilterBar end={status !== 'all' && clear}>
              <FilterSelect
                label={t('backup.history.status')}
                value={status}
                onChange={(v) => filter(v as RunFilter)}
                options={[{ value: 'all', label: t('common.filters.all') }, ...RUN_STATUSES.map((x) => ({ value: x, label: t(`backup.status.${x}`) }))]}
              />
            </FilterBar>
          </div>
          <DataTable
            caption={t('backup.sections.history')}
            columns={columns}
            rows={q.data?.results}
            rowKey={(r) => r.ref}
            loading={q.isPending}
            rowFlag={(r) => (r.status === 'failed' ? 'bad' : undefined)}
            empty={
              <StateBlock
                compact
                title={t(status === 'all' ? 'backup.history.empty' : 'backup.history.emptyFiltered')}
                description={t(status === 'all' ? 'backup.history.emptyHelp' : 'common.filters.emptyHelp')}
                actions={status === 'all' ? undefined : clear}
              />
            }
            footer={
              q.data && q.data.count > 0 ? (
                <Pagination
                  page={q.data.page}
                  pageSize={q.data.pageSize}
                  count={q.data.count}
                  onPageChange={setPage}
                  summary={t('common.pagination.summary', { from: (q.data.page - 1) * q.data.pageSize + 1, to: Math.min(q.data.count, q.data.page * q.data.pageSize), total: q.data.count })}
                  prevLabel={t('common.pagination.prev')}
                  nextLabel={t('common.pagination.next')}
                />
              ) : undefined
            }
          />
        </>
      )}
    </Section>
  );
}
