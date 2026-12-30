import { useQueryClient } from '@tanstack/react-query';
import { useState, useSyncExternalStore } from 'react';
import { Icon } from '@/design-system';
import { useI18n } from '@/i18n';
import { networkStore, useNetwork } from '@/lib/offline';
import { mockScenario, type FailMode, type MockScenario } from '@/mocks/scenario';
import { USER_ROLES } from '@/types/domain';
import s from './ScenarioPanel.module.css';

/**
 * PROTOTYPE CONTROLS — mock mode only. Drives the mock backend so every state
 * (role, offline, errors, insufficient data) can be reviewed. Never shipped in live mode.
 */
export default function ScenarioPanel() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const sc = useSyncExternalStore(mockScenario.subscribe, mockScenario.get);
  const { simulatedOffline } = useNetwork();
  const set = (p: Partial<MockScenario>, refresh = true) => {
    mockScenario.set(p);
    if (refresh) void qc.resetQueries();
  };
  const opts = <V extends string>(value: V, list: V[], onPick: (v: V) => void, label: (v: V) => string) => (
    <div className={s.opts}>
      {list.map((v) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onPick(v)}>
          {label(v)}
        </button>
      ))}
    </div>
  );
  return (
    <>
      <button type="button" className={s.fab} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <Icon name={open ? 'x' : 'mock'} />
        {t('scenario.button')}
      </button>
      {open && (
        <section className={s.panel} aria-label={t('scenario.title')}>
          <h2>{t('scenario.title')}</h2>
          <p>{t('scenario.intro')}</p>
          <label className={s.row}>
            <span>{t('scenario.role')}</span>
            <select value={sc.role} onChange={(e) => set({ role: e.target.value as MockScenario['role'] })}>
              {USER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {t(`enums.role.${r}`)}
                </option>
              ))}
            </select>
          </label>
          <div className={s.row}>
            <span>{t('scenario.network')}</span>
            {opts(simulatedOffline ? 'off' : 'on', ['on', 'off'], (v) => networkStore.setSimulatedOffline(v === 'off'), (v) => t(v === 'on' ? 'shell.net.online' : 'shell.net.offline'))}
          </div>
          <div className={s.row}>
            <span>{t('scenario.latency')}</span>
            {opts(sc.latency, ['fast', 'normal', 'slow'], (v) => set({ latency: v }, false), (v) => t(`scenario.latencies.${v}`))}
          </div>
          <div className={s.row}>
            <span>{t('scenario.failNext')}</span>
            {opts<FailMode | 'none'>(sc.failNext ?? 'none', ['none', 'server', 'conflict', 'expired', 'forbidden'], (v) => set({ failNext: v === 'none' ? null : v }, false), (v) => t(`scenario.fails.${v}`))}
          </div>
          <div className={s.row}>
            <span>{t('scenario.reads')}</span>
            {opts(sc.failReads ? 'fail' : 'ok', ['ok', 'fail'], (v) => set({ failReads: v === 'fail' }), (v) => t(`scenario.readModes.${v}`))}
          </div>
          <div className={s.row}>
            <span>{t('scenario.dashboard')}</span>
            {opts(sc.dashboard, ['normal', 'insufficient', 'empty'], (v) => set({ dashboard: v }), (v) => t(`scenario.dashboardModes.${v}`))}
          </div>
          <div className={s.row}>
            <span>{t('scenario.uploads')}</span>
            {opts(sc.uploadFailure ? 'fail' : 'ok', ['ok', 'fail'], (v) => set({ uploadFailure: v === 'fail' }, false), (v) => t(`scenario.readModes.${v}`))}
          </div>
          <p className={s.pin}>{t('scenario.pin')}</p>
          <div className={s.opts}>
            <button type="button" onClick={() => window.location.reload()}>
              {t('scenario.reset')}
            </button>
          </div>
        </section>
      )}
    </>
  );
}
