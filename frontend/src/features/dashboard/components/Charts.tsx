import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { SegmentedControl } from '@/design-system';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import type { ParetoResponse, TrendGranularity, TrendResponse } from '../types';
import { baseOption, EChart } from './EChart';
import s from './dashboard.module.css';

type View = 'chart' | 'table';

function ViewToggle({ value, onChange }: { value: View; onChange: (v: View) => void }) {
  const { t } = useI18n();
  return (
    <SegmentedControl<View>
      label={t('dashboard.chart.view')}
      value={value}
      onChange={onChange}
      options={[{ value: 'chart', label: t('dashboard.chart.chart') }, { value: 'table', label: t('dashboard.chart.table') }]}
    />
  );
}

function Swatch({ kind }: { kind: 'accent' | 'series' | 'dashed' }) {
  return <span className={s.swatch} data-kind={kind} aria-hidden />;
}

/**
 * Defect Pareto. Shares and cumulative shares are calculated by the backend; the "vital few"
 * cut-off is the server's reference line. One axis only: cumulative % lives in the tooltip and table.
 */
export function ParetoChart({ data }: { data: ParetoResponse }) {
  const { t } = useI18n();
  const f = useFormat();
  const nav = useNavigate();
  const [view, setView] = useState<View>('chart');
  const cut = data.referenceLine;
  const vital = (cum: number, i: number) => cut != null && (cum <= cut || i === 0);
  const top = data.categories[0];

  return (
    <div className={s.chartBlock}>
      <div className={s.chartHead}>
        <div className={s.legend}>
          {cut != null && <span><Swatch kind="accent" />{t('dashboard.pareto.vital', { pct: f.number(cut) })}</span>}
          <span><Swatch kind="series" />{t('dashboard.pareto.other')}</span>
        </div>
        <ViewToggle value={view} onChange={setView} />
      </div>
      {view === 'chart' ? (
        <EChart
          label={t('dashboard.pareto.summary', { n: data.categories.length, total: f.number(data.total), top: top?.label ?? '—', share: f.percent(top?.share ?? 0) })}
          height={Math.max(220, data.categories.length * 38 + 50)}
          deps={[data, f]}
          build={(c, rtl) => {
            const b = baseOption(c, rtl);
            const rows = data.categories;
            return {
              ...b,
              grid: { left: rtl ? 40 : 150, right: rtl ? 150 : 40, top: 8, bottom: 28 },
              tooltip: {
                ...b.tooltip,
                trigger: 'item',
                formatter: (p: { dataIndex: number }) => {
                  const r = rows[p.dataIndex];
                  return r ? `<b>${r.label}</b><br/>${t('dashboard.pareto.count')}${t('common.colon')}${f.number(r.count)}<br/>${t('dashboard.pareto.share')}${t('common.colon')}${f.percent(r.share)}<br/>${t('dashboard.pareto.cumulative')}${t('common.colon')}${f.percent(r.cumulative)}` : '';
                },
              },
              xAxis: { type: 'value', inverse: rtl, ...b.axisCommon, axisLine: { show: false }, minInterval: 1 },
              yAxis: {
                type: 'category',
                inverse: true,
                position: rtl ? 'right' : 'left',
                data: rows.map((r) => r.label),
                ...b.axisCommon,
                axisLabel: { color: c.ink, fontFamily: c.font, fontSize: 12, width: 140, overflow: 'truncate' },
                splitLine: { show: false },
              },
              series: [
                {
                  type: 'bar',
                  barMaxWidth: 22,
                  cursor: 'pointer',
                  data: rows.map((r, i) => ({ value: r.count, itemStyle: { color: vital(r.cumulative, i) ? c.accent : c.series, borderRadius: rtl ? [4, 0, 0, 4] : [0, 4, 4, 0] } })),
                  label: {
                    show: true,
                    position: rtl ? 'left' : 'right',
                    color: c.ink,
                    fontFamily: c.mono,
                    fontSize: 11,
                    formatter: (p: { dataIndex: number; value: number }) => (p.dataIndex < 3 ? f.number(p.value) : ''),
                  },
                },
              ],
            };
          }}
        />
      ) : (
        <ParetoTable data={data} />
      )}
      <div className={s.chartFoot}>
        <span className={s.muted}>{t('dashboard.pareto.total', { n: f.number(data.total) })}</span>
        {data.categories.length > 0 && (
          <button type="button" className={s.linkBtn} onClick={() => top && nav(`/defects?category=${encodeURIComponent(top.id)}`)}>
            {t('dashboard.pareto.drillTop', { label: top?.label ?? '' })}
          </button>
        )}
      </div>
    </div>
  );
}

