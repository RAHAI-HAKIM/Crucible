import { useLocation, useParams, useSearchParams } from 'react-router';
import { Icon, ButtonLink, Callout, KeyValue, PageHeader, StateBlock, Tag } from '@/design-system';
import { ApiErrorState, DefectStatusTag, HoldBanner, IntegrationQuestion, MockDataPill, PageSkeleton, RecordId, SeverityBadge } from '@/components';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { useSyncQueue } from '@/lib/offline';
import { useDefect } from '../hooks/useDefectQueries';
import type { CreateDefectPayload, CreateDefectResult } from '../types';

interface SubmittedState {
  result: CreateDefectResult;
  lotCode: string | null;
  photos: number;
}

/** F5.2 — Submission receipt. A queued report is shown as queued, never as reported. */
export function DefectSubmittedPage() {
  const { key = '' } = useParams();
  const [sp] = useSearchParams();
  return sp.get('queued') ? <QueuedReceipt id={key} /> : <CreatedReceipt reference={key} />;
}

function NextActions({ inspectionId }: { inspectionId?: string | null }) {
  const { t } = useI18n();
  return (
    <div className="row">
      {inspectionId && <ButtonLink variant="primary" to={`/inspections/${inspectionId}/execute`} arrow>{t('defects.submitted.backToInspection')}</ButtonLink>}
      <ButtonLink to="/defects/new">{t('defects.submitted.another')}</ButtonLink>
      <ButtonLink variant="ghost" to="/defects">{t('defects.submitted.toInbox')}</ButtonLink>
    </div>
  );
}

function CreatedReceipt({ reference }: { reference: string }) {
  const { t } = useI18n();
  const f = useFormat();
  const loc = useLocation();
  const st = loc.state as SubmittedState | null;
  const d = useDefect(reference);
  if (d.isPending && !st) return <PageSkeleton />;
  if (d.isError && !st) return <ApiErrorState error={d.error} onRetry={() => void d.refetch()} backTo="/defects" />;
  const lotCode = d.data?.lot?.code ?? st?.lotCode ?? null;
  const held = st?.result.lotHeld ?? d.data?.lot?.held ?? false;

  return (
    <div className="grid" style={{ gap: 16 }}>
      <PageHeader crumbs={[{ label: t('ui.p.nav_def'), to: '/defects' }, { label: t('defects.submitted.title') }]} code="F5.2" eyebrow={t('defects.eyebrow')} title={t('defects.submitted.title')} meta={<MockDataPill />} />
      <div className="confirm" role="status">
        <div className="cf-l blueprint" style={{ backgroundColor: 'var(--navy)' }}>
          <svg className="check-anim" viewBox="0 0 56 56" aria-hidden><circle cx="28" cy="28" r="26" /><path d="m17 29 7 7 15-16" /></svg>
          <div style={{ font: '600 30px/1 var(--f-disp)', textTransform: 'uppercase', marginTop: 18, letterSpacing: '.02em' }}>{t('defects.submitted.title')}</div>
          <span className="lbl" style={{ color: '#9AA0A6', marginTop: 14, display: 'block' }}>{t('defects.submitted.reference')}</span>
          <div className="cf-ref">{reference}</div>
          <p style={{ color: '#C9C5BE', margin: 0 }}>{t('defects.submitted.recordedAt', { at: f.dateTimeFull(st?.result.createdAt ?? d.data?.detectedAt) })}</p>
        </div>
        <div className="cf-r">
          <div className="tagrow">
            <DefectStatusTag status={d.data?.status ?? st?.result.status ?? 'NEW'} />
            {d.data && <SeverityBadge severity={d.data.severity} badge />}
            <Tag tone="info">{t('defects.submitted.awaitingTriage')}</Tag>
          </div>
          {d.data && (
            <KeyValue
              items={[
                { label: t('defects.report.f.code'), value: <RecordId>{d.data.code}</RecordId> },
                { label: t('defects.report.f.title'), value: d.data.title },
                { label: t('defects.report.f.quantity'), value: f.number(d.data.quantity) },
                { label: t('defects.detail.photos'), value: f.number(d.data.photoCount) },
              ]}
            />
          )}
          <Callout tone="info" title={t('defects.submitted.nextTitle')}>{t('defects.submitted.nextBody')}</Callout>
          <div className="row">
            <ButtonLink variant="primary" to={`/defects/${reference}`} icon={<Icon name="eye" />}>{t('defects.submitted.openRecord')}</ButtonLink>
          </div>
        </div>
      </div>
      {held && lotCode && (
        <HoldBanner word={t('common.onHold')} sub={t('defects.submitted.heldSub')} lotCode={lotCode} detail={<RecordId to={`/lots/${lotCode}`}>{t('defects.submitted.openHold')}</RecordId>} />
      )}
      <NextActions inspectionId={d.data?.inspectionRef} />
    </div>
  );
}

