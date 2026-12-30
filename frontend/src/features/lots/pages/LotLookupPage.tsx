import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button, FilterSelect, Icon, PageHeader } from '@/design-system';
import { ApiErrorState, HoldTag, IntegrationQuestion, LotStatusTag, MockDataPill } from '@/components';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { lotKeys, lotService } from '../services/lotService';

type SearchBy = 'lot' | 'workOrder';

/** F12: opens a lot by its code, or lists the lots of a work order (`?workOrder=`). The API has no search by serial number or supplier lot. */
export function LotLookupPage() {
  const { t } = useI18n();
  const f = useFormat();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const workOrder = sp.get('workOrder')?.trim() ?? '';
  const [by, setBy] = useState<SearchBy>(workOrder ? 'workOrder' : 'lot');
  const [code, setCode] = useState(workOrder);
  // the address can change while the page is open: Back, or the search in the header
  const [shown, setShown] = useState(workOrder);
  if (shown !== workOrder) {
    setShown(workOrder);
    setCode(workOrder);
    setBy(workOrder ? 'workOrder' : 'lot');
  }
  const held = useQuery({ queryKey: lotKeys.held, queryFn: lotService.held });
  const go = (e: FormEvent) => {
    e.preventDefault();
    const v = code.trim();
    if (!v) return;
    if (by === 'workOrder') setSp({ workOrder: v });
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
          options={(['lot', 'workOrder'] as const).map((x) => ({ value: x, label: t(`traceability.searchBy.${x}`) }))}
        />
        <label className="search" style={{ flex: 1, maxWidth: 'none' }}>
          <span className="visually-hidden">{t(by === 'lot' ? 'lots.lookupLabel' : 'traceability.workOrderLabel')}</span>
          <Icon name="search" />
          <input className="mono" value={code} onChange={(e) => setCode(e.target.value)} placeholder={by === 'lot' ? 'LOT-24-1187' : 'WO-2026-3309'} dir="ltr" />
        </label>
        <Button type="submit" variant="primary" arrow>{t(by === 'lot' ? 'common.actions.open' : 'common.search')}</Button>
      </form>
      {workOrder && <WorkOrderLots code={workOrder} />}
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
      <IntegrationQuestion kind="contract">{t('lots.lookupFuture')}</IntegrationQuestion>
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
