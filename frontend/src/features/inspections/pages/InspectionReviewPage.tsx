import { useState } from 'react';
import { OFFLINE_QUEUE_ENABLED } from '@/lib/api/config';
import { useNavigate, useParams } from 'react-router';
import { Button, ButtonLink, Callout, Field, Icon, PageHeader, StateBlock, Textarea } from '@/design-system';
import { ApiErrorState, MockDataPill, PageSkeleton, RecordId, ServerTag } from '@/components';
import { useAuth } from '@/features/auth';
import { useI18n } from '@/i18n';
import { IS_MOCK } from '@/lib/api';
import { useNetwork } from '@/lib/offline';
import { InspectionContextBar, InspectionStepper } from '../components/InspectionChrome';
import { PinSignatureDialog } from '../components/PinSignatureDialog';
import { useInspection, useMockFill, useRecommendation, useSign } from '../hooks/useInspectionQueries';

/** F4.4 — Review results, show the backend recommendation, confirm with PIN. */
export function InspectionReviewPage() {
  const { id = '' } = useParams();
  // Keyed by inspection: moving to another inspection remounts the review, so the chosen decision, the
  // override reason, the PIN dialog and any mutation error never carry over (Stage 6.1.1).
  return <InspectionReview key={id} id={id} />;
}

