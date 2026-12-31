import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button, FilterSelect, Icon, PageHeader, Pagination } from '@/design-system';
import { BACKEND_READY } from '@/lib/readiness';
import { ApiErrorState, HoldTag, IntegrationQuestion, LotStatusTag, MockDataPill } from '@/components';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { lotKeys, lotService, type LotSearchKey } from '../services/lotService';

/** the lists kept in the address, so that Back and a copied link work; a lot code opens its page instead */
const LISTS = ['workOrder', 'serial', 'supplierLot'] as const;
type List = (typeof LISTS)[number];
type SearchBy = 'lot' | List;
const HINT: Record<SearchBy, string> = { lot: 'LOT-24-1187', workOrder: 'WO-2026-3309', serial: 'SN-000123', supplierLot: 'SL-000123' };
const needsServer = (x: SearchBy) => (x === 'serial' || x === 'supplierLot') && !BACKEND_READY.lotSearch;

/** F12: opens a lot by its code, or lists the lots of a work order, a serial number or a supplier lot (`?workOrder=`…). */
export function LotLookupPage() {
  const { t } = useI18n();
  const f = useFormat();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const list = LISTS.find((x) => !needsServer(x) && sp.get(x)?.trim());
  const value = (list && sp.get(list)?.trim()) ?? '';
  const [by, setBy] = useState<SearchBy>(list ?? 'lot');
  const [code, setCode] = useState(value);
  // the address can change while the page is open: Back, or the search in the header
  const address = `${list}=${value}`;
  const [shown, setShown] = useState(address);
  if (shown !== address) {
    setShown(address);
    setCode(value);
    setBy(list ?? 'lot');
  }
  const held = useQuery({ queryKey: lotKeys.held, queryFn: lotService.held });
  const go = (e: FormEvent) => {
    e.preventDefault();
    const v = code.trim();
    if (!v) return;
    if (by !== 'lot') setSp({ [by]: v });
    else nav(`/lots/${encodeURIComponent(v.toUpperCase())}`);
  };
  return (
    <>
      <PageHeader code="F12" title={t('ui.p.nav_lots')} meta={<MockDataPill />} />
      <form onSubmit={go} className="filters glass" style={{ maxWidth: 640 }}>
        <FilterSelect
          label={t('traceability.by')}
          value={by}
          neutralValue={by}
          onChange={(v) => { setBy(v as SearchBy); setCode(''); }}
          options={(['lot', ...LISTS] as const).map((x) => ({ value: x, label: t(`traceability.searchBy.${x}`) + (needsServer(x) ? ` (${t('future.short')})` : ''), disabled: needsServer(x) }))}
        />
        <label className="search" style={{ flex: 1, maxWidth: 'none' }}>
          <span className="visually-hidden">{t(by === 'lot' ? 'lots.lookupLabel' : by === 'workOrder' ? 'traceability.workOrderLabel' : `traceability.searchBy.${by}`)}</span>
          <Icon name="search" />
          <input className="mono" value={code} onChange={(e) => setCode(e.target.value)} placeholder={HINT[by]} dir="ltr" />
        </label>
        <Button type="submit" variant="primary" arrow>{t(by === 'lot' ? 'common.actions.open' : 'common.search')}</Button>
      </form>
      {list === 'workOrder' && <WorkOrderLots code={value} />}
      {(list === 'serial' || list === 'supplierLot') && <LotSearchResults key={value} by={list} value={value} />}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-h">
          <h2 className="h"><span className="n">01</span>{t('lots.heldList')}</h2>
          <span className="sp" />
          {held.data && <span className="b hold"><Icon name="hold" />{held.data.length}</span>}
        </div>
        {held.isPending ? (
          <div className="card-b"><div className="sk" style={{ height: 120 }} /></div>
        ) : held.isError ? (
          <ApiErrorState error={held.error} onRetry={() => void held.refetch()} compact />
        ) : held.data.length === 0 ? (
          <div className="empty"><Icon name="checkc" /><h3>{t('lots.noneHeld')}</h3></div>
        ) : (
          held.data.map((l) => (
            <Link key={l.code} to={`/lots/${l.code}`} className="sq" style={{ border: 0, borderBottom: '1px solid var(--line)', borderRadius: 0, background: 'none' }}>
              <span className="qi" style={{ background: 'var(--bad-fill)', color: '#fff' }}><Icon name="hold" /></span>
              <div>
                <b><span className="id">{l.code}</span> · {l.product.name} · {l.line.name}</b>
                <small>{l.reason} · {f.relative(l.heldAt)}</small>
              </div>
              <HoldTag />
            </Link>
          ))
        )}
      </div>
      <IntegrationQuestion kind="contract">{t(BACKEND_READY.lotSearch ? 'lots.lookupHelp' : 'lots.lookupFuture')}</IntegrationQuestion>
    </>
  );
}

