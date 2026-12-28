import type { ReactNode } from 'react';
import { Delta, Icon, MetricCell, Popover, Tag } from '@/design-system';
import { CountUp, ServerTag } from '@/components';
import { useI18n } from '@/i18n';
import { useFormat, type Formatters } from '@/lib/format';
import type { Kpi } from '../types';

const NO: Record<Kpi['id'], string> = {
  defect_rate: '01', first_pass_yield: '02', open_ncrs: '03', capa_on_time: '04', inspections_today: '05', held_lots: '06', overdue_actions: '07',
};

/** KPIs whose records arrive with F6 / F7 (decision 7, mirrors the backend NOT_BUILT): their empty state names the
 * module instead of suggesting a filter. Remove an entry when its module ships. */
export const NOT_BUILT: Partial<Record<Kpi['id'], 'f6' | 'f7'>> = { open_ncrs: 'f6', capa_on_time: 'f7', overdue_actions: 'f7' };

export const kpiValue = (k: Kpi, f: Formatters) => (k.value == null ? '—' : k.unit === 'percent' ? f.number(k.value, k.id === 'defect_rate' ? 2 : 1) : f.number(k.value));

/** Metric definition: what it counts, who calculates it, and whether the formula is confirmed. */
export function KpiDefinition({ kpi, onDark }: { kpi: Kpi; onDark?: boolean }) {
  const { t } = useI18n();
  return (
    <Popover
      label={t('dashboard.def.title', { kpi: t(`dashboard.kpi.${kpi.id}`) })}
      trigger={(p) => (
        <button
          type="button"
          className="ib"
          aria-label={t('dashboard.def.open', { kpi: t(`dashboard.kpi.${kpi.id}`) })}
          style={{ width: 30, height: 30, ...(onDark ? { color: 'var(--slmuted)' } : null) }}
          {...p}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            p.onClick();
          }}
        >
          <Icon name="info" />
        </button>
      )}
    >
      <div className="grid" style={{ gap: 8, color: 'var(--ink)' }}>
        <b>{t('ui.p.k_def')} · {t(`dashboard.kpi.${kpi.id}`)}</b>
        <span>{t(`dashboard.def.${kpi.id}`)}</span>
        {/* the backend basis already states the FPY limitation; show the frontend copy only when there is no basis */}
        {kpi.id === 'first_pass_yield' && !kpi.definition.basis && <span>{t('dashboard.def.first_pass_yield_limits')}</span>}
        {kpi.definition.basis && <span className="muted">{t('dashboard.def.basis')}{t('common.colon')}{kpi.definition.basis}</span>}
        {kpi.sampleBase != null && <span className="muted">{t('dashboard.def.sample', { n: kpi.sampleBase })}</span>}
        {!kpi.definition.formulaConfirmed && <span className="help">{t('ui.p.k_formula')}</span>}
        {!kpi.definition.formulaConfirmed && <Tag tone="warn" icon={<Icon name="help" />}>{t('dashboard.def.unconfirmed')}</Tag>}
        <ServerTag />
      </div>
    </Popover>
  );
}

const pts = (f: Formatters, v: number) => `${v > 0 ? '+' : ''}${f.number(v, 1)} pp`;

