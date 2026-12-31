import { useState } from 'react';
import { useParams } from 'react-router';
import { ButtonLink, Callout, Icon, PageHeader, Section } from '@/design-system';
import { ApiErrorState, AuditTimeline, LotStatusTag, MockDataPill, OutcomeTag, PageSkeleton, RecordId } from '@/components';
import { useShiftLabel } from '@/features/defects/shiftLabel';
import { LotReportButton } from '@/features/reports/components/LotReport';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { useSyncQueue } from '@/lib/offline';
import { InspectionContextBar } from '../components/InspectionChrome';
import { useAudit, useInspection, useResults } from '../hooks/useInspectionQueries';

type Tab = 'overview' | 'results' | 'defects' | 'sync' | 'history';
const pad2 = (n: number) => String(n).padStart(2, '0');

/** F4.7 — Inspection record: identity, plan and sampling, outcome, results, defects, synchronisation and audit trail. */
export function InspectionDetailPage() {
  const { id = '' } = useParams();
  const { t } = useI18n();
  const shiftLabel = useShiftLabel();
  const f = useFormat();
  const [tab, setTab] = useState<Tab>('overview');
  const ins = useInspection(id);
  const res = useResults(id);
  const audit = useAudit(id, tab === 'history');
  const { items } = useSyncQueue();
  const mine = items.filter((x) => x.recordRef === id);
  if (ins.isPending) return <PageSkeleton />;
  if (ins.isError) return <ApiErrorState error={ins.error} onRetry={() => void ins.refetch()} backTo="/inspections" />;
  const i = ins.data;
  const signed = !!i.signature;
  const chars = res.data?.characteristics ?? i.characteristics;
  const defects = (res.data?.units ?? []).flatMap((u) => u.results.map((r, k) => (r.defectRef ? { unit: u.unit, c: chars[k], ref: r.defectRef } : null)).filter((x): x is NonNullable<typeof x> => !!x));
  const failedChars = (res.data?.units ?? []).flatMap((u) => u.results).filter((r) => r.result === 'FAIL').length;
  const tabs: Array<[Tab, string, number?]> = [
    ['overview', t('ui.f4.dt.ov')],
    ['results', t('ui.f4.dt.res'), res.data ? res.data.units.length * chars.length : undefined],
    ['defects', t('ui.f4.mx.defs'), defects.length],
    ['sync', t('ui.f4.dt.sync'), mine.filter((x) => x.status !== 'synced').length || undefined],
    ['history', t('ui.f4.dt.audit')],
  ];

  return (
    <>
      <PageHeader
        crumbsLabel={t('shell.breadcrumbs')}
        crumbs={[{ label: t('ui.p.nav_insp'), to: '/inspections' }, { label: t('ui.f4.dt.hist'), to: '/inspections' }, { label: i.id }]}
        code="F4.7"
        eyebrow={t('ui.f4.dt.rec')}
        title={<span className="id">{i.id}</span>}
        lead={`${i.lot.code} · ${i.product.name} · ${i.line.name}`}
        meta={<MockDataPill />}
        actions={
          <>
            <LotReportButton lot={i.lot.code} signed={signed} />
            {i.status === 'IN_PROGRESS' && i.allowedActions.canExecute && (
              <ButtonLink variant="primary" to={`/inspections/${id}/execute`} icon={<Icon name="play" />}>{t('inspections.schedule.resume')}</ButtonLink>
            )}
          </>
        }
      />
      {signed ? (
        <Callout tone="info" icon="lock" title={t('ui.f4.dt.signed')} style={{ marginBottom: 14 }}>{t('ui.f4.dt.signedB')}</Callout>
      ) : (
        <Callout tone="warn" icon="clock" title={t(`enums.inspectionStatus.${i.status}`)} style={{ marginBottom: 14 }}>{t('inspections.complete.notSignedBody')}</Callout>
      )}
      <InspectionContextBar inspection={i} />
      <div className="tabs" role="tablist" aria-label={t('inspections.detail.tabs')}>
        {tabs.map(([k, l, c]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : undefined} onClick={() => setTab(k)}>
            {l}
            {c != null && c > 0 && <span className="c">{c}</span>}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'overview' && (
          <div className="grid idov" style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))', alignItems: 'start' }}>
            <Section flush no="01" title={t('ui.f4.dt.id')}>
              <dl className="kv">
                <dt>{t('ui.p.col_insp')}</dt><dd><RecordId>{i.id}</RecordId></dd>
                <dt>{t('ui.f4.dt.task')}</dt><dd>{i.taskId ? <RecordId>{i.taskId}</RecordId> : '—'}</dd>
                <dt>{t('ui.p.col_lot')}</dt><dd><RecordId to={`/lots/${i.lot.code}`}>{i.lot.code}</RecordId></dd>
                <dt>{t('ui.p.i_wo')}</dt><dd><RecordId>{i.lot.workOrder}</RecordId></dd>
                <dt>{t('ui.p.col_product')}</dt><dd>{i.product.name}</dd>
                <dt>{t('ui.p.col_line')}</dt><dd>{i.line.name} · {i.station}</dd>
                <dt>{t('ui.p.i_stage')}</dt><dd>{t(`enums.stage.${i.stage}`)}</dd>
                <dt>{t('ui.p.f_shift')}</dt><dd>{shiftLabel(i.shift.name)}</dd>
                <dt>{t('ui.p.col_inspector')}</dt><dd>{i.inspector.name}</dd>
                <dt>{t('inspections.detail.started')}</dt><dd className="mono">{f.dateTimeFull(i.startedAt)}</dd>
              </dl>
            </Section>
            <Section flush no="02" title={t('ui.f4.dt.plan')}>
              <dl className="kv">
                <dt>{t('ui.f4.dt.plan1')}</dt><dd><RecordId>{i.plan.id}</RecordId> · v{i.plan.version}</dd>
                <dt>{t('ui.f4.dt.app')}</dt><dd>{i.plan.approvedBy} · {f.date(i.plan.approvedAt)}</dd>
                <dt>{t('ui.f4.dt.std')}</dt><dd>{i.sampling.standard}{i.sampling.edition ? ` · ${i.sampling.edition}` : i.sampling.codeLetter ? ` · ${t('common.toBeConfirmed')}` : ''}</dd>
                <dt>{t('inspections.sampling.level')} · AQL</dt><dd>{i.sampling.inspectionLevel || '—'} · {i.sampling.aql || '—'} · {t(`enums.samplingSeverity.${i.sampling.severity}`)}</dd>
                <dt>n · Ac · Re</dt><dd className="mono">{i.sampling.sampleSize} · {i.sampling.acceptanceNumber} · {i.sampling.rejectionNumber}{i.sampling.codeLetter ? ` (${i.sampling.codeLetter})` : ''}</dd>
                <dt>{t('inspections.sampling.calculated')}</dt><dd className="mono">{f.time(i.sampling.calculatedAt)}</dd>
              </dl>
            </Section>
            <Section flush no="03" title={t('ui.f4.dt.out')}>
              <dl className="kv">
                <dt>{t('ui.f4.dn.ui')}</dt><dd className="num">{i.progress.unitsComplete} / {i.progress.unitsTotal}</dd>
                <dt>{t('ui.f4.dt.ncf')}</dt><dd>{t('ui.f4.dt.ncCount', { u: i.progress.failedUnits, c: failedChars })}</dd>
                <dt>{t('ui.f4.dn.dec')}</dt><dd><OutcomeTag outcome={i.outcome} /></dd>
                <dt>{t('ui.p.col_inspector')}</dt><dd>{i.inspector.name}</dd>
                <dt>{t('inspections.complete.signature')}</dt><dd>{i.signature ? `${i.signature.by.name} · ${f.dateTimeFull(i.signature.at)}` : t('inspections.complete.notSigned')}</dd>
                <dt>{t('ui.f4.dn.ls')}</dt><dd><LotStatusTag status={i.lot.status} /></dd>
              </dl>
            </Section>
          </div>
        )}
        {tab === 'results' && (
          <div className="card">
            {!res.data ? (
              res.isError ? <ApiErrorState error={res.error} onRetry={() => void res.refetch()} compact /> : <div className="sk" style={{ height: 320 }} />
            ) : (
              <div className="tbl-w" role="region" tabIndex={0} aria-label={t('ui.f4.mx.t')} style={{ maxHeight: 520, overflow: 'auto' }}>
                <table className="tb mxt">
                  <thead>
                    <tr>
                      <th scope="col">{t('ui.p.x_unit')}</th>
                      {chars.map((c) => <th key={c.id} scope="col"><span className="id">{c.code}</span> {c.name}</th>)}
                      <th scope="col">{t('ui.f4.mx.ures')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {res.data.units.map((u) => (
                      <tr key={u.unit} style={{ cursor: 'default' }}>
                        <td className="mono">{pad2(u.unit)}</td>
                        {u.results.map((r, k) => {
                          const c = chars[k]!;
                          return (
                            <td key={c.id} className={c.type === 'VARIABLE' ? 'mono' : undefined} style={{ color: r.result === 'FAIL' ? 'var(--bad)' : r.result === 'NOT_MEASURED' ? 'var(--warn)' : undefined, fontWeight: r.result === 'FAIL' ? 700 : undefined }}>
                              {r.result == null ? '—' : r.result === 'NOT_MEASURED' ? t('ui.f4.mx.nm') : c.type === 'VARIABLE' ? f.measure(r.value, c.decimals) : r.result === 'PASS' ? t('ui.p.x_pass') : t('ui.p.x_fail')}
                            </td>
                          );
                        })}
                        <td>{t(`enums.unitState.${u.state}`)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
        {tab === 'defects' && (
          <div className="card">
            {defects.length ? (
              defects.map((d) => (
                <div key={`${d.ref}-${d.unit}`} className="sq" style={{ border: 0, borderBottom: '1px solid var(--line)', borderRadius: 0, background: 'none' }}>
                  <span className="qi" style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}><Icon name="defect" /></span>
                  <div>
                    <b><RecordId to={`/defects/${d.ref}`}>{d.ref}</RecordId> · {t('ui.p.x_unit')} {pad2(d.unit)} · {d.c?.code} {d.c?.name}</b>
                  </div>
                  <ButtonLink size="sm" variant="ghost" to={`/defects/${d.ref}`} icon={<Icon name="arrow" className="flip" />}>{t('common.actions.open')}</ButtonLink>
                </div>
              ))
            ) : (
              <div className="empty"><Icon name="defect" /><h3>{t('ui.f4.dt.noDefs')}</h3></div>
            )}
          </div>
        )}
        {tab === 'sync' && (
          <div className="card">
            {mine.length === 0 ? (
              <div className="empty"><Icon name="checkc" /><h3>{t('inspections.detail.allSynced')}</h3></div>
            ) : (
              <table className="tb">
                <tbody>
                  {mine.map((m) => (
                    <tr key={m.id} style={{ cursor: 'default' }}>
                      <td>{m.label}</td>
                      <td><span className={`b ${m.status === 'failed' || m.status === 'conflict' ? 'bad' : m.status === 'synced' ? 'ok' : 'warn'}`}>{t(`sync.status.${m.status}`)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
        {tab === 'history' && (
          <div className="card">
            <div className="card-b">
              {audit.isPending ? <div className="sk" style={{ height: 240 }} /> : audit.isError ? <ApiErrorState error={audit.error} onRetry={() => void audit.refetch()} compact /> : <AuditTimeline events={audit.data} />}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
