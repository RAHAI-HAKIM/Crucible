import { Link, useParams } from 'react-router';
import { Breadcrumbs, Button, ButtonLink, Icon, StateBlock } from '@/design-system';
import { ApiErrorState, IntegrationQuestion, LotStatusTag, MockDataPill, OutcomeTag, PageSkeleton, RecordId } from '@/components';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { useInspection, useResults } from '../hooks/useInspectionQueries';

/** F4.4b — Signed outcome (.confirm). A rejected lot is on hold; the next step is explicit. */
export function InspectionCompletePage() {
  const { id = '' } = useParams();
  const { t } = useI18n();
  const f = useFormat();
  const ins = useInspection(id);
  const res = useResults(id);
  if (ins.isPending) return <PageSkeleton />;
  if (ins.isError) return <ApiErrorState error={ins.error} onRetry={() => void ins.refetch()} />;
  const i = ins.data;
  if (!i.signature)
    return (
      <div className="card blueprint">
        <StateBlock
          tone="warn"
          icon={<Icon name="sign" size={26} />}
          title={t('inspections.complete.notSigned')}
          description={t('inspections.complete.notSignedBody')}
          actions={<ButtonLink variant="primary" to={`/inspections/${id}/review`}>{t('ui.p.x_review')}</ButtonLink>}
        />
      </div>
    );
  const rej = i.signature.decision === 'REJECTED';
  const defs = (res.data?.units ?? []).flatMap((u) => u.results.map((r) => r.defectRef)).filter((x): x is string => !!x);
  return (
    <>
      <Breadcrumbs label={t('shell.breadcrumbs')} items={[{ label: t('ui.p.nav_insp'), to: '/inspections' }, { label: i.id, to: `/inspections/${id}` }, { label: t('ui.f4.dn.done') }]} />
      <div style={{ height: 16, display: 'flex', justifyContent: 'flex-end' }}><MockDataPill /></div>
      <div className="confirm" role="status">
        <div className="cf-l blueprint" style={{ backgroundColor: rej ? '#5A1218' : 'var(--navy)' }}>
          {rej ? (
            <span style={{ display: 'inline-grid', placeItems: 'center', width: 56, height: 56, border: '2px solid #F0868E', borderRadius: '50%', color: '#F0868E' }}><Icon name="hold" /></span>
          ) : (
            <svg className="check-anim" viewBox="0 0 56 56" aria-hidden><circle cx="28" cy="28" r="26" /><path d="m17 29 7 7 15-16" /></svg>
          )}
          <div style={{ font: '600 30px/1 var(--f-disp)', textTransform: 'uppercase', marginTop: 18, letterSpacing: '.02em' }}>{rej ? t('ui.f4.dn.rej') : t('ui.f4.dn.acc')}</div>
          <div className="cf-ref">{i.id}</div>
          <p style={{ color: '#C9C5BE', margin: 0, maxWidth: '46ch' }}>{rej ? t('ui.f4.dn.rejB') : t('ui.f4.dn.accB')}</p>
          <div className="row" style={{ display: 'flex', marginTop: 22, gap: 18, fontSize: 12.5, color: '#9AA0A6', flexWrap: 'wrap' }}>
            <span><Icon name="sign" size={14} /> {i.signature.by.name}{i.signature.by.roleLabel ? ` · ${i.signature.by.roleLabel}` : ''}</span>
            <span><Icon name="clock" size={14} /> {f.dateTimeFull(i.signature.at)}</span>
            <span><Icon name="server" size={14} /> {t('ui.f4.dn.srv')}</span>
          </div>
        </div>
        <div className="cf-r">
          <span className="lbl">{t('ui.f4.dn.sum')}</span>
          <dl className="kv">
            <dt>{t('ui.p.col_lot')}</dt><dd><RecordId to={`/lots/${i.lot.code}`}>{i.lot.code}</RecordId> · {i.product.name}</dd>
            <dt>{t('ui.f4.dn.ui')}</dt><dd className="num">{i.progress.unitsComplete} / {i.progress.unitsTotal}</dd>
            <dt>{t('ui.f4.rv.ncu')}</dt><dd className="num">{i.progress.failedUnits} · Ac {i.sampling.acceptanceNumber} / Re {i.sampling.rejectionNumber}</dd>
            <dt>{t('ui.f4.dn.dec')}</dt><dd><OutcomeTag outcome={i.signature.decision} /></dd>
            <dt>{t('ui.f4.dn.ls')}</dt><dd><LotStatusTag status={i.lot.status} /></dd>
          </dl>
          <span className="lbl">{t('ui.f4.dn.links')}</span>
          {defs.map((d) => (
            <Link key={d} className="linkcard" to={`/defects/${d}`}>
              <Icon name="defect" />
              <span><b className="id">{d}</b><small>{t('ui.f4.dn.def')}</small></span>
              <Icon name="arrow" className="go flip" />
            </Link>
          ))}
          {rej && (
            <Link className="linkcard" to={`/lots/${i.lot.code}`}>
              <Icon name="hold" />
              <span><b><span className="id">{i.lot.code}</span> · {t('ui.p.h_word')}</b><small>{t('ui.f4.dn.aqm')}</small></span>
              <Icon name="arrow" className="go flip" />
            </Link>
          )}
          <div className="row" style={{ display: 'flex', marginTop: 8, flexWrap: 'wrap', gap: 8 }}>
            <ButtonLink variant="primary" to={`/inspections/${id}`} icon={<Icon name="eye" />}>{t('ui.f4.dn.view')}</ButtonLink>
            <Button variant="secondary" icon={<Icon name="download" />} disabled title={t('ui.f4.dt.expTbc')}>{t('ui.f4.dn.exp')}</Button>
            <ButtonLink variant="secondary" to={`/lots/${i.lot.code}`} icon={<Icon name="lot" />}>{t('ui.f4.dn.trace')}</ButtonLink>
            <ButtonLink variant="ghost" to="/inspections" icon={<Icon name="list" />}>{t('inspections.complete.backToSchedule')}</ButtonLink>
          </div>
          {rej && <IntegrationQuestion>{t('inspections.complete.holdDecision')}</IntegrationQuestion>}
        </div>
      </div>
    </>
  );
}
