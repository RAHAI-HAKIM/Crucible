import { useState } from 'react';
import { useParams } from 'react-router';
import { Button, ButtonLink, Callout, ConfirmDialog, FactStrip, Icon, PageHeader, Section, useToast } from '@/design-system';
import { ApiErrorState, DefectStatusTag, HoldBanner, LotStatusTag, PageSkeleton, RecordId } from '@/components';
import { useAuth } from '@/features/auth';
import { LinkedCapas } from '@/features/capa/components/LinkedCapas';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { BACKEND_READY } from '@/lib/readiness';
import { ContainmentDialog } from '../components/ContainmentDialog';
import { DispositionDialog } from '../components/DispositionDialog';
import { NcrSaveError } from '../components/NcrSaveError';
import { NcrStatusTag } from '../components/NcrTags';
import { useNcr, useNcrMutation } from '../hooks/useNcr';
import { ncrService } from '../services/ncrService';
import type { NcrDetail } from '../types';

/** F6: one NCR: containment, disposition and closure. The lot is released on its own page, never from here. */
export function NcrDetailPage() {
  const { ref = '' } = useParams();
  const q = useNcr(ref);
  if (q.isPending) return <PageSkeleton rows={8} />;
  // after a failed refresh the last loaded record stays, with any text being typed
  if (!q.data) return <ApiErrorState error={q.error} onRetry={() => void q.refetch()} backTo="/ncr" />;
  return <Detail key={ref} n={q.data} />;
}

/** Keeps a name or a date whole inside a sentence of the other direction. */
const isolate = (v: string) => `\u2068${v}\u2069`;
const text = { margin: 0, whiteSpace: 'pre-line', overflowWrap: 'anywhere' } as const;

