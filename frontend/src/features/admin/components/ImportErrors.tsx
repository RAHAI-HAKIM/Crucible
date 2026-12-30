import { useState } from 'react';
import { DataTable, Pagination, type Column } from '@/design-system';
import { useI18n } from '@/i18n';
import type { ImportRowError } from '../types';

const PAGE_SIZE = 20;

/** The rows the server refused. The whole list is already here, so the pages are cut in the browser. */
export function ImportErrors({ errors }: { errors: ImportRowError[] }) {
  const { t, tDynamic } = useI18n();
  // the server's own message is in English only: it is shown for a code without a translation
  const messageOf = (e: ImportRowError) => (e.code === 'invalid' && e.field === 'opened_at' ? t('admin.import.codes.date') : tDynamic(`admin.import.codes.${e.code}`, e.message || e.code));
  const [page, setPage] = useState(1);
  const from = (page - 1) * PAGE_SIZE;
  const rows = errors.slice(from, from + PAGE_SIZE).map((e, i) => ({ ...e, key: String(from + i) }));

  const columns: Column<(typeof rows)[number]>[] = [
    { id: 'row', header: t('admin.import.cols.row'), primary: true, width: '90px', cell: (e) => <b className="mono">{e.row ?? '—'}</b> },
    { id: 'field', header: t('admin.import.cols.field'), cell: (e) => (e.field ? <bdi className="mono">{e.field}</bdi> : '—') },
    { id: 'message', header: t('admin.import.cols.message'), cell: (e) => <bdi>{messageOf(e)}</bdi> },
  ];

  return (
    <DataTable
      caption={t('admin.import.errorsTitle')}
      columns={columns}
      rows={rows}
      rowKey={(e) => e.key}
      footer={
        errors.length > PAGE_SIZE ? (
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            count={errors.length}
            onPageChange={setPage}
            summary={t('common.pagination.summary', { from: from + 1, to: from + rows.length, total: errors.length })}
            prevLabel={t('common.pagination.prev')}
            nextLabel={t('common.pagination.next')}
          />
        ) : undefined
      }
    />
  );
}