function InspectionReview({ id }: { id: string }) {
  const { t } = useI18n();
  const nav = useNavigate();
  const { user, can } = useAuth();
  // read-only viewers (auditor, decision 22) get no links into data entry
  const canEnter = can('inspection.execute');
  const { online } = useNetwork();
  const ins = useInspection(id);
  const reco = useRecommendation(id);
  const sign = useSign(id);
  const fill = useMockFill(id);
  const [pinOpen, setPinOpen] = useState(false);
  const [choice, setChoice] = useState<'ACCEPTED' | 'REJECTED' | null>(null);
  const [overrideReason, setOverrideReason] = useState('');

  if (ins.isPending) return <PageSkeleton />;
  if (ins.isError) return <ApiErrorState error={ins.error} onRetry={() => void ins.refetch()} backTo="/inspections" />;
  const i = ins.data;
  if (i.status === 'COMPLETED')
    return <StateBlock code="✓" title={t('inspections.exec.signedTitle')} description={t('inspections.exec.signedBody', { id: i.id })} actions={<ButtonLink variant="primary" to={`/inspections/${id}/complete`}>{t('inspections.review.viewOutcome')}</ButtonLink>} />;
  const r = reco.data;
  const p = i.progress;
  const ready = r?.status === 'ACCEPT' || r?.status === 'REJECT';
  const proposed = r?.status === 'REJECT' ? 'REJECTED' : 'ACCEPTED';
  // Signing does not imply overriding: the server says who may choose the other decision (QM only).
  const canOverride = i.allowedActions.canOverride === true;
  const decision = (canOverride ? choice : null) ?? proposed;
  const overriding = ready && canOverride && decision !== proposed;
  const canSign = i.allowedActions.canSign && ready && online && (!overriding || overrideReason.trim() !== '');

  const completion = p.unitsTotal ? Math.round(((p.unitsTotal - (r?.incompleteUnits ?? p.remainingUnits)) / p.unitsTotal) * 100) : 0;
  const recRej = r?.status === 'REJECT'; // the system recommendation (left card), never the chosen decision
  const isRej = decision === 'REJECTED'; // the decision being signed (tiles, consequence, Sign button)

  return (
    <>
      <PageHeader
        crumbsLabel={t('shell.breadcrumbs')}
        crumbs={[{ label: t('ui.p.nav_insp'), to: '/inspections' }, { label: i.id, to: canEnter ? `/inspections/${id}/execute` : `/inspections/${id}` }, { label: t('ui.p.r_t') }]}
        code="F4.4"
        eyebrow={t('ui.p.i_eyebrow')}
        title={t('ui.p.r_t')}
        title2={t('ui.f4.rv.t2')}
        meta={<MockDataPill />}
      />
      <InspectionStepper current="review" inspectionId={id} />
      <InspectionContextBar inspection={i} />
      <div className="samp samp5" style={{ marginBottom: 16 }} role="list" aria-label={t('inspections.review.summary')}>
        <div role="listitem"><span className="lbl">{t('ui.p.r_inspected')}</span><b>{p.unitsComplete}<span className="muted" style={{ fontSize: 20 }}> / {p.unitsTotal}</span></b></div>
        <div role="listitem"><span className="lbl">{t('ui.p.x_passed')}</span><b style={{ color: 'var(--ok)' }}>{p.passedUnits}</b></div>
        <div role="listitem">
          <span className="lbl">{t('ui.f4.rv.ncu')}</span>
          <b style={{ color: 'var(--bad)' }}>
            {r?.nonconformingUnits ?? p.failedUnits}
            <span className="muted" style={{ fontSize: 13, letterSpacing: 0, marginInlineStart: 8, fontFamily: 'var(--f-mono)' }}>{r ? `Ac ${r.acceptanceNumber} · Re ${r.rejectionNumber}` : ''}</span>
          </b>
        </div>
        <div role="listitem"><span className="lbl">{t('ui.p.r_defects')}</span><b>{p.defectsLogged}</b></div>
        <div role="listitem"><span className="lbl">{t('ui.p.r_completion')}</span><b>{completion}%</b></div>
      </div>

      <div className="grid sampg" style={{ gridTemplateColumns: 'minmax(0,1.25fr) minmax(0,1fr)', alignItems: 'start' }}>
        <div className="grid">
          {r && r.incompleteUnits > 0 && (
            <Callout
              tone="warn"
              title={`${t('ui.p.x_incomplete')} · ${r.incompleteUnits}`}
              action={
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {canEnter && <ButtonLink size="sm" variant="secondary" to={`/inspections/${id}/execute`}>{t('inspections.review.continue')}</ButtonLink>}
                  {IS_MOCK && i.allowedActions.canExecute && <Button size="sm" variant="secondary" loading={fill.isPending} onClick={() => fill.mutate(undefined)}>{t('ui.p.x_fill')}</Button>}
                </div>
              }
            >
              {t('ui.p.x_incomplete_p')}
            </Callout>
          )}
          {reco.isPending ? (
            <div className="sk" style={{ height: 200 }} />
          ) : reco.isError ? (
            <ApiErrorState error={reco.error} onRetry={() => void reco.refetch()} compact />
          ) : r ? (
            <div className={`reco ${recRej ? 'rej' : r.status === 'ACCEPT' ? 'acc' : ''}`} style={r.status === 'NOT_AVAILABLE' ? { background: 'var(--surface)', borderColor: 'var(--line2)' } : undefined} aria-live="polite">
              <div className="row" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <span className="b info"><Icon name="cpu" />{t('ui.p.r_reco')}</span>
                <ServerTag endpoint={`GET /inspections/${id}/recommendation`} />
              </div>
              <div className="big" style={r.status === 'NOT_AVAILABLE' ? { color: 'var(--muted)' } : undefined}>
                {r.status === 'NOT_AVAILABLE' ? t('ui.f4.rv.na') : recRej ? t('ui.p.r_reject') : t('ui.p.r_accept')}
              </div>
              <p style={{ margin: 0, fontSize: 14 }}>
                {r.status === 'NOT_AVAILABLE'
                  ? t('inspections.review.recoNA', { nc: r.nonconformingUnits, re: r.rejectionNumber, n: r.incompleteUnits })
                  : recRej
                    ? t('inspections.review.recoReject', { nc: r.nonconformingUnits, re: r.rejectionNumber })
                    : t('inspections.review.recoAccept', { nc: r.nonconformingUnits, ac: r.acceptanceNumber })}
              </p>
              {r.status !== 'NOT_AVAILABLE' && (
                <div className="row" style={{ display: 'flex', marginTop: 14, gap: 16, fontSize: 13 }}>
                  <span>Ac <b className="mono">{r.acceptanceNumber}</b></span>
                  <span>Re <b className="mono">{r.rejectionNumber}</b></span>
                  <span>{t('ui.p.r_nonconf')} <b className="mono" style={{ color: 'var(--bad)' }}>{r.nonconformingUnits}</b></span>
                </div>
              )}
              <div style={{ marginTop: 14, fontSize: 12.5, color: 'var(--ink2)', display: 'flex', gap: 8, alignItems: 'center' }}>
                <Icon name="info" />
                {t('ui.p.r_notdecision')}
              </div>
            </div>
          ) : null}
          <div className="card">
            <div className="card-h">
              <h2 className="h"><span className="n">{String(r?.failedUnits.length ?? 0).padStart(2, '0')}</span>{t('ui.p.r_unit_fail')}</h2>
              <span className="sp" />
              <ButtonLink size="sm" variant="secondary" to={`/inspections/${id}/results`} icon={<Icon name="grid" />}>{t('ui.f4.rv.full')}</ButtonLink>
            </div>
            {r && r.failedUnits.length === 0 ? (
              <div className="card-b"><p className="help" style={{ margin: 0 }}>{t('inspections.review.noFailures')}</p></div>
            ) : (
              r?.failedUnits.map((u) => {
                const first = u.characteristics[0]!;
                const missing = u.characteristics.find((c) => !c.defectRef);
                return (
                  <div key={u.unit} className="sq" style={{ border: 0, borderBottom: '1px solid var(--line)', borderRadius: 0, background: 'none' }}>
                    <span className="qi mono" style={{ background: 'var(--bad-fill)', color: '#fff', fontWeight: 700 }}>{String(u.unit).padStart(2, '0')}</span>
                    <div>
                      <b>
                        {first.code} · {first.name}
                        {u.characteristics.length > 1 && <> <span className="b warn">+{u.characteristics.length - 1} {t('ui.f4.rv.more')}</span></>}
                      </b>
                      <small>
                        {first.defectRef ? <>{t('ui.p.x_logged')} · <RecordId to={`/defects/${first.defectRef}`}>{first.defectRef}</RecordId></> : <span style={{ color: 'var(--warn)' }}>{t('inspections.review.noDefect')}</span>}
                      </small>
                    </div>
                    {missing ? (
                      can('defect.report') && <ButtonLink size="sm" variant="dangerOutline" to={`/defects/new?inspection=${id}&unit=${u.unit}&characteristic=${missing.id}`}>{t('ui.p.x_logdef')}</ButtonLink>
                    ) : (
                      canEnter && <ButtonLink size="sm" variant="ghost" to={`/inspections/${id}/execute?unit=${u.unit}`}>{t('common.actions.open')}</ButtonLink>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
        <div className="decide grid" style={{ gap: 14 }}>
          <h2 className="h"><span className="n">05</span>{t('ui.p.r_decision')}</h2>
          {user && (
            <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0,1fr)', gap: 14, alignItems: 'center', padding: 14, border: '1px solid var(--line)', borderRadius: 10, background: 'var(--bg2)' }}>
              <span className="av" style={{ width: 44, height: 44 }}>{user.initials}</span>
              <div>
                <b>{user.name}</b>
                <div className="muted" style={{ fontSize: 12 }}>{t(`enums.role.${user.role}`)} · <span className="id">{user.workId}</span></div>
              </div>
            </div>
          )}
          {!i.allowedActions.canSign && <Callout tone="warn" title={t('inspections.review.cannotSign')}>{t('inspections.review.cannotSignBody')}</Callout>}
          {!ready && i.allowedActions.canSign ? (
            <Callout tone="warn" icon="clock" title={t('ui.f4.rv.wait')}>{t('ui.f4.rv.waitB')}</Callout>
          ) : r && ready ? (
            canOverride ? (
            <div className="tiles" role="group" aria-label={t('ui.p.r_decision')}>
              {(['ACCEPTED', 'REJECTED'] as const).map((d) => (
                <button key={d} type="button" aria-pressed={decision === d} className={`tile${decision === d ? ' on' : ''}${d === 'REJECTED' && decision === d ? ' c' : ''}`} onClick={() => { setChoice(d); if (d === proposed) setOverrideReason(''); }} disabled={!i.allowedActions.canSign}>
                  <span className="ti"><Icon name={d === 'REJECTED' ? 'xc' : 'checkc'} /></span>
                  <span><b>{d === 'REJECTED' ? t('ui.p.r_reject') : t('ui.p.r_accept')}</b><small>{d === proposed ? t('inspections.review.proposedTag') : t('inspections.review.againstTag')}</small></span>
                </button>
              ))}
            </div>
            ) : (
            <div className="tiles">
              <div className={`tile on${isRej ? ' c' : ''}`} style={{ cursor: 'default' }}>
                <span className="ti"><Icon name={isRej ? 'xc' : 'checkc'} /></span>
                <span><b>{isRej ? t('ui.p.r_reject') : t('ui.p.r_accept')}</b><small>{t('ui.p.r_decision_p')}</small></span>
              </div>
            </div>
            )
          ) : null}
          {isRej && (
            <div className="al bad">
              <Icon name="hold" />
              <div className="t" style={{ fontSize: 12.5 }}>{t('ui.p.r_consequence')}</div>
            </div>
          )}
          {overriding && (
            <Field label={t('inspections.review.overrideLabel')} help={t('inspections.review.overrideHelp')} required>
              {(ids) => <Textarea id={ids.id} rows={3} maxLength={1000} aria-describedby={ids.describedBy} value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} />}
            </Field>
          )}
          {!online && <Callout tone="warn" role="note" title={t('shell.net.offline')}>{t(OFFLINE_QUEUE_ENABLED ? 'inspections.review.offlineBody' : 'inspections.review.offlineBodyNoQueue')}</Callout>}
          <Button variant={isRej ? 'danger' : 'primary'} size="xl" block icon={<Icon name="sign" />} disabled={!canSign} onClick={() => { sign.reset(); setPinOpen(true); }}>
            {t('ui.p.r_sign')}
          </Button>
          {!online && ready && <span className="help" style={{ textAlign: 'center' }}>{t('ui.f4.rv.needSrv')}</span>}
          {!ready && <span className="help" style={{ textAlign: 'center' }}>{t('ui.f4.rv.avail')}</span>}
        </div>
      </div>
      {user && r && (
        <PinSignatureDialog
          open={pinOpen}
          onClose={() => setPinOpen(false)}
          user={user}
          recommendation={decision === 'REJECTED' ? 'REJECT' : 'ACCEPT'}
          pending={sign.isPending}
          error={sign.error}
          onSign={(pin) =>
            sign.mutate(
              { decision, pin, expectedVersion: i.version, ...(overriding ? { overrideReason: overrideReason.trim() } : {}) },
              { onSuccess: () => { setPinOpen(false); nav(`/inspections/${id}/complete`); } },
            )
          }
        />
      )}
    </>
  );
}
