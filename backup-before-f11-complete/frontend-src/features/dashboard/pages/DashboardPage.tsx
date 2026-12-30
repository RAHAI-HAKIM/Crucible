import { Fragment, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { Breadcrumbs, ButtonLink, Delta, Eyebrow, Icon, MetricRow, Skeleton, SplitText, StateBlock, type IconName } from '@/design-system';
import { ApiErrorState, CountUp, HoldTag, MockDataPill, OutcomeTag, RecordId, ServerTag } from '@/components';
import { useAuth } from '@/features/auth';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { cx } from '@/lib/utils/cx';
import { HeroSpark, ParetoFigure, TipRow, TrendFigure } from '../components/Figures';
import { KpiCell, KpiDefinition } from '../components/Kpi';
import { keepTogether } from '../components/keepTogether';
import {
  useActivity, useAttention, useCapaStatus, useDashboardFilters, useFilterOptions, useKpis, usePareto, useRecentInspections, useTrend,
} from '../hooks/useDashboard';
import type { ActivityItem, DashboardFilters, TrendGranularity } from '../types';

const ACT: Record<ActivityItem['kind'], [string, IconName]> = {
  hold: ['bad', 'hold'], accepted: ['ok', 'checkc'], evidence: ['info', 'capa'], disposition: ['warn', 'file'], plan: ['info', 'plan'], defect: ['info', 'defect'],
};
const GRAN: Array<[TrendGranularity, 'c_daily' | 'c_weekly' | 'c_monthly']> = [['day', 'c_daily'], ['week', 'c_weekly'], ['month', 'c_monthly']];
const PERIODS: DashboardFilters['period'][] = ['today', 'yesterday', '7d', '30d', 'month'];

/** Identifiers inside backend sentences render LTR/mono. */
const withIds = (s: string): ReactNode =>
  keepTogether(s).split(/((?:LOT|DEF|INS|CA|NCR|IP)-[\w-]+)/g).map((p, i) => (i % 2 ? <span key={i} className="id">{p}</span> : <Fragment key={i}>{p}</Fragment>));

function MastLines() {
  return (
    <svg className="mast-lines" viewBox="0 0 560 560" fill="none" aria-hidden="true">
      <g stroke="rgba(220,230,240,.5)" strokeWidth=".8">
        {[260, 210, 160, 110].map((r) => <circle key={r} cx="320" cy="260" r={r} />)}
        <path d="M40 260h540M320 0v560" strokeDasharray="14 5 2 5" />
        {Array.from({ length: 36 }, (_, i) => {
          const a = (i * 10 * Math.PI) / 180;
          const r2 = i % 3 ? 250 : 240;
          return <path key={i} d={`M${320 + Math.cos(a) * 260} ${260 + Math.sin(a) * 260}L${320 + Math.cos(a) * r2} ${260 + Math.sin(a) * r2}`} />;
        })}
      </g>
      <circle cx="320" cy="260" r="4" style={{ fill: 'var(--hero-line)' }} />
    </svg>
  );
}

const EMPTY_ART = (
  <svg className="em-art" viewBox="0 0 160 110" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden>
    <path d="M10 95h140" />
    <path d="M10 95V10" strokeDasharray="2 4" />
    {[20, 45, 70, 95, 120].map((x, i) => {
      const h = [30, 22, 14, 9, 5][i] ?? 0;
      return <rect key={x} x={x} y={95 - h} width="18" height={h} strokeDasharray="3 3" />;
    })}
    <circle cx="118" cy="36" r="14" />
    <path d="m128 46 12 12" />
    <path d="M10 25h4M10 45h4M10 65h4" />
  </svg>
);

/** Filter chip (.fchip) with an icon, backed by a native select. */
function Chip({ icon, label, value, options, onChange, active }: { icon: IconName; label: string; value: string; options: Array<{ value: string; label: string }>; onChange: (v: string) => void; active: boolean }) {
  return (
    <span className={cx('fchip', active && 'act')} style={{ position: 'relative' }}>
      <Icon name={icon} />
      <small aria-hidden>{label}</small>
      <b aria-hidden>{options.find((o) => o.value === value)?.label ?? value}</b>
      <Icon name="chevd" />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%' }}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </span>
  );
}

/** F9 — Quality dashboard. Every number is calculated by the backend metrics service. */
export function DashboardPage() {
  const { t } = useI18n();
  const f = useFormat();
  const navigate = useNavigate();
  const { can, user } = useAuth();
  // links only to pages the user may open (Stage 6.1); otherwise the reference stays as plain text
  const canDefects = can('defect.view');
  const canLots = can('lot.view');
  const canInspections = can('inspection.view');
  const toDefects = (path: string) => () => { if (canDefects) navigate(path); };
  const { filters, granularity, update, reset, isFiltered, search } = useDashboardFilters();
  const opts = useFilterOptions();
  // Stage 6.2 D: heading and breadcrumb name the selected scope (never a site id). "All assigned sites" for a user
  // with several sites; a single-site user keeps the site name.
  const scopeSites = opts.data?.sites ?? user?.siteScope ?? [];
  const scopeLabel =
    filters.site !== 'all'
      ? (scopeSites.find((x) => x.id === filters.site)?.name ?? user?.site.name ?? '')
      : scopeSites.length > 1
        ? t('ui.dash.allSites')
        : (scopeSites[0]?.name ?? user?.site.name ?? '');
  const kpis = useKpis(filters);
  const pareto = usePareto(filters);
  const trend = useTrend(filters, granularity);
  const daily = useTrend(filters, 'day');
  const attention = useAttention(filters);
  const capa = useCapaStatus(filters);
  const recent = useRecentInspections(filters);
  const activity = useActivity(filters);
  const [paretoTable, setParetoTable] = useState(false);
  const [trendTable, setTrendTable] = useState(false);
  const qs = search ? `?${search}` : '';
  const all = t('ui.p.f_all');
  const kp = (id: string) => kpis.data?.kpis.find((k) => k.id === id);
  const dr = kp('defect_rate');
  const per = t(`dashboard.periods.${filters.period}`);
  const loading = kpis.isPending;
  const empty = !!dr && dr.status === 'NO_DATA';
  const options = (xs: Array<{ id: string; name: string }> | undefined) => [{ value: 'all', label: all }, ...(xs ?? []).map((x) => ({ value: x.id, label: x.name }))];
  const activeCount = (['line', 'product', 'shift'] as const).filter((k) => filters[k] !== 'all').length + (filters.period !== '7d' ? 1 : 0) + (filters.site !== 'all' ? 1 : 0);

  // Narrative lede, composed from server values only (direction of the backend delta, counts).
  const held = kp('held_lots')?.value ?? attention.data?.heldLots.length ?? 0;
  const crit = attention.data?.criticalDefects.length ?? 0;
  const dir = dr?.delta == null ? null : dr.delta < 0 ? 'down' : dr.delta > 0 ? 'up' : 'flat';
  const lede = empty ? t('ui.p.empty_d_p') : (
    <>
      {dir && <>{t(`ui.dash.lede.${dir}`)} </>}
      {t('ui.dash.lede.held', { held: String(held), crit: String(crit) })}
    </>
  );

  const sparkPts = (daily.data?.status === 'OK' ? daily.data.points : []).filter((p) => p.defectRate != null).map((p) => ({ label: f.date(p.bucketStart), rate: p.defectRate as number }));

  const mast = (
    <section className="mast" aria-labelledby="dash-h">
      <MastLines />
      <Breadcrumbs label={t('shell.breadcrumbs')} items={[{ label: t('ui.nav.dash'), to: '/dashboard' }, { label: scopeLabel }]} />
      <div className="mast-g">
        <div>
          <Eyebrow no="F9">{t('ui.p.d_eyebrow').replace(/^F9 · /, '')} · {scopeLabel}</Eyebrow>
          <h1 className="mega" id="dash-h">
            <span className="m1"><SplitText text={t('ui.p.d_eyebrow').replace(/^F9 · /, '').split(' ')[0] ?? ''} /></span>{' '}
            <span className="m2"><SplitText text={t('ui.p.d_eyebrow').replace(/^F9 · /, '').split(' ').slice(1).join(' ')} delay={220} /></span>
          </h1>
          <p className="lede">{lede}</p>
          <div className="row" style={{ gap: 10 }}>
            {can('inspection.execute') && (
              <ButtonLink variant="primary" size="lg" to="/inspections/new" arrow>
                {t('ui.p.d_newinsp')}
              </ButtonLink>
            )}
            {/* the shortcut opens the inbox to export, so it needs both the inbox and the export right (Stage 6.1.1) */}
            {canDefects && can('defect.export') && (
              <ButtonLink variant="secondary" size="lg" to={`/defects${qs}`} icon={<Icon name="upload" />}>
                {t('ui.p.d_export')}
              </ButtonLink>
            )}
          </div>
        </div>
        <div
          className="hero-m"
          role="link"
          tabIndex={0}
          onClick={() => navigate(`/dashboard/kpi/defect_rate${qs}`)}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && navigate(`/dashboard/kpi/defect_rate${qs}`)}
          aria-label={`${t('dashboard.kpi.defect_rate')} · ${per}`}
        >
          <div className="hm-top">
            <span className="lbl">{t('dashboard.kpi.defect_rate')} · {per}</span>
            <span className="sp" />
            {dr && <KpiDefinition kpi={dr} onDark />}
          </div>
          {loading ? (
            <div className="sk" style={{ height: 130, margin: '18px 0', opacity: 0.3 }} />
          ) : kpis.isError ? null : (
            <>
              <div className="hm-num">
                {dr?.value == null ? '—' : <CountUp value={dr.value} format={(n) => f.number(n, 2)} duration={900} />}
                <small>%</small>
              </div>
              <div className="hm-meta">
                {dr?.status === 'OK' && dr.delta != null && dr.improvement && (
                  <span>
                    <Delta value={dr.delta} goodWhen={dr.improvement} text={`${dr.delta > 0 ? '+' : ''}${f.number(dr.delta, 1)} pp`} />
                  </span>
                )}
                {dr?.previous != null && (
                  <span>
                    {t('ui.p.c_prev')} <b>{f.number(dr.previous, 2)}%</b>
                  </span>
                )}
                {dr?.status === 'INSUFFICIENT_DATA' && <span>{t('dashboard.kpi.insufficient')}</span>}
                <span>
                  <ServerTag />
                </span>
              </div>
            </>
          )}
          <HeroSpark
            values={sparkPts}
            tipFor={(i) => (
              <>
                <b>{sparkPts[i]?.label}</b>
                <TipRow k={t('ui.p.c_rate')} v={`${f.number(sparkPts[i]?.rate, 2)}%`} />
              </>
            )}
          />
          <div className="hm-scale">
            <span>{sparkPts[0]?.label ?? ''}</span>
            <span>{sparkPts.at(-1)?.label ?? ''}</span>
          </div>
        </div>
      </div>
    </section>
  );

  const filterBar = (
    <div className="dfilters glass" role="region" aria-label={t('dashboard.filters.scope')}>
      <Chip icon="factory" label={t('ui.p.f_site')} value={filters.site} active={filters.site !== 'all'} onChange={(v) => update({ site: v })} options={[{ value: 'all', label: t('ui.dash.allSites') }, ...(opts.data?.sites ?? []).map((x) => ({ value: x.id, label: x.name }))]} /* D5: 'all' = every assigned site; each site selectable */ />
      <span className="fdiv" />
      <Chip icon="line" label={t('ui.p.f_line')} value={filters.line} active={filters.line !== 'all'} onChange={(v) => update({ line: v })} options={options(opts.data?.lines)} />
      <Chip icon="box" label={t('ui.p.f_product')} value={filters.product} active={filters.product !== 'all'} onChange={(v) => update({ product: v })} options={options(opts.data?.products)} />
      <Chip icon="users" label={t('ui.p.f_shift')} value={filters.shift} active={filters.shift !== 'all'} onChange={(v) => update({ shift: v })} options={options(opts.data?.shifts)} />
      <Chip icon="cal" label={t('ui.p.f_period')} value={filters.period} active={filters.period !== '7d'} onChange={(v) => update({ period: v as DashboardFilters['period'] })} options={PERIODS.map((p) => ({ value: p, label: t(`dashboard.periods.${p}`) }))} />
      <span className="sp" />
      {isFiltered && (
        <>
          <span className="b brand">{activeCount} {t('ui.p.f_active')}</span>
          <button type="button" className="btn g sm" onClick={reset}>
            <Icon name="refresh" />
            {t('ui.p.f_reset')}
          </button>
        </>
      )}
      <MockDataPill />
    </div>
  );

  if (kpis.isError && !kpis.data) {
    return (
      <>
        {mast}
        {filterBar}
        <div className="card" style={{ marginTop: 22 }}>
          <ApiErrorState error={kpis.error} onRetry={() => void kpis.refetch()} />
        </div>
      </>
    );
  }

  if (loading) {
    return (
      <>
        {mast}
        {filterBar}
        <div className="mindex">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="mi">
              <div className="sk" style={{ height: 12, width: '60%' }} />
              <div className="sk" style={{ height: 52, width: '70%' }} />
              <span />
              <div className="sk" style={{ height: 10 }} />
            </div>
          ))}
        </div>
        <div className="agrid">
          <div className="card ap" style={{ height: 380, padding: 22 }}>
            <div className="sk" style={{ height: '100%' }} />
          </div>
          <div className="attn" style={{ height: 380 }} />
        </div>
        <div className="row" role="status" style={{ justifyContent: 'center', marginTop: 20, color: 'var(--muted)', font: '500 13px var(--f-ui)' }}>
          <Icon name="sync" className="spin" />
          &nbsp;{t('ui.dash.loadingMetrics')}
        </div>
      </>
    );
  }

  const parRows = (pareto.data?.categories ?? []).map((c) => ({ id: c.id, label: c.label, count: c.count, share: c.share, cumulative: c.cumulative }));
  const trendPts = (trend.data?.points ?? []).map((p) => ({ label: granularity === 'month' ? f.monthYear(p.bucketStart) : f.dayMonth(p.bucketStart), value: p.defects, previous: p.previousDefects, rate: p.defectRate }));
  const ref = pareto.data?.referenceLine ?? null;
  const chartEmpty = (status?: string) => (
    <div className="empty" style={{ padding: '40px 16px' }}>
      {EMPTY_ART}
      <h3>{status === 'INSUFFICIENT_DATA' ? t('dashboard.states.insufficient') : t('dashboard.states.empty')}</h3>
      <p>{status === 'INSUFFICIENT_DATA' ? t('dashboard.states.insufficientBody') : t('dashboard.states.emptyBody')}</p>
    </div>
  );
  const capaRows: Array<[string, number, string]> = capa.data && capa.data.status !== 'NO_DATA'
    ? [
        ['ui.p.capa_open', capa.data.open, 'var(--steel)'],
        ['ui.p.capa_soon', capa.data.dueSoon, 'var(--warn-fill)'],
        ['ui.p.capa_over', capa.data.overdue, 'var(--bad-fill)'],
        ['ui.p.capa_done', capa.data.completedOnTime, 'var(--ok)'],
      ]
    : [];
  const capaTotal = capaRows.reduce((a, r) => a + r[1], 0);
  const capaKpi = kp('capa_on_time');

  return (
    <>
      {mast}
      {filterBar}
      <MetricRow label={t('dashboard.kpis.title')}>
        {kpis.data.kpis.filter((k) => k.id !== 'defect_rate').map((k) => (
          <KpiCell key={k.id} kpi={k} to={k.id === 'held_lots' && canLots ? '/lots' : `/dashboard/kpi/${k.id}${qs}`} />
        ))}
      </MetricRow>

      {empty ? (
        <div className="card blueprint" style={{ marginTop: 22 }}>
          <div className="empty">
            {EMPTY_ART}
            <h3>{t('ui.p.empty_d_t')}</h3>
            <p>{t('ui.p.empty_d_p')}</p>
            <div className="row" style={{ justifyContent: 'center', marginTop: 6 }}>
              <button type="button" className="btn s" onClick={() => update({ period: '30d' })}>{t('ui.p.p_30')}</button>
              <button type="button" className="btn g" onClick={reset}>{t('ui.p.f_reset')}</button>
            </div>
          </div>
        </div>
      ) : (
        <div className="agrid">
          {/* A.1 — Pareto */}
          <section className="card ap tick" aria-labelledby="par-h">
            <div className="panel-t">
              <div>
                <span className="px">{t('ui.dash.px.focus')}</span>
                <h3 id="par-h">{t('ui.p.c_pareto')}</h3>
                <p>{t('ui.p.c_pareto_s')}</p>
              </div>
              <span className="sp" />
              <div className="legend" style={{ flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
                {ref != null && <span><i style={{ background: 'var(--brand)' }} />{t('ui.dash.vital', { n: String(ref) })}</span>}
                <span><i style={{ background: 'var(--steel)' }} />{t('ui.dash.useful')}</span>
                <span><i className="ln" style={{ background: 'var(--ink)' }} />{t('ui.p.c_cum')}</span>
                <button type="button" className="lnk" onClick={() => setParetoTable((v) => !v)} aria-pressed={paretoTable}>
                  <Icon name={paretoTable ? 'report' : 'list'} />
                  {paretoTable ? t('ui.dash.showChart') : t('ui.dash.showTable')}
                </button>
              </div>
            </div>
            <div className="chartwell">
              {pareto.isPending ? (
                <div className="sk" style={{ height: 340, margin: 6 }} />
              ) : pareto.isError ? (
                <ApiErrorState compact error={pareto.error} onRetry={() => void pareto.refetch()} />
              ) : pareto.data.status !== 'OK' || !parRows.length ? (
                chartEmpty(pareto.data.status)
              ) : paretoTable ? (
                <div className="tbl-w" style={{ margin: 6 }}>
                  <table className="tb">
                    <caption className="visually-hidden">{t('ui.p.c_pareto')}</caption>
                    <thead>
                      <tr><th>#</th><th>{t('ui.dash.category')}</th><th className="r">{t('ui.p.c_count')}</th><th className="r">{t('ui.p.c_share')}</th><th className="r">{t('ui.p.c_cum')}</th></tr>
                    </thead>
                    <tbody>
                      {parRows.map((r, i) => (
                        <tr key={r.id} onClick={toDefects(`/defects?category=${r.id}`)}>
                          <td className="mono">{i + 1}</td><td>{r.label}</td><td className="r mono">{r.count}</td><td className="r mono">{f.number(r.share, 1)}%</td><td className="r mono">{f.number(r.cumulative, 1)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <ParetoFigure
                  rows={parRows}
                  reference={ref}
                  label={t('dashboard.pareto.summary', { n: parRows.length, total: pareto.data.total, top: parRows[0]?.label ?? '', share: `${f.number(parRows[0]?.share, 1)}%` })}
                  onPick={(r) => toDefects(`/defects?category=${r.id}`)()}
                  tipFor={(r, i) => (
                    <>
                      <b>#{i + 1} · {r.label}</b>
                      <TipRow k={t('ui.p.c_count')} v={r.count} />
                      <TipRow k={t('ui.p.c_share')} v={`${f.number(r.share, 1)}%`} />
                      <TipRow k={t('ui.p.c_cum')} v={`${f.number(r.cumulative, 1)}%`} />
                      <div className="hint">{t('ui.p.c_click')} →</div>
                    </>
                  )}
                />
              )}
            </div>
          </section>

          {/* B — attention */}
          <aside className="attn" aria-labelledby="at-h">
            <div className="at-h">
              <div>
                <span className="px">{t('ui.dash.px.action')}</span>
                <h3 id="at-h">{t('ui.dash.attention')}</h3>
              </div>
              <span className="sp" />
              {(attention.data?.heldLots.length ?? 0) > 0 && <HoldTag />}
            </div>
            {attention.isPending ? (
              <div style={{ padding: 20 }}><Skeleton height={160} style={{ opacity: 0.3 }} /></div>
            ) : attention.isError ? (
              <div style={{ padding: 12 }}><ApiErrorState compact error={attention.error} onRetry={() => void attention.refetch()} /></div>
            ) : attention.data.heldLots.length + attention.data.criticalDefects.length === 0 ? (
              <div className="at-sec"><p style={{ margin: 0, color: 'var(--slmuted)' }}>{t('ui.dash.noAttention')}</p></div>
            ) : (
              <>
                <div className="at-sec">
                  <div className="at-sl"><Icon name="hold" />{t('ui.p.pn_held')}<b>{attention.data.heldLots.length}</b></div>
                  {attention.data.heldLots.map((h) => {
                    const body = (
                      <>
                        <i />
                        <div>
                          <b><span className="id">{h.code}</span> · {h.product}</b>
                          <small>{h.line} · {withIds(h.reason)}</small>
                        </div>
                        <time>{f.relative(h.heldAt)}</time>
                      </>
                    );
                    return canLots ? <Link key={h.code} className="at-i h" to={`/lots/${h.code}`}>{body}</Link> : <div key={h.code} className="at-i h">{body}</div>;
                  })}
                </div>
                <div className="at-sec" style={{ borderTop: '1px solid rgba(220,230,240,.1)' }}>
                  <div className="at-sl"><Icon name="octa" />{t('ui.p.pn_crit')}<b>{attention.data.criticalDefects.length}</b></div>
                  {attention.data.criticalDefects.map((d) => {
                    const body = (
                      <>
                        <i />
                        <div>
                          <b className="id">{d.ref}</b>
                          <small>{d.title}{d.lotCode && <> · <span className="id">{d.lotCode}</span></>}</small>
                        </div>
                        <time>{f.time(d.detectedAt)}</time>
                      </>
                    );
                    return canDefects ? <Link key={d.ref} className="at-i" to={`/defects/${d.ref}`}>{body}</Link> : <div key={d.ref} className="at-i">{body}</div>;
                  })}
                </div>
              </>
            )}
            {(canDefects || canLots) && (
              <div className="at-f">
                {canDefects && <ButtonLink size="sm" to="/defects">{t('ui.sub.inbox')}</ButtonLink>}
                {canLots && <ButtonLink size="sm" to="/lots">{t('ui.p.k_view')}</ButtonLink>}
              </div>
            )}
          </aside>

          {/* A.2 — trend */}
          <section className="card ap" aria-labelledby="tr-h">
            <div className="panel-t">
              <div>
                <span className="px">{t('ui.dash.px.time')}</span>
                <h3 id="tr-h">{t('ui.p.c_trend')}</h3>
                <p>{t('ui.p.c_trend_s')}</p>
              </div>
              <span className="sp" />
              <div className="seg" role="tablist" aria-label={t('dashboard.trend.granularity')}>
                {GRAN.map(([g, k]) => (
                  <button key={g} type="button" role="tab" aria-selected={granularity === g} className={granularity === g ? 'on' : undefined} onClick={() => update({ granularity: g })}>
                    {t(`ui.p.${k}`)}
                  </button>
                ))}
              </div>
            </div>
            <div className="chartwell">
              <div style={{ padding: '12px 14px 0' }} className="legend">
                <span><i style={{ background: 'var(--steel)' }} />{t('ui.p.c_count')}</span>
                <span><i className="dash" />{t('ui.p.c_prev')}</span>
                <span><i className="ln" style={{ background: 'var(--brand)' }} />{t('ui.p.c_rate')} (%) · {t('ui.dash.ownScale')}</span>
                <span className="sp" />
                <button type="button" className="lnk" onClick={() => setTrendTable((v) => !v)} aria-pressed={trendTable}>
                  <Icon name={trendTable ? 'report' : 'list'} />
                  {trendTable ? t('ui.dash.showChart') : t('ui.dash.showTable')}
                </button>
              </div>
              {trend.isPending ? (
                <div className="sk" style={{ height: 280, margin: 6 }} />
              ) : trend.isError ? (
                <ApiErrorState compact error={trend.error} onRetry={() => void trend.refetch()} />
              ) : trend.data.status !== 'OK' || !trendPts.length ? (
                chartEmpty(trend.data.status)
              ) : trendTable ? (
                <div className="tbl-w" style={{ margin: 6, maxHeight: 300, overflowY: 'auto' }}>
                  <table className="tb">
                    <caption className="visually-hidden">{t('ui.p.c_trend')}</caption>
                    <thead><tr><th>{t('ui.dash.bucket')}</th><th className="r">{t('ui.p.c_count')}</th><th className="r">{t('ui.p.c_prev')}</th><th className="r">{t('ui.p.c_rate')}</th></tr></thead>
                    <tbody>
                      {trend.data.points.map((p) => (
                        <tr key={p.bucketStart} style={{ cursor: 'default' }}>
                          <td className="mono">{f.date(p.bucketStart)}</td><td className="r mono">{p.defects}</td><td className="r mono">{p.previousDefects ?? '—'}</td><td className="r mono">{p.defectRate == null ? '—' : `${f.number(p.defectRate, 2)}%`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <TrendFigure
                  points={trendPts}
                  label={t('ui.p.c_trend')}
                  rateLabel={t('ui.p.c_rate')}
                  onPick={toDefects(`/defects${qs}`)}
                  tipFor={(d) => (
                    <>
                      <b>{d.label}</b>
                      <TipRow k={t('ui.p.c_count')} v={d.value} />
                      {d.previous != null && <TipRow k={t('ui.p.c_prev')} v={d.previous} />}
                      {d.rate != null && <TipRow k={t('ui.p.c_rate')} v={`${f.number(d.rate, 2)}%`} />}
                    </>
                  )}
                />
              )}
            </div>
          </section>

          {/* A.3 — CAPA */}
          <section className="card ap4" aria-labelledby="capa-h">
            <div className="panel-t">
              <div>
                <span className="px">CAPA</span>
                <h3 id="capa-h">{t('ui.p.pn_capa')}</h3>
              </div>
            </div>
            {capa.isPending ? (
              <div style={{ padding: 20 }}><Skeleton height={160} /></div>
            ) : capa.isError ? (
              <ApiErrorState compact error={capa.error} onRetry={() => void capa.refetch()} />
            ) : capa.data.status === 'NO_DATA' ? (
              // CAPA arrives with F7 (decision 7): name the module, do not suggest a filter
              <div className="empty" style={{ padding: '40px 16px' }}>
                {EMPTY_ART}
                <h3>{t('dashboard.states.unavailable')}</h3>
                <p>{t('dashboard.states.f7')}</p>
              </div>
            ) : (
              <div className="capa-viz">
                <div className="capa-big">
                  <span className="v">{capaKpi?.value == null ? '—' : <CountUp value={capaKpi.value} format={(n) => f.number(n, 0)} />}<small>%</small></span>
                  <span className="muted" style={{ fontSize: 12, paddingBottom: 6 }}>
                    {t('ui.p.k_capa')}
                    <br />
                    {capaKpi?.delta != null && capaKpi.improvement && <Delta value={capaKpi.delta} goodWhen={capaKpi.improvement} text={`${capaKpi.delta > 0 ? '+' : ''}${f.number(capaKpi.delta, 1)} pp`} />}
                  </span>
                </div>
                <div className="capa-stack">
                  {capaRows.map(([k, n, c], i) => (
                    <Link key={k} to={`/dashboard/kpi/capa_on_time${qs}`} style={{ flex: n, background: c, animationDelay: `${i * 90}ms`, color: k === 'ui.p.capa_soon' ? '#111' : undefined, textDecoration: 'none' }} title={t(k as 'ui.p.capa_open')}>
                      {n}
                    </Link>
                  ))}
                </div>
                <div className="capa-leg">
                  {capaRows.map(([k, n, c]) => (
                    <div key={k}><i style={{ background: c }} /><span>{t(k as 'ui.p.capa_open')}</span><b>{n}</b></div>
                  ))}
                </div>
                <p className="help" style={{ margin: 0 }}>
                  {t('ui.dash.actionsInScope', { n: String(capaTotal) })} · <MockDataPill />
                </p>
                <p className="help" style={{ margin: 0 }}>{t('dashboard.capa.note')}</p>
              </div>
            )}
          </section>

          {/* C.1 — recent inspections */}
          <section className="card ap" aria-labelledby="rec-h">
            <div className="panel-t">
              <div>
                <span className="px">{t('ui.dash.px.floor')}</span>
                <h3 id="rec-h">{t('ui.p.pn_recent')}</h3>
              </div>
              <span className="sp" />
              {canInspections && (
                <ButtonLink variant="ghost" size="sm" to="/inspections" icon={undefined}>
                  {t('ui.p.pn_viewall')}
                  <Icon name="arrow" className="flip" />
                </ButtonLink>
              )}
            </div>
            {recent.isPending ? (
              <div style={{ padding: 20 }}><Skeleton height={180} /></div>
            ) : recent.isError ? (
              <ApiErrorState compact error={recent.error} onRetry={() => void recent.refetch()} />
            ) : recent.data.length === 0 ? (
              <div className="empty"><h3>{t('ui.dash.noRecent')}</h3></div>
            ) : (
              <>
                <div className="tbl-w resp" style={{ margin: '12px 6px 6px' }}>
                  <table className="tb">
                    <caption className="visually-hidden">{t('ui.p.pn_recent')}</caption>
                    <thead>
                      <tr><th>{t('ui.p.col_insp')}</th><th>{t('ui.p.col_lot')}</th><th>{t('ui.p.col_line')}</th><th>{t('ui.p.col_inspector')}</th><th>{t('ui.p.col_result')}</th><th className="r">{t('ui.p.col_time')}</th></tr>
                    </thead>
                    <tbody>
                      {recent.data.map((r) => (
                        <tr key={r.id} tabIndex={canInspections ? 0 : undefined} onClick={canInspections ? () => navigate(`/inspections/${r.id}`) : undefined} onKeyDown={canInspections ? (e) => e.key === 'Enter' && navigate(`/inspections/${r.id}`) : undefined}>
                          <td><RecordId>{r.id}</RecordId></td>
                          <td><RecordId>{r.lotCode}</RecordId></td>
                          <td className="mono">{r.line}</td>
                          <td>{r.inspector}</td>
                          <td><OutcomeTag outcome={r.outcome} /></td>
                          <td className="r mono">{f.time(r.at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="cards-only" style={{ padding: 12 }}>
                  {recent.data.map((r) => {
                    const body = (
                      <>
                        <div className="top"><RecordId>{r.id}</RecordId><OutcomeTag outcome={r.outcome} /></div>
                        <small className="muted"><span className="id">{r.lotCode}</span> · {r.line} · {r.inspector} · {f.time(r.at)}</small>
                      </>
                    );
                    return canInspections ? <Link key={r.id} className="mcard" to={`/inspections/${r.id}`}>{body}</Link> : <div key={r.id} className="mcard">{body}</div>;
                  })}
                </div>
              </>
            )}
          </section>

          {/* C.2 — activity */}
          <section className="card ap4" aria-labelledby="act-h">
            <div className="panel-t">
              <div>
                <span className="px">{t('ui.dash.px.log')}</span>
                <h3 id="act-h">{t('ui.p.pn_act')}</h3>
              </div>
            </div>
            {activity.isPending ? (
              <div style={{ padding: 20 }}><Skeleton height={160} /></div>
            ) : activity.isError ? (
              <ApiErrorState compact error={activity.error} onRetry={() => void activity.refetch()} />
            ) : activity.data.length === 0 ? (
              <div className="empty"><h3>{t('ui.dash.noActivity')}</h3></div>
            ) : (
              <ul className="feed tl" style={{ marginTop: 10 }}>
                {activity.data.map((a) => {
                  const [tone, icon] = ACT[a.kind];
                  return (
                    <li key={a.id}>
                      <span className={`fi ${tone}`}><Icon name={icon} /></span>
                      <div><b>{withIds(a.text)}</b></div>
                      <time>{f.relative(a.at)}</time>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}
      {!empty && dr?.status === 'INSUFFICIENT_DATA' && <StateBlock compact tone="info" title={t('dashboard.states.insufficient')} description={t('dashboard.states.insufficientBody')} />}
    </>
  );
}
