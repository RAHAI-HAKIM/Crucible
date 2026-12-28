import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button, Icon, PageHeader } from '@/design-system';
import { ApiErrorState, HoldTag, IntegrationQuestion, MockDataPill } from '@/components';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { lotKeys, lotService } from '../services/lotService';

/** Lot lookup entry point (full lot traceability search belongs to a later release). */
export function LotLookupPage() {
  const { t } = useI18n();
  const f = useFormat();
  const nav = useNavigate();
  const [code, setCode] = useState('');
  const held = useQuery({ queryKey: lotKeys.held, queryFn: lotService.held });
  const go = (e: FormEvent) => {
    e.preventDefault();
    if (code.trim()) nav(`/lots/${code.trim().toUpperCase()}`);
  };
  return (
    <>
      <PageHeader crumbsLabel={t('shell.breadcrumbs')} crumbs={[{ label: t('ui.p.nav_lots') }]} code="F4.5" eyebrow={t('ui.p.nav_lots')} title={`${t('lots.lookupTitle')} ${t('lots.lookupTitle2')}`} meta={<MockDataPill />} />
      <form onSubmit={go} className="filters glass" style={{ maxWidth: 640 }}>
        <label className="search" style={{ flex: 1, maxWidth: 'none' }}>
          <span className="visually-hidden">{t('lots.lookupLabel')}</span>
          <Icon name="search" />
          <input className="mono" value={code} onChange={(e) => setCode(e.target.value)} placeholder="LOT-24-1187" />
        </label>
        <Button type="submit" variant="primary" arrow>{t('common.actions.open')}</Button>
      </form>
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