function Detail({ n }: { n: NcrDetail }) {
  const { t } = useI18n();
  const f = useFormat();
  const toast = useToast();
  const { user, can } = useAuth();
  const [dialog, setDialog] = useState<'contain' | 'decide' | 'close' | null>(null);
  const close = useNcrMutation(() => ncrService.close(n));
  const a = n.allowedActions;
  /** The server sends people as ids. Only the signed-in user's own name is known here. */
  const signed = (id: string | null, at: string | null, withName: 'ncr.detail.openedBy' | 'ncr.detail.closedBy' | 'ncr.decision.by' | 'ncr.containment.by', dateOnly?: 'ncr.detail.openedAt' | 'ncr.detail.closedAt' | 'ncr.decision.at') =>
    user && id === user.id ? t(withName, { by: isolate(user.name), at: isolate(f.dateTimeFull(at)) }) : dateOnly ? t(dateOnly, { at: isolate(f.dateTimeFull(at)) }) : f.dateTimeFull(at);

  return (
    <>
      <PageHeader
        crumbs={[{ label: `${t('ncr.title')} ${t('ncr.title2')}`, to: '/ncr' }, { label: <bdi className="id">{n.reference}</bdi> }]}
        crumbsLabel={t('shell.breadcrumbs')}
        eyebrow={<bdi className="id">{n.reference}</bdi>}
        title={<bdi style={{ overflowWrap: 'anywhere' }}>{n.title}</bdi>}
        meta={
          <>
            <NcrStatusTag status={n.status} />
            <span className="muted">{signed(n.openedBy, n.createdAt, 'ncr.detail.openedBy', 'ncr.detail.openedAt')}</span>
          </>
        }
      />
      {n.lot.held && (
        <div style={{ marginBottom: 16 }}>
          <HoldBanner
            word={t('common.onHold')}
            sub={t('ncr.hold.heldBody')}
            lotCode={n.lot.code}
            detail={<ButtonLink size="sm" variant="secondary" to={`/lots/${encodeURIComponent(n.lot.code)}`} arrow>{t(can('lot.release') ? 'ncr.hold.release' : 'ncr.detail.openLot')}</ButtonLink>}
          />
        </div>
      )}
      <FactStrip
        label={t('ncr.detail.factsLabel')}
        facts={[
          { label: t('ncr.detail.lot'), value: <RecordId to={`/lots/${encodeURIComponent(n.lot.code)}`} touch>{n.lot.code}</RecordId>, lead: true },
          { label: t('ui.f4.dn.ls'), value: <LotStatusTag status={n.lot.status} /> },
          { label: t('ncr.detail.quantity'), value: f.number(n.affectedQuantity) },
        ]}
      />
      <div style={{ marginTop: 16 }}>
        <Callout tone={n.status === 'CLOSED' ? 'ok' : 'info'} icon={n.status === 'CLOSED' ? 'lock' : undefined} title={n.status === 'CLOSED' ? undefined : t('ncr.detail.nextAction')} style={{ marginBottom: 16 }}>
          {t(`ncr.detail.next.${n.status}`)}
        </Callout>
        <Section title={t('ncr.detail.description')}><p style={text}><bdi>{n.description}</bdi></p></Section>
        <Section title={t('ncr.detail.defects')}>
          {n.defects.length === 0 ? (
            <p style={{ margin: 0 }}>{t('ncr.detail.noDefects')}</p>
          ) : (
            <ul className="grid" style={{ gap: 10, margin: 0, padding: 0, listStyle: 'none' }}>
              {n.defects.map((d) => (
                <li key={d.reference} className="row" style={{ gap: 10 }}>
                  <RecordId to={`/defects/${encodeURIComponent(d.reference)}`} touch strong>{d.reference}</RecordId>
                  <span style={{ flex: '1 1 160px', overflowWrap: 'anywhere' }}><bdi>{d.title}</bdi></span>
                  <DefectStatusTag status={d.status} />
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section
          id="containment"
          title={t('ncr.containment.title')}
          aside={a.canContain && <Button size="sm" variant="primary" style={{ flex: 'none' }} icon={<Icon name="plus" />} aria-label={t('ncr.containment.add')} onClick={() => setDialog('contain')}>{t('plans.chars.addShort')}</Button>}
        >
          {n.containmentActions.length === 0 ? (
            <p style={{ margin: 0 }}>{t('ncr.containment.none')}</p>
          ) : (
            <ul className="grid" style={{ gap: 12, margin: 0, padding: 0, listStyle: 'none' }}>
              {n.containmentActions.map((c, i) => (
                <li key={`${c.doneAt}${i}`}>
                  <p style={text}><bdi>{c.description}</bdi></p>
                  <small className="muted">{signed(c.doneBy, c.doneAt, 'ncr.containment.by')}</small>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section id="decision" title={t('ncr.decision.title')}>
          <div className="grid" style={{ gap: 12, justifyItems: 'start' }}>
            {n.disposition ? (
              <>
                <b>{t(`enums.ncrDisposition.${n.disposition}`)}</b>
                <p style={text}><bdi>{n.justification}</bdi></p>
                <small className="muted">{signed(n.decidedBy, n.decidedAt, 'ncr.decision.by', 'ncr.decision.at')}</small>
              </>
            ) : (
              <p style={{ margin: 0 }}>{t('ncr.decision.none')}</p>
            )}
            {a.canDisposition && <Button variant="primary" icon={<Icon name="file" />} onClick={() => setDialog('decide')}>{t('ncr.decision.decide')}</Button>}
            {n.status === 'CONTAINED' && !a.canDisposition && <p className="help" style={{ margin: 0 }}><Icon name="lock" size={13} /> {t('ncr.who.decide')}</p>}
          </div>
        </Section>
        <Section id="closure" title={t('ncr.close.section')}>
          <div className="grid" style={{ gap: 12, justifyItems: 'start' }}>
            {n.status === 'CLOSED' ? (
              <p style={{ margin: 0 }}>{signed(n.closedBy, n.closedAt, 'ncr.detail.closedBy', 'ncr.detail.closedAt')}</p>
            ) : (
              <p style={{ margin: 0 }}>{t('ncr.close.body')}</p>
            )}
            {a.canClose && <Button variant="primary" icon={<Icon name="lock" />} onClick={() => { close.reset(); setDialog('close'); }}>{t('ncr.close.action')}</Button>}
            {n.status === 'DISPOSITIONED' && !a.canClose && <p className="help" style={{ margin: 0 }}><Icon name="lock" size={13} /> {t('ncr.who.decide')}</p>}
          </div>
        </Section>
        {BACKEND_READY.capa && <Section id="capa" title={t('traceability.capas')}><LinkedCapas ncr={n.reference} /></Section>}
      </div>
      {dialog === 'contain' && <ContainmentDialog ncr={n} onClose={() => setDialog(null)} />}
      {dialog === 'decide' && <DispositionDialog ncr={n} onClose={() => setDialog(null)} />}
      <ConfirmDialog
        open={dialog === 'close'}
        onClose={() => setDialog(null)}
        onConfirm={() =>
          close.send(undefined, {
            onSuccess: () => {
              toast.show('ok', t('ncr.close.done', { ref: n.reference }));
              setDialog(null);
            },
          })
        }
        busy={close.isPending}
        tone="warn"
        icon={<Icon name="lock" />}
        title={t('ncr.close.title', { ref: n.reference })}
        description={t('ncr.close.body')}
        confirmLabel={t('ncr.close.action')}
        cancelLabel={t('common.actions.cancel')}
        closeLabel={t('common.actions.close')}
        error={close.isError && <NcrSaveError error={close.error} />}
      >
        {n.lot.held && <Callout tone="warn">{t('ncr.close.lotStillHeld', { lot: n.lot.code })}</Callout>}
      </ConfirmDialog>
    </>
  );
}