/** One cell of the metric index (.mi), wired to the backend KPI. */
export function KpiCell({ kpi, to }: { kpi: Kpi; to: string }) {
  const { t } = useI18n();
  const f = useFormat();
  const b = kpi.breakdown ?? {};
  const ok = kpi.status === 'OK' && kpi.value != null;
  const val = kpi.value ?? 0;
  const tone = kpi.id === 'held_lots' && val > 0 ? 'hold' : kpi.id === 'overdue_actions' && val > 0 ? 'warn' : 'neutral';

  const delta =
    ok && kpi.delta != null && kpi.improvement ? (
      <Delta value={kpi.delta} goodWhen={kpi.improvement} text={kpi.unit === 'percent' ? pts(f, kpi.delta) : t('dashboard.kpi.deltaCount', { v: `${kpi.delta > 0 ? '+' : ''}${f.number(kpi.delta)}` })} />
    ) : undefined;

  let sub: ReactNode;
  let viz: ReactNode;
  const notBuilt = NOT_BUILT[kpi.id];
  if (!ok) sub = notBuilt && kpi.status === 'NO_DATA' ? t(`dashboard.states.${notBuilt}`) : kpi.status === 'INSUFFICIENT_DATA' ? t('dashboard.kpi.insufficient') : t('dashboard.kpi.noData');
  else if (kpi.id === 'first_pass_yield' || kpi.id === 'capa_on_time') {
    sub = kpi.previous != null ? t('ui.dash.vsPrevShort', { v: `${f.number(kpi.previous, 1)}%` }) : undefined;
    viz = (
      <div className="mi-bar">
        <i style={{ width: `${Math.min(100, val)}%`, background: kpi.id === 'first_pass_yield' ? 'var(--ok)' : 'var(--ink)' }} />
        <i style={{ flex: 1, background: 'var(--line2)' }} />
      </div>
    );
  } else if (kpi.id === 'open_ncrs') {
    sub = b.critical != null ? (
      <span className="sev c">
        <Icon name="octa" />
        {b.critical} {t('ui.p.k_critical')}
      </span>
    ) : undefined;
    viz = val > 0 ? (
      <div className="mi-bar">
        <i style={{ width: `${((b.critical ?? 0) / val) * 100}%`, background: 'var(--bad-fill)' }} />
        <i style={{ flex: 1, background: 'var(--steel)', opacity: 0.5 }} />
      </div>
    ) : undefined;
  } else if (kpi.id === 'inspections_today') {
    const d = b.completed ?? 0, p = b.inProgress ?? 0, pl = b.planned ?? 0;
    sub = (
      <>
        <span><b>{d}</b> {t('ui.p.k_done')} · <b>{p}</b> {t('ui.p.k_prog')} ·</span>{' '}
        <span><b>{pl}</b> {t('ui.p.k_planned')}</span>
      </>
    );
    viz = val > 0 ? (
      <div className="mi-bar">
        <i style={{ width: `${(d / val) * 100}%`, background: 'var(--ok)' }} />
        <i style={{ width: `${(p / val) * 100}%`, background: 'var(--info)' }} />
        <i style={{ flex: 1, background: 'var(--line2)' }} />
      </div>
    ) : undefined;
  } else if (kpi.id === 'held_lots') {
    sub = (
      <>
        <span style={{ display: 'block' }}>{t('dashboard.kpi.heldScope')}</span>
        {b.oldestHours != null && <span>{t('ui.p.k_oldest')}{t('common.colon')}<b>{f.hours(b.oldestHours)}</b></span>}{' '}
        <span className="lnk">{t('ui.p.k_view')} <Icon name="arrow" className="flip" /></span>
      </>
    );
  } else if (kpi.id === 'overdue_actions') {
    sub = b.overdueVsPrevious != null ? t('ui.dash.overdueVsPrev', { v: `${b.overdueVsPrevious > 0 ? '+' : ''}${b.overdueVsPrevious}` }) : undefined;
  }

  return (
    <MetricCell
      no={NO[kpi.id]}
      label={t(`dashboard.kpi.${kpi.id}`)}
      value={kpi.value == null ? '—' : <CountUp value={kpi.value} format={(n) => (kpi.unit === 'percent' ? f.number(n, kpi.id === 'defect_rate' ? 2 : 1) : f.number(Math.round(n)))} />}
      unit={kpi.value != null && kpi.unit === 'percent' ? '%' : undefined}
      sub={sub}
      delta={kpi.id === 'held_lots' || kpi.id === 'open_ncrs' || kpi.id === 'inspections_today' ? undefined : delta}
      viz={viz}
      tone={tone}
      to={to}
      ariaLabel={`${t(`dashboard.kpi.${kpi.id}`)}: ${kpiValue(kpi, f)}${kpi.unit === 'percent' && kpi.value != null ? ' %' : ''}. ${t('dashboard.kpi.drill')}`}
      info={kpi.id === 'held_lots' || kpi.id === 'inspections_today' ? undefined : <KpiDefinition kpi={kpi} />}
    />
  );
}