function QueuedReceipt({ id }: { id: string }) {
  const { t } = useI18n();
  const f = useFormat();
  const { items } = useSyncQueue();
  const item = items.find((i) => i.id === id);
  if (!item)
    return (
      <StateBlock
        title={t('defects.submitted.queuedMissing')}
        description={t('defects.submitted.queuedMissingBody')}
        actions={<ButtonLink to="/inspections/sync">{t('sync.title')}</ButtonLink>}
      />
    );
  const p = item.payload as CreateDefectPayload;
  const synced = item.status === 'synced' && item.serverRef;

  return (
    <div className="grid" style={{ gap: 16 }}>
      <PageHeader crumbs={[{ label: t('ui.p.nav_def'), to: '/defects' }, { label: t('defects.submitted.title') }]} code="F5.2" eyebrow={t('defects.eyebrow')} title={synced ? t('defects.submitted.title') : t('defects.submitted.queuedTitle')} />
      <div className="confirm" role="status" aria-live="polite">
        <div className="cf-l blueprint" style={{ backgroundColor: 'var(--navy)' }}>
          <span style={{ display: 'inline-grid', placeItems: 'center', width: 56, height: 56, border: '2px solid #8BCBFF', borderRadius: '50%', color: '#8BCBFF' }}><Icon name={synced ? 'checkc' : 'cloud'} /></span>
          <div style={{ font: '600 30px/1 var(--f-disp)', textTransform: 'uppercase', marginTop: 18, letterSpacing: '.02em' }}>{synced ? t('defects.submitted.title') : t('defects.submitted.queuedTitle')}</div>
          <span className="lbl" style={{ color: '#9AA0A6', marginTop: 14, display: 'block' }}>{synced ? t('defects.submitted.reference') : t('defects.submitted.localKey')}</span>
          <div className="cf-ref">{synced ? item.serverRef : t('defects.submitted.pendingRef')}</div>
          <p style={{ color: '#C9C5BE', margin: 0 }}>{t('defects.submitted.queuedAt', { at: f.dateTimeFull(item.createdAt) })}</p>
        </div>
        <div className="cf-r">
          <div className="tagrow">
            {synced ? <Tag tone="ok">{t('sync.status.synced')}</Tag> : <Tag queued tone={item.status === 'failed' || item.status === 'conflict' ? 'bad' : 'neutral'}>{t(`sync.status.${item.status}`)}</Tag>}
            <SeverityBadge severity={p.severity} badge />
            {p.severity === 'CRITICAL' && p.lotCode && <Tag tone="bad" icon={<Icon name="hold" size={12} />}>{t('defects.submitted.holdOnSync')}</Tag>}
          </div>
          <KeyValue
            items={[
              { label: t('defects.report.f.code'), value: <RecordId>{p.code}</RecordId> },
              { label: t('defects.report.f.title'), value: p.title },
              { label: t('defects.report.f.lot'), value: p.lotCode ?? '—' },
              { label: t('defects.report.f.quantity'), value: f.number(p.quantity) },
            ]}
          />
          <div className="row">
            {synced ? (
              <ButtonLink variant="primary" to={`/defects/${item.serverRef}`} arrow>{t('defects.submitted.openRecord')}</ButtonLink>
            ) : (
              <ButtonLink variant="secondary" to="/inspections/sync">{t('defects.submitted.viewQueue')}</ButtonLink>
            )}
          </div>
        </div>
      </div>
      {!synced && <Callout tone="warn" title={t('defects.submitted.queuedNoticeTitle')}>{t('defects.submitted.queuedNotice')}</Callout>}
      {item.status === 'failed' && <Callout tone="bad" role="alert">{item.errorMessage ?? t('states.error.body')}</Callout>}
      <NextActions inspectionId={p.inspectionId} />
      <IntegrationQuestion kind="contract">{t('defects.submitted.idempotency')}</IntegrationQuestion>
    </div>
  );
}
