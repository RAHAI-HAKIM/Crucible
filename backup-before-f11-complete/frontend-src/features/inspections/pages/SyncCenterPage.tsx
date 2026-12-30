import { useState } from 'react';
import { Button, Callout, ConfirmDialog, DataTable, Icon, PageHeader, StateBlock, Tag, type Column, type IconName } from '@/design-system';
import { RecordId } from '@/components';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { syncQueue, useConnectivityState, useNetwork, useSyncQueue, type ConnectivityState, type SyncItem } from '@/lib/offline';

const STATE: Record<ConnectivityState, { tone: 'ok' | 'warn' | 'info' | 'bad'; icon: IconName; chip: string }> = {
  online: { tone: 'ok', icon: 'cloudok', chip: 'ok' },
  offline: { tone: 'warn', icon: 'wifioff', chip: 'off' },
  queued: { tone: 'warn', icon: 'cloud', chip: 'off' },
  syncing: { tone: 'info', icon: 'sync', chip: 'busy' },
  failed: { tone: 'bad', icon: 'cloudx', chip: 'fail' },
};

/** F4.6 — Offline and synchronisation: every queued record, its state, retry and conflict path. */
export function SyncCenterPage() {
  const { t } = useI18n();
  const f = useFormat();
  const { online } = useNetwork();
  const { state } = useConnectivityState();
  const { items, pending, failed, othersWaiting } = useSyncQueue();
  const [discard, setDiscard] = useState<SyncItem | null>(null);
  const tone = (st: SyncItem['status']) => (st === 'synced' ? 'ok' : st === 'failed' || st === 'conflict' ? 'bad' : st === 'syncing' ? 'info' : 'warn');
  const latest = (xs: Array<string | null | undefined>) => xs.filter((x): x is string => !!x).sort().at(-1);
  const lastSync = latest(items.map((x) => x.syncedAt));
  const lastLocal = latest(items.map((x) => x.createdAt));
  const unsynced = items.filter((x) => x.status !== 'synced').length;
  const D = STATE[state];
  const columns: Column<SyncItem>[] = [
    { id: 'label', header: t('sync.cols.record'), primary: true, cell: (r) => <><b>{r.label}</b><small className="muted" style={{ display: 'block' }}>{t(`sync.kind.${r.kind}`)}</small></> },
    { id: 'status', header: t('sync.cols.status'), cell: (r) => <Tag tone={tone(r.status)} queued={r.status === 'queued'}>{t(`sync.status.${r.status}`)}</Tag> },
    { id: 'created', header: t('sync.cols.captured'), cell: (r) => <span className="mono">{f.dateTime(r.createdAt)}</span> },
    { id: 'server', header: t('sync.cols.server'), cell: (r) => (r.serverRef ? <RecordId>{r.serverRef}</RecordId> : r.syncedAt ? <span className="mono">{f.time(r.syncedAt)}</span> : '—') },
    { id: 'key', header: t('sync.cols.key'), hideOnMobile: true, cell: (r) => <span className="id">{r.id.slice(0, 8)}</span> },
    {
      id: 'act', header: <span className="visually-hidden">{t('common.actions.label')}</span>, align: 'end',
      cell: (r) =>
        r.status === 'failed' || r.status === 'conflict' ? (
          <span style={{ display: 'inline-flex', gap: 6, justifyContent: 'flex-end' }}>
            <Button size="sm" variant="secondary" icon={<Icon name="refresh" />} onClick={() => syncQueue.retry(r.id)} disabled={!online}>{t('common.actions.retry')}</Button>
            <Button size="sm" variant="dangerOutline" icon={<Icon name="trash" />} onClick={() => setDiscard(r)}>{t('sync.discard')}</Button>
          </span>
        ) : null,
    },
  ];
  return (
    <>
      <PageHeader
        crumbs={[{ label: t('ui.p.nav_insp'), to: '/inspections' }, { label: t('ui.p.o_t') }]}
        code="F4.6"
        eyebrow="F15 · Offline mode"
        title={t('ui.p.o_t')}
        lead={t('ui.f4.sy.lede')}
        actions={<Button variant="primary" icon={<Icon name="sync" />} onClick={() => void syncQueue.processAll()} disabled={!online || pending.length === 0}>{t('ui.p.o_syncnow')}</Button>}
      />
      <div className="samp" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))', marginBottom: 16 }}>
        <div><span className="lbl">{t('ui.f4.sy.last')}</span><b className="mono" style={{ fontSize: 28 }}>{lastSync ? f.time(lastSync) : '—'}</b></div>
        <div className={unsynced ? 'hl' : undefined}><span className="lbl">{t('ui.f4.sy.notSrv')}</span><b>{unsynced}</b></div>
        <div><span className="lbl">{t('ui.f4.sy.local')}</span><b className="mono" style={{ fontSize: 28 }}>{lastLocal ? f.time(lastLocal) : '—'}</b></div>
        <div><span className="lbl">{t('ui.f4.sy.conf')}</span><b className="mono" style={{ fontSize: 28 }}>{lastSync ? f.time(lastSync) : '—'}</b></div>
      </div>
      <div className="grid sampg" style={{ gridTemplateColumns: 'minmax(0,1.2fr) minmax(0,1fr)', alignItems: 'start' }}>
        <div className="grid">
          <div className={`al ${D.tone}`} style={{ padding: 18 }} role="status">
            <Icon name={D.icon} className={state === 'syncing' ? 'spin' : undefined} />
            <div className="t">
              <b style={{ fontSize: 16 }}>{t(`shell.net.${state}`)}</b>
              <p>{state === 'online' ? t('ui.f4.sy.allOk') : state === 'offline' ? t('ui.p.o_banner') : state === 'failed' ? t('sync.failedBody') : t('sync.lead')}</p>
            </div>
            {state !== 'online' && state !== 'syncing' && (
              <Button size="sm" variant="secondary" icon={<Icon name="sync" />} onClick={() => void syncQueue.processAll()} disabled={!online || pending.length === 0}>{t('ui.p.o_syncnow')}</Button>
            )}
          </div>
          {failed.length > 0 && <Callout tone="bad" title={t('sync.failedTitle', { n: failed.length })}>{t('sync.failedBody')}</Callout>}
          {/* Stage 6.2: another session's items are shown only as a count (no owner, time, label or value) */}
          {othersWaiting > 0 && <Callout tone="info">{t('sync.othersWaiting', { n: othersWaiting })}</Callout>}
          <div className="card">
            <div className="card-h">
              <h2 className="h"><span className="n">01</span>{t('ui.p.o_queue')}</h2>
              <span className="sp" />
              <span className="mono muted" style={{ fontSize: 12 }}>{t('ui.f4.sy.device')} · {t('sync.counts', { pending: pending.length, failed: failed.length })}</span>
            </div>
            {items.length === 0 ? (
              <StateBlock icon={<Icon name="cloudok" size={26} />} title={t('sync.emptyTitle')} description={t('sync.emptyBody')} />
            ) : (
              <DataTable caption={t('ui.p.o_queue')} columns={columns} rows={items.slice().reverse()} rowKey={(r) => r.id} />
            )}
            {items.some((i) => i.status === 'synced') && (
              <div className="card-b" style={{ paddingTop: 0 }}>
                <Button size="sm" variant="ghost" onClick={() => syncQueue.clearSynced()}>{t('sync.clearSynced')}</Button>
              </div>
            )}
          </div>
        </div>
        <div className="grid">
          <div className="card">
            <div className="card-h"><h2 className="h"><span className="n">03</span>{t('ui.f4.sy.statesT')}</h2></div>
            <div className="card-b grid" style={{ gap: 8 }}>
              {(Object.keys(STATE) as ConnectivityState[]).map((k) => (
                <div key={k} aria-current={k === state ? 'true' : undefined} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', border: `1px solid ${k === state ? 'var(--ink)' : 'var(--line)'}`, borderRadius: 8, padding: '8px 10px', background: 'var(--surface2)' }}>
                  <span className={`sync ${STATE[k].chip}`}><Icon name={STATE[k].icon} />{t(`shell.net.${k}`)}</span>
                  {k === state && <Icon name="check" />}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <ConfirmDialog
        open={!!discard}
        onClose={() => setDiscard(null)}
        onConfirm={() => { if (discard) syncQueue.discard(discard.id); setDiscard(null); }}
        title={t('sync.discardTitle')}
        description={discard?.label}
        tone="bad"
        icon={<Icon name="trash" size={20} />}
        confirmLabel={t('sync.discard')}
        confirmVariant="danger"
        cancelLabel={t('common.actions.cancel')}
        closeLabel={t('common.actions.close')}
        acknowledgement={t('sync.discardAck')}
      />
    </>
  );
}
