import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { ButtonLink, Callout, Icon, PageHeader, Section, StateBlock } from '@/design-system';
import { ApiErrorState, IntegrationQuestion, MockDataPill, PageSkeleton, RecordId } from '@/components';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { InspectionContextBar, InspectionStepper } from '../components/InspectionChrome';
import { useInspection, useResults } from '../hooks/useInspectionQueries';

type Filter = 'all' | 'ok' | 'failed' | 'incomplete';

const pad2 = (n: number) => String(n).padStart(2, '0');

/** F4.4a — Results matrix: every unit × characteristic, with corrections and links back to execution. */
export function ResultsMatrixPage() {
  const { id = '' } = useParams();
  const { t } = useI18n();
  const f = useFormat();
  const nav = useNavigate();
  const ins = useInspection(id);
  const res = useResults(id);
  const [filter, setFilter] = useState<Filter>('all');
  if (ins.isPending || res.isPending) return <PageSkeleton />;
  if (ins.isError || res.isError) return <ApiErrorState error={ins.error ?? res.error} onRetry={() => void res.refetch()} backTo="/inspections" />;
  const i = ins.data;
  const chars = res.data.characteristics;
  const all = res.data.units;
  const units = all.filter((u) => (filter === 'ok' ? u.state === 'PASS' : filter === 'failed' ? u.state === 'FAIL' : filter === 'incomplete' ? u.state !== 'PASS' && u.state !== 'FAIL' : true));
  const editable = i.status === 'IN_PROGRESS' && i.allowedActions.canExecute;
  const entries = all.flatMap((u) => u.results);
  const failedChars = entries.filter((r) => r.result === 'FAIL').length;
  const missing = entries.filter((r) => !r.result || r.result === 'NOT_MEASURED').length;
  const corrections = all.flatMap((u) => u.results.flatMap((r, k) => r.corrections.map((c) => ({ ...c, unit: u.unit, code: chars[k]?.code ?? '' }))));
  const p = i.progress;
  const cnt: Record<Filter, number> = { all: p.unitsTotal, ok: p.passedUnits, failed: p.failedUnits, incomplete: p.remainingUnits };

  return (
    <>
      <PageHeader
        crumbs={[{ label: t('ui.p.nav_insp'), to: '/inspections' }, { label: i.id, to: editable ? `/inspections/${id}/execute` : `/inspections/${id}` }, { label: t('ui.f4.mx.t') }]}
        code="F4.4a"
        eyebrow={t('ui.p.i_eyebrow')}
        title={t('ui.f4.mx.t')}
        title2={t('ui.f4.mx.t2')}
        meta={<><MockDataPill />{!editable && <span className="muted" style={{ fontSize: 12 }}>{t('inspections.matrix.readOnly')}</span>}</>}
        actions={
          editable && (
            <>
              <ButtonLink to={`/inspections/${id}/execute`} variant="secondary" icon={<Icon name="back" className="flip" />}>{t('ui.f4.mx.back')}</ButtonLink>
              <ButtonLink to={`/inspections/${id}/review`} variant="primary" arrow>{t('ui.p.x_review')}</ButtonLink>
            </>
          )
        }
      />
      <InspectionStepper current="review" inspectionId={id} />
      <InspectionContextBar inspection={i} />
      <div className="samp samp5" style={{ marginBottom: 14 }}>
        <div><span className="lbl">{t('ui.p.r_inspected')}</span><b>{p.unitsComplete}<span className="muted" style={{ fontSize: 20 }}> / {p.unitsTotal}</span></b></div>
        <div><span className="lbl">{t('ui.f4.mx.fch')}</span><b style={{ color: 'var(--bad)' }}>{failedChars}</b></div>
        <div className="hl"><span className="lbl">{t('ui.f4.rv.ncu')}</span><b>{p.failedUnits}</b></div>
        <div><span className="lbl">{t('ui.f4.mx.miss')}</span><b style={{ color: 'var(--warn)' }}>{missing}</b></div>
        <div><span className="lbl">Ac / Re</span><b className="mono">{i.sampling.acceptanceNumber} / {i.sampling.rejectionNumber}</b></div>
      </div>
      <Callout tone="info" title={t('ui.f4.mx.perUnit')} style={{ marginBottom: 14 }}>
        {t('ui.f4.mx.perUnitB', { fc: failedChars, n: p.failedUnits, ac: i.sampling.acceptanceNumber, re: i.sampling.rejectionNumber })}
      </Callout>
      <div className="filters glass">
        <div className="seg" role="group" aria-label={t('inspections.matrix.filter')}>
          {([['all', t('ui.p.f_all')], ['ok', t('ui.p.x_passed')], ['failed', t('ui.p.x_failed')], ['incomplete', t('ui.f4.mx.inc')]] as const).map(([k, l]) => (
            <button key={k} type="button" className={filter === k ? 'on' : undefined} aria-pressed={filter === k} onClick={() => setFilter(k)}>
              {l} · {cnt[k]}
            </button>
          ))}
        </div>
        <span className="sp" style={{ flex: 1 }} />
        {editable && <span className="muted" style={{ fontSize: 12 }}>{t('ui.f4.mx.sel')}</span>}
      </div>
      {units.length === 0 ? (
        <div className="card"><StateBlock title={t('inspections.matrix.empty')} description={t('common.filters.emptyHelp')} /></div>
      ) : (
        <div className="card">
          <div className="tbl-w" style={{ maxHeight: 620, overflow: 'auto' }}>
            <table className="tb mxt">
              <caption className="visually-hidden">{t('ui.f4.mx.t')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('ui.p.x_unit')}</th>
                  <th scope="col">{t('ui.f4.mx.serial')}</th>
                  {chars.map((c) => (
                    <th key={c.id} scope="col">
                      <span className="id">{c.code}</span> {c.name}
                      <br />
                      <small className="mono" style={{ textTransform: 'none', letterSpacing: 0 }}>{c.type === 'VARIABLE' ? `${f.measure(c.lsl, c.decimals)}–${f.measure(c.usl, c.decimals)} ${c.unit ?? ''}` : t('ui.p.x_attribute')}</small>
                    </th>
                  ))}
                  <th scope="col">{t('ui.f4.mx.ures')}</th>
                  <th scope="col">{t('ui.f4.mx.defs')}</th>
                </tr>
              </thead>
              <tbody>
                {units.map((u) => {
                  const defs = u.results.map((r) => r.defectRef).filter((x): x is string => !!x);
                  return (
                    <tr key={u.unit} className={u.state === 'FAIL' ? 'crit' : undefined} style={{ cursor: 'default' }}>
                      <td className="mono"><b>{pad2(u.unit)}</b></td>
                      <td className="mono" style={{ fontSize: 12 }}>{u.serial ?? <span className="muted">—</span>}</td>
                      {u.results.map((r, k) => {
                        const c = chars[k]!;
                        const cls = r.result === 'FAIL' ? 'bad' : r.result === 'PASS' ? 'ok' : r.result === 'NOT_MEASURED' ? 'warn' : '';
                        const txt = r.result === 'NOT_MEASURED' ? t('ui.f4.mx.nm') : c.type === 'VARIABLE' ? (r.value != null ? f.measure(r.value, c.decimals) : '—') : r.result ? (r.result === 'PASS' ? t('ui.p.x_pass') : t('ui.p.x_fail')) : '—';
                        const label = `${t('ui.p.x_unit')} ${u.unit} · ${c.code} · ${txt}`;
                        return (
                          <td key={c.id}>
                            <button type="button" className={`mx ${cls}`} title={label} aria-label={label} disabled={!editable} style={!editable ? { cursor: 'default' } : undefined} onClick={() => nav(`/inspections/${id}/execute?unit=${u.unit}&c=${c.id}`)}>
                              <span className={c.type === 'VARIABLE' ? 'mono' : undefined}>{txt}</span>
                              {r.corrections.length > 0 && <Icon name="history" size={12} />}
                              {r.defectRef && <Icon name="defect" size={12} />}
                            </button>
                          </td>
                        );
                      })}
                      <td>
                        {u.state === 'FAIL' ? (
                          <span className="b bad"><Icon name="xc" />{t('ui.f4.mx.ncf')}</span>
                        ) : u.state === 'PASS' ? (
                          <span className="b ok"><Icon name="checkc" />{t('ui.f4.mx.cf')}</span>
                        ) : u.state === 'NOT_MEASURED' ? (
                          <span className="b warn"><Icon name="help" />{t('ui.f4.mx.missing')}</span>
                        ) : (
                          <span className="b neu"><Icon name="clock" />{t(`enums.unitState.${u.state}`)}</span>
                        )}
                      </td>
                      <td>{defs.length ? defs.map((d) => <RecordId key={d} to={`/defects/${d}`}>{d}</RecordId>) : <span className="muted">—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <div className="grid sampg" style={{ gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,1fr)', marginTop: 16, alignItems: 'start' }}>
        <Section flush no="A" title={t('ui.f4.mx.corr')} aside={<span className="mono muted" style={{ fontSize: 12 }}>{corrections.length}</span>}>
          {corrections.length ? (
            <ul className="feed tl">
              {corrections.map((c, k) => (
                <li key={k}>
                  <span className="fi info"><Icon name="pen" /></span>
                  <div>
                    <b>{t('ui.p.x_unit')} {pad2(c.unit)} · {c.code} · <span className="mono">{c.previous}</span> → <span className="mono">{c.next}</span></b>
                    <small className="muted" style={{ display: 'block' }}>{c.reason} · {c.by}</small>
                  </div>
                  <time>{f.time(c.at)}</time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="help" style={{ margin: 0 }}>{t('ui.f4.mx.noCorr')}</p>
          )}
        </Section>
        <IntegrationQuestion>{t('inspections.matrix.openDecision')}</IntegrationQuestion>
      </div>
    </>
  );
}