function WorkOrderLots({ code }: { code: string }) {
  const { t } = useI18n();
  const f = useFormat();
  const q = useQuery({ queryKey: lotKeys.ofWorkOrder(code), queryFn: () => lotService.ofWorkOrder(code) });
  return (
    <section className="card" style={{ marginBottom: 16 }} aria-label={t('traceability.ofWorkOrder', { code })}>
      <div className="card-h">
        <h2 className="h" style={{ overflowWrap: 'anywhere' }}>{t('traceability.ofWorkOrder', { code: `\u2068${code}\u2069` })}</h2>
        <span className="sp" />
        {q.data && q.data.length > 0 && <span className="b">{f.number(q.data.length)}</span>}
      </div>
      {q.isPending ? (
        <div className="card-b"><div className="sk" style={{ height: 80 }} /></div>
      ) : q.isError ? (
        <ApiErrorState error={q.error} onRetry={() => void q.refetch()} compact />
      ) : q.data.length === 0 ? (
        <div className="empty" role="status"><Icon name="search" /><h3>{t('traceability.empty')}</h3><p>{t('traceability.emptyWorkOrder')}</p></div>
      ) : (
        q.data.map((l) => (
          <Link key={l.code} to={`/lots/${encodeURIComponent(l.code)}`} className="sq" style={{ border: 0, borderBottom: '1px solid var(--line)', borderRadius: 0, background: 'none' }}>
            <span className="qi" style={{ background: 'var(--neutral-soft)' }}><Icon name="lot" /></span>
            <div>
              <b className="id">{l.code}</b>
              <small>{f.number(l.quantity)} {t('ui.p.i_units')}{l.producedAt && ` · ${f.date(l.producedAt)}`}</small>
            </div>
            <LotStatusTag status={l.status} />
          </Link>
        ))
      )}
    </section>
  );
}

/** Waits for `GET /lots/search` (lib/readiness.ts). The same number can be on several lots, so it always gives a list. */
export function LotSearchResults({ by, value }: { by: LotSearchKey; value: string }) {
  const { t } = useI18n();
  const f = useFormat();
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: lotKeys.search(by, value, page), queryFn: () => lotService.search(by, value, page) });
  const title = `${t(`traceability.searchBy.${by}`)} \u2068${value}\u2069`;
  return (
    <section className="card" style={{ marginBottom: 16 }} aria-label={title}>
      <div className="card-h">
        <h2 className="h" style={{ overflowWrap: 'anywhere' }}>{title}</h2>
        <span className="sp" />
        {q.data && q.data.count > 0 && <span className="b">{f.number(q.data.count)}</span>}
      </div>
      {q.isPending ? (
        <div className="card-b"><div className="sk" style={{ height: 80 }} /></div>
      ) : q.isError ? (
        <ApiErrorState error={q.error} onRetry={() => void q.refetch()} compact />
      ) : q.data.results.length === 0 ? (
        <div className="empty" role="status"><Icon name="search" /><h3>{t('traceability.empty')}</h3></div>
      ) : (
        <>
          {q.data.results.map((l) => (
            <Link key={l.code} to={`/lots/${encodeURIComponent(l.code)}`} className="sq" style={{ border: 0, borderBottom: '1px solid var(--line)', borderRadius: 0, background: 'none' }}>
              <span className="qi" style={{ background: 'var(--neutral-soft)' }}><Icon name="lot" /></span>
              <div>
                <b><span className="id">{l.code}</span> · <bdi>{l.product.name}</bdi></b>
                <small><bdi className="id">{l.workOrder ?? l.supplierLot}</bdi> · {f.number(l.quantity)} {t('ui.p.i_units')}{l.producedAt && ` · ${f.date(l.producedAt)}`}</small>
              </div>
              <LotStatusTag status={l.status} />
            </Link>
          ))}
          {q.data.count > q.data.pageSize && (
            <Pagination
              page={q.data.page}
              pageSize={q.data.pageSize}
              count={q.data.count}
              onPageChange={setPage}
              summary={t('common.pagination.summary', { from: (q.data.page - 1) * q.data.pageSize + 1, to: Math.min(q.data.count, q.data.page * q.data.pageSize), total: q.data.count })}
              prevLabel={t('common.pagination.prev')}
              nextLabel={t('common.pagination.next')}
            />
          )}
        </>
      )}
    </section>
  );
}
