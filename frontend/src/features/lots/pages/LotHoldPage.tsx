import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Fragment, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Button, ButtonLink, Callout, ConfirmDialog, Icon, PageHeader, Section, useToast, type IconName } from '@/design-system';
import { ApiErrorState, AuditTimeline, DefectStatusTag, HoldBanner, LotStatusTag, MockDataPill, PageSkeleton, RecordId, SeverityBadge } from '@/components';
import { LinkedCapas } from '@/features/capa/components/LinkedCapas';
import { LotNcrs } from '@/features/ncr/components/LotNcrs';
import { useLotNcrs, useNcrRights } from '@/features/ncr/hooks/useNcr';
import { LotReportButton } from '@/features/reports/components/LotReport';
import { useI18n } from '@/i18n';
import { isApiError } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { BACKEND_READY } from '@/lib/readiness';
import { lotKeys, lotService } from '../services/lotService';
import type { ChainNode } from '../types';

const chainLink = (n: ChainNode) =>
  n.kind === 'INSPECTION' ? `/inspections/${n.ref}` : n.kind === 'DEFECT' ? `/defects/${n.ref}` : n.kind === 'NCR' ? `/ncr/${n.ref}` : n.kind === 'CAPA' && BACKEND_READY.capa ? `/capa/${n.ref}` : undefined;

/** The server sends status codes in the chain; each kind of record has its own set of labels. */
const chainStatusKey = (n: ChainNode) => {
  if (n.kind === 'PLAN') return `enums.planStatus.${n.status}`;
  if (n.kind === 'INSPECTION') return n.status === 'IN_PROGRESS' ? 'enums.inspectionStatus.IN_PROGRESS' : `enums.outcome.${n.status}`;
  if (n.kind === 'DEFECT') return `enums.severity.${n.status}`;
  if (n.kind === 'RELEASE') return `enums.lotStatus.${n.status}`;
  return n.status;
};

