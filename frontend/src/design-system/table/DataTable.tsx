import { Fragment, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from '@/lib/utils/cx';
import { Skeleton } from '../feedback/Feedback';
import { Icon } from '../icons/Icon';

export interface Column<T> {
  id: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** server ordering field; presence makes the column sortable */
  sortKey?: string;
  align?: 'start' | 'end' | 'center' | 'num';
  width?: string;
  /** shown as the record title in the stacked (phone) card */
  primary?: boolean;
  /** shown at the top-end of the stacked card (status) */
  badge?: boolean;
  /** the cell has its own link or button to the record, so the stacked card around it is not a second one */
  action?: boolean;
  hideOnMobile?: boolean;
  /** two-line cell (.two: bold + small) */
  two?: boolean;
}

export interface SortState {
  key: string;
  dir: 'asc' | 'desc';
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  caption: string;
  loading?: boolean;
  sort?: SortState;
  onSortChange?: (s: SortState) => void;
  onRowClick?: (row: T) => void;
  selectedKey?: string | null;
  rowFlag?: (row: T) => 'bad' | undefined;
  empty?: ReactNode;
  footer?: ReactNode;
}

/** One table for every feature (.tb): sortable, keyboard-operable rows, stacked cards (.mcard) on phones. */
export function DataTable<T>({
  columns, rows, rowKey, caption, loading, sort, onSortChange, onRowClick, selectedKey, rowFlag, empty, footer,
}: DataTableProps<T>) {
  const toggleSort = (key: string) => onSortChange?.({ key, dir: sort?.key === key && sort.dir === 'asc' ? 'desc' : 'asc' });

  const onKey = (e: KeyboardEvent<HTMLElement>, row: T) => {
    if (onRowClick && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      onRowClick(row);
    }
  };
  const alignCls = (c: Column<T>) => (c.align === 'end' || c.align === 'num' ? 'r' : undefined);
  const primary = columns.find((c) => c.primary) ?? columns[0];
  const badge = columns.find((c) => c.badge);
  const cardButton = onRowClick && !columns.some((c) => c.action && !c.hideOnMobile);
  const rest = columns.filter((c) => c !== primary && c !== badge && !c.hideOnMobile);

  return (
    <>
      <div className="tbl-w resp">
        <table className="tb">
          <caption className="visually-hidden">{caption}</caption>
          <thead>
            <tr>
              {columns.map((c) => {
                const active = sort?.key === c.sortKey;
                return (
                  <th
                    key={c.id}
                    scope="col"
                    style={c.width ? { width: c.width } : undefined}
                    className={alignCls(c)}
                    aria-sort={active ? (sort?.dir === 'asc' ? 'ascending' : 'descending') : c.sortKey ? 'none' : undefined}
                  >
                    {c.sortKey && onSortChange ? (
                      <button type="button" className={active ? 'on' : undefined} onClick={() => toggleSort(c.sortKey as string)}>
                        {c.header}
                        <Icon name={active ? (sort?.dir === 'asc' ? 'up' : 'down') : 'sort'} />
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {loading &&
              Array.from({ length: 6 }, (_, i) => (
                <tr key={`sk${i}`} aria-hidden style={{ cursor: 'default' }}>
                  {columns.map((c) => (
                    <td key={c.id}>
                      <Skeleton height={14} />
                    </td>
                  ))}
                </tr>
              ))}
            {!loading &&
              rows?.map((row) => {
                const key = rowKey(row);
                return (
                  <tr
                    key={key}
                    className={cx(rowFlag?.(row) === 'bad' && 'crit', selectedKey === key && 'on')}
                    aria-selected={selectedKey != null ? selectedKey === key : undefined}
                    tabIndex={onRowClick ? 0 : undefined}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    onKeyDown={(e) => onKey(e, row)}
                    style={onRowClick ? undefined : { cursor: 'default' }}
                  >
                    {columns.map((c) => (
                      <td key={c.id} className={cx(alignCls(c), c.two && 'two')}>
                        {c.cell(row)}
                      </td>
                    ))}
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
      <div className="cards-only" style={{ padding: 12 }}>
        {!loading &&
          rows?.map((row) => {
            const key = rowKey(row);
            return (
              <div
                key={key}
                className="mcard"
                role={cardButton ? 'button' : undefined}
                tabIndex={cardButton ? 0 : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={cardButton ? (e) => onKey(e, row) : undefined}
                style={rowFlag?.(row) === 'bad' ? { borderInlineStart: '3px solid var(--bad-fill)' } : undefined}
              >
                <div className="top">
                  <span>{primary?.cell(row)}</span>
                  {badge?.cell(row)}
                </div>
                <small className="muted" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 10px' }}>
                  {rest.map((c) => (
                    <Fragment key={c.id}>
                      <span>
                        <span className="visually-hidden">{c.header}: </span>
                        {c.cell(row)}
                      </span>
                    </Fragment>
                  ))}
                </small>
              </div>
            );
          })}
      </div>
      {!loading && rows && rows.length === 0 && empty}
      {footer}
    </>
  );
}

export interface PaginationProps {
  page: number;
  pageSize: number;
  count: number;
  onPageChange: (p: number) => void;
  summary: string;
  prevLabel: string;
  nextLabel: string;
}

/** Pager (.pager). */
export function Pagination({ page, pageSize, count, onPageChange, summary, prevLabel, nextLabel }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const list = Array.from({ length: pages }, (_, i) => i + 1).filter((p) => p === 1 || p === pages || Math.abs(p - page) <= 1);
  return (
    <nav className="pager" aria-label={summary}>
      <span>{summary}</span>
      <span className="sp" />
      <button type="button" className="pn" aria-label={prevLabel} disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
        <Icon name="back" className="flip" />
      </button>
      {list.map((p, i) => (
        <Fragment key={p}>
          {i > 0 && (list[i - 1] as number) < p - 1 && <span aria-hidden>…</span>}
          <button type="button" className={cx('pn', p === page && 'on')} aria-current={p === page ? 'page' : undefined} onClick={() => onPageChange(p)}>
            {p}
          </button>
        </Fragment>
      ))}
      <button type="button" className="pn" aria-label={nextLabel} disabled={page >= pages} onClick={() => onPageChange(page + 1)}>
        <Icon name="arrow" className="flip" />
      </button>
    </nav>
  );
}