function ParetoTable({ data }: { data: ParetoResponse }) {
  const { t } = useI18n();
  const f = useFormat();
  return (
    <table className={s.table}>
      <caption className="visually-hidden">{t('dashboard.pareto.title')}</caption>
      <thead>
        <tr>
          <th scope="col">{t('dashboard.pareto.category')}</th>
          <th scope="col" className={s.num}>{t('dashboard.pareto.count')}</th>
          <th scope="col" className={s.num}>{t('dashboard.pareto.share')}</th>
          <th scope="col" className={s.num}>{t('dashboard.pareto.cumulative')}</th>
        </tr>
      </thead>
      <tbody>
        {data.categories.map((r) => (
          <tr key={r.id}>
            <th scope="row"><Link to={`/defects?category=${encodeURIComponent(r.id)}`}>{r.label}</Link></th>
            <td className={s.num}>{f.number(r.count)}</td>
            <td className={s.num}>{f.percent(r.share)}</td>
            <td className={s.num}>{f.percent(r.cumulative)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Defects over time, this period vs the previous one. Bucketing is done by the backend. */
export function TrendChart({ data, granularity, onGranularity }: { data: TrendResponse; granularity: TrendGranularity; onGranularity: (g: TrendGranularity) => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const [view, setView] = useState<View>('chart');
  const fmtBucket = (iso: string) => (granularity === 'month' ? f.date(iso).replace(/^\d+\s*/, '') : f.date(iso));
  const hasPrev = data.points.some((p) => p.previousDefects != null);
  const total = data.points.reduce((a, p) => a + p.defects, 0);
  const last = data.points[data.points.length - 1];

  return (
    <div className={s.chartBlock}>
      <div className={s.chartHead}>
        <SegmentedControl<TrendGranularity>
          label={t('dashboard.trend.granularity')}
          value={granularity}
          onChange={onGranularity}
          options={(['day', 'week', 'month'] as const).map((g) => ({ value: g, label: t(`dashboard.trend.g.${g}`) }))}
        />
        <div className={s.legend}>
          <span><Swatch kind="series" />{t('dashboard.trend.current')}</span>
          {hasPrev && <span><Swatch kind="dashed" />{t('dashboard.trend.previous')}</span>}
        </div>
        <ViewToggle value={view} onChange={setView} />
      </div>
      {view === 'chart' ? (
        <EChart
          label={t('dashboard.trend.summary', { n: data.points.length, total: f.number(total), last: f.number(last?.defects ?? 0) })}
          deps={[data, f, granularity]}
          build={(c, rtl) => {
            const b = baseOption(c, rtl);
            return {
              ...b,
              grid: { ...b.grid, right: rtl ? 44 : 72, left: rtl ? 72 : 44 },
              tooltip: {
                ...b.tooltip,
                formatter: (ps: Array<{ dataIndex: number }>) => {
                  const p = data.points[ps[0]?.dataIndex ?? 0];
                  if (!p) return '';
                  return `<b>${fmtBucket(p.bucketStart)}</b><br/>${t('dashboard.trend.current')}${t('common.colon')}${f.number(p.defects)}${p.previousDefects != null ? `<br/>${t('dashboard.trend.previous')}${t('common.colon')}${f.number(p.previousDefects)}` : ''}${p.defectRate != null ? `<br/>${t('dashboard.kpi.defect_rate')}: ${f.percent(p.defectRate, 2)}` : ''}`;
                },
              },
              xAxis: { type: 'category', inverse: rtl, boundaryGap: false, data: data.points.map((p) => fmtBucket(p.bucketStart)), ...b.axisCommon, splitLine: { show: false } },
              yAxis: { type: 'value', position: rtl ? 'right' : 'left', minInterval: 1, ...b.axisCommon, axisLine: { show: false } },
              series: [
                ...(hasPrev
                  ? [{
                      type: 'line',
                      name: t('dashboard.trend.previous'),
                      data: data.points.map((p) => p.previousDefects),
                      symbol: 'none',
                      lineStyle: { color: c.previous, width: 2, type: 'dashed' },
                      itemStyle: { color: c.previous },
                      endLabel: { show: true, color: c.muted, fontFamily: c.mono, fontSize: 11, formatter: t('dashboard.trend.prevShort') },
                      z: 1,
                    }]
                  : []),
                {
                  type: 'line',
                  name: t('dashboard.trend.current'),
                  data: data.points.map((p) => p.defects),
                  symbol: 'circle',
                  symbolSize: 8,
                  showSymbol: false,
                  lineStyle: { color: c.series, width: 2 },
                  itemStyle: { color: c.series, borderColor: c.surface, borderWidth: 2 },
                  endLabel: { show: true, color: c.ink, fontFamily: c.mono, fontSize: 11, fontWeight: 700, formatter: (p: { value: number }) => f.number(p.value) },
                  z: 2,
                },
              ],
            };
          }}
        />
      ) : (
        <table className={s.table}>
          <caption className="visually-hidden">{t('dashboard.trend.title')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('dashboard.trend.bucket')}</th>
              <th scope="col" className={s.num}>{t('dashboard.trend.current')}</th>
              {hasPrev && <th scope="col" className={s.num}>{t('dashboard.trend.previous')}</th>}
              <th scope="col" className={s.num}>{t('dashboard.kpi.defect_rate')}</th>
            </tr>
          </thead>
          <tbody>
            {data.points.map((p) => (
              <tr key={p.bucketStart}>
                <th scope="row">{fmtBucket(p.bucketStart)}</th>
                <td className={s.num}>{f.number(p.defects)}</td>
                {hasPrev && <td className={s.num}>{f.number(p.previousDefects)}</td>}
                <td className={s.num}>{f.percent(p.defectRate, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