/** F4.5 — Lot on hold: the hold record, containment, traceability chain and QM release. */
export function LotHoldPage() {
  const { code = '' } = useParams();
  const { t, tDynamic } = useI18n();
  const f = useFormat();
  const toast = useToast();
  const qc = useQueryClient();
  const ncr = useNcrRights();
  const [open, setOpen] = useState(false);
  // information only: the server accepts a release while an NCR is open (decision 10)
  const lotNcrs = useLotNcrs(ncr.view ? code : '');
  const openNcrs = lotNcrs.data?.results.filter((n) => n.status !== 'CLOSED') ?? [];
  const q = useQuery({ queryKey: lotKeys.detail(code), queryFn: () => lotService.get(code) });
  const release = useMutation({
    mutationFn: (reason: string) => lotService.release(code, reason, q.data?.version ?? 0),
    onSuccess: () => {
      setOpen(false);
      toast.show('ok', t('lots.released', { lot: code }));
      void qc.invalidateQueries({ queryKey: ['lots'] });
      void qc.invalidateQueries({ queryKey: ['metrics'] });
    },
  });
  if (q.isPending) return <PageSkeleton />;
  if (q.isError) return <ApiErrorState error={q.error} onRetry={() => void q.refetch()} backTo="/lots" />;
  const L = q.data;
  const held = L.status === 'HELD';
  const doneSteps = L.containment.filter((c) => c.done).length;

  const CHAIN_ICON: Record<ChainNode['kind'], IconName> = { PLAN: 'plan', INSPECTION: 'insp', DEFECT: 'defect', NCR: 'file', CAPA: 'capa', RELEASE: 'unlock' };
  const srcLink = L.hold ? (L.hold.trigger === 'INSPECTION_REJECTED' ? `/inspections/${L.hold.sourceRef}` : `/defects/${L.hold.sourceRef}`) : '';

  return (
    <>
      <PageHeader
        crumbsLabel={t('shell.breadcrumbs')}
        crumbs={[{ label: t('ui.p.nav_lots'), to: '/lots' }, { label: L.code }]}
        code="F4.5"
        eyebrow={t('ui.p.nav_lots')}
        title={<>{held ? t('ui.p.h_t') : t('lots.title')} · <span className="id">{L.code}</span></>}
        meta={<MockDataPill />}
        actions={
          <>
            <LotReportButton lot={L.code} signed={L.chain.some((n) => n.kind === 'INSPECTION' && (n.status === 'ACCEPTED' || n.status === 'REJECTED'))} />
            {held && (
              <Button variant="primary" size="lg" icon={<Icon name="unlock" />} disabled={!L.allowedActions.canRelease} title={!L.allowedActions.canRelease ? t('ui.p.h_release_only') : undefined} onClick={() => { release.reset(); setOpen(true); }}>{t('ui.p.h_release')}</Button>
            )}
          </>
        }
      />
      {L.release && (
        <Callout tone="ok" icon="unlock" title={`${t('ui.p.h_released')} · ${L.release.by}`} style={{ marginBottom: 16 }}>
          {`${L.release.reason} · ${f.dateTimeFull(L.release.at)}`}
        </Callout>
      )}
      {L.hold && (
        <HoldBanner
          released={!held}
          word={held ? t('ui.p.h_word') : t('ui.f4.ho.rel')}
          sub={t(`lots.trigger.${L.hold.trigger}`)}
          lotCode={L.code}
          detail={`${L.product.name} · ${f.number(L.quantity)} ${t('ui.p.i_units')}`}
        />
      )}
      {!L.hold && (
        <div className="ctxbar" style={{ marginBottom: 16 }}>
          <div className="ci lot"><span className="lbl">{t('ui.p.col_lot')}</span><b className="id">{L.code}</b></div>
          <div className="ci"><span className="lbl">{t('ui.p.col_product')}</span><b>{L.product.name}</b></div>
          <div className="ci"><span className="lbl">{t('ui.p.col_line')}</span><b>{L.line.name}</b></div>
          {L.workOrder && <div className="ci"><span className="lbl">{t('traceability.searchBy.workOrder')}</span><b><RecordId to={`/lots?workOrder=${encodeURIComponent(L.workOrder)}`}>{L.workOrder}</RecordId></b></div>}
          <div className="ci"><span className="lbl">{t('ui.f4.ho.aq')}</span><b>{f.number(L.quantity)}</b></div>
          <div className="ci"><span className="lbl">{t('ui.f4.dn.ls')}</span><b><LotStatusTag status={L.status} /></b></div>
        </div>
      )}
      {L.hold && (
        <div className="card" style={{ marginTop: 16 }}>
          <div className="card-h">
            <h2 className="h"><span className="n">00</span>{t('ui.f4.ho.rec')}</h2>
            <span className="sp" />
            <MockDataPill />
          </div>
          <div className="card-b">
            <dl className="kv kv2">
              <dt>{t('ui.f4.ho.trig')}</dt>
              <dd>{t(`lots.trigger.${L.hold.trigger}`)} · <RecordId to={srcLink}>{L.hold.sourceRef}</RecordId></dd>
              <dt>{t('ui.f4.ho.hr')}</dt>
              <dd>{L.hold.reason}</dd>
              <dt>{t('ui.f4.ho.aq')}</dt>
              <dd className="num">{f.number(L.hold.affectedQuantity)} {t('ui.p.i_units')}{L.hold.affectedQuantity === L.quantity ? ` · ${t('ui.f4.ho.whole')}` : ''}</dd>
              {L.workOrder && <><dt>{t('traceability.searchBy.workOrder')}</dt><dd><RecordId to={`/lots?workOrder=${encodeURIComponent(L.workOrder)}`}>{L.workOrder}</RecordId></dd></>}
              <dt>{t('ui.f4.ho.at')}</dt>
              <dd className="mono">{f.dateTimeFull(L.hold.heldAt)}</dd>
              <dt>{t('ui.f4.ho.by')}</dt>
              <dd>{L.hold.placedBy}</dd>
              <dt>{t('ui.f4.ho.resp')}</dt>
              <dd>{L.hold.responsible}</dd>
            </dl>
          </div>
        </div>
      )}
      <div className="grid hfx" style={{ gridTemplateColumns: '1fr 1fr', marginTop: 16, alignItems: 'start' }}>
        <Section flush no="C" title={t('ui.f4.ho.cont')} aside={L.containment.length ? <span className={`b ${doneSteps === L.containment.length ? 'ok' : 'warn'}`}><Icon name={doneSteps === L.containment.length ? 'checkc' : 'clock'} />{doneSteps === L.containment.length ? t('lots.stepDone') : t('ui.f4.ho.inprog')} · {doneSteps}/{L.containment.length}</span> : undefined}>
          <div className="grid" style={{ gap: 8 }}>
            {L.containment.length > 0 &&
              L.containment.map((c) => (
                <div key={c.id} className="row" style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 13.5 }}>
                  <span style={{ color: c.done ? 'var(--ok)' : 'var(--warn)', display: 'inline-flex' }} aria-label={c.done ? t('lots.stepDone') : t('lots.stepOpen')}><Icon name={c.done ? 'checkc' : 'clock'} /></span>
                  <span style={{ flex: 1 }}>{c.label}</span>
                  <span className="muted mono" style={{ fontSize: 12 }}>{c.done ? `${c.by} · ${f.time(c.at)}` : '—'}</span>
                </div>
              ))}
            <p className="help" style={{ margin: 0 }}>{t('lots.containmentDecision')}</p>
            {/* while the lot is held, the action is in "What to do next" */}
            <LotNcrs lot={L.code} canOpen={!held} />
            <LinkedCapas lot={L.code} />
          </div>
        </Section>
        <Section flush no="H" title={t('ui.f4.ho.hist')}>
          <AuditTimeline events={L.history.map((h) => ({ id: h.id, at: h.at, actor: h.actor, action: h.action, detail: h.ref, reason: h.reason }))} />
        </Section>
      </div>
      <div className="grid sampg" style={{ gridTemplateColumns: 'minmax(0,1.4fr) minmax(0,1fr)', marginTop: 16, alignItems: 'start' }}>
        <div className="grid">
          <div className="card">
            <div className="card-h">
              <h2 className="h"><span className="n">01</span>{t('ui.p.h_chain')}</h2>
              <span className="sp" />
              <MockDataPill />
            </div>
            <div className="card-b">
              <div className="chain">
                {L.chain.map((n, k) => {
                  const to = chainLink(n);
                  const cls = `nd${n.tone === 'bad' ? ' now' : n.status === '—' || n.tone === 'neutral' ? ' next' : ''}`;
                  const inner = (
                    <>
                      <div className="row" style={{ display: 'flex', gap: 6, color: 'var(--muted)' }}><Icon name={CHAIN_ICON[n.kind]} /></div>
                      <b style={{ display: 'block', fontSize: 12.5, marginTop: 6 }} className="id">{n.ref}</b>
                      <small className="muted">{tDynamic(chainStatusKey(n), n.status)}</small>
                    </>
                  );
                  return (
                    <Fragment key={`${n.kind}${n.ref}`}>
                      {k > 0 && <span className="ln" />}
                      {to ? <Link to={to} className={cls}>{inner}</Link> : <div className={cls}>{inner}</div>}
                    </Fragment>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="card">
            <div className="card-h">
              <h2 className="h"><span className="n">02</span>{t('ui.p.h_related')}</h2>
              <span className="sp" />
              <ButtonLink size="sm" variant="ghost" to={`/defects?lot=${L.code}`}>{t('common.actions.viewAll')}</ButtonLink>
            </div>
            {L.relatedDefects.length === 0 ? (
              <div className="card-b"><p className="help" style={{ margin: 0 }}>{t('lots.noDefects')}</p></div>
            ) : (
              L.relatedDefects.map((d) => (
                <Link key={d.ref} to={`/defects/${d.ref}`} className="sq" style={{ border: 0, borderBottom: '1px solid var(--line)', borderRadius: 0, background: 'none', textDecoration: 'none', color: 'inherit' }}>
                  <span className="qi" style={{ background: 'var(--neutral-soft)' }}><Icon name="defect" /></span>
                  <div>
                    <b><span className="id">{d.ref}</span> · {d.title}</b>
                    <small><SeverityBadge severity={d.severity} /> · {f.dateTime(d.detectedAt)}</small>
                  </div>
                  <DefectStatusTag status={d.status as never} />
                </Link>
              ))
            )}
          </div>
        </div>
        <div className="card">
          <div className="card-h"><h2 className="h">{t('ui.p.h_next')}</h2></div>
          <div className="card-b grid" style={{ gap: 12 }}>
            {held ? (
              <>
                <p style={{ margin: 0, fontSize: 14 }}>{t('ui.p.h_next_v')}</p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <LotStatusTag status={L.status} />
                  {L.ncrRef && <RecordId to={`/ncr/${L.ncrRef}`}>{L.ncrRef}</RecordId>}
                </div>
                {ncr.open && <ButtonLink variant="secondary" size="lg" block icon={<Icon name="file" />} to={`/ncr/new?lot=${encodeURIComponent(L.code)}`}>{t('ncr.open')}</ButtonLink>}
                {!L.allowedActions.canRelease && (
                  <div className="row" style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12.5, color: 'var(--muted)' }}><Icon name="lock" size={14} />{t('ui.p.h_release_only')}</div>
                )}
              </>
            ) : (
              <p className="help" style={{ margin: 0 }}>{t('lots.noAction')}</p>
            )}
            <ButtonLink to="/inspections" variant="ghost">{t('inspections.complete.backToSchedule')}</ButtonLink>
          </div>
        </div>
      </div>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={(reason) => release.mutate(reason)}
        busy={release.isPending}
        title={t('lots.releaseTitle', { lot: L.code })}
        description={t('lots.releaseBody')}
        tone="warn"
        icon={<Icon name="unlock" size={20} />}
        confirmLabel={t('lots.releaseConfirm')}
        confirmVariant="danger"
        cancelLabel={t('common.actions.cancel')}
        closeLabel={t('common.actions.close')}
        reason={{ label: t('lots.releaseReason'), help: t('lots.releaseReasonHelp'), requiredMessage: t('common.validation.required') }}
        acknowledgement={L.containment.length > 0 ? t('lots.releaseAck', { done: doneSteps, total: L.containment.length }) : t('lots.releaseAckAll')}
        error={
          release.isError && (
            <Callout tone="bad" role="alert" title={isApiError(release.error) && release.error.kind === 'conflict' ? t('lots.releaseConflict') : t('states.error.title')}>
              {isApiError(release.error) && release.error.kind === 'conflict' ? t('states.conflict.body') : t('states.error.body')}
            </Callout>
          )
        }
      >
        {openNcrs.length > 0 && (
          <Callout tone="warn" title={t('lots.releaseOpenNcrs', { n: f.number(openNcrs.length) })}>
            {t('lots.releaseOpenNcrsBody')} {openNcrs.slice(0, 5).map((n, i) => <Fragment key={n.reference}>{i > 0 && ', '}<bdi className="id">{n.reference}</bdi></Fragment>)}{openNcrs.length > 5 && '…'}
          </Callout>
        )}
      </ConfirmDialog>
    </>
  );
}
