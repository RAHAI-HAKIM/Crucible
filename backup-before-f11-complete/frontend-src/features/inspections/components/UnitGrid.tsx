import { Icon } from '@/design-system';
import { useI18n } from '@/i18n';
import { cx } from '@/lib/utils/cx';
import type { UnitState } from '../types';

export interface UnitCell {
  unit: number;
  state: UnitState;
  queued?: boolean;
}

const CLS: Record<UnitState, string | undefined> = { PASS: 'ok', FAIL: 'bad', PARTIAL: 'part', NOT_MEASURED: 'part', EMPTY: undefined };

/** Sample-unit map (.umap .uc). State is shown by fill AND by the accessible name (never colour alone). */
export function UnitGrid({ units, current, onSelect, legend = true }: { units: UnitCell[]; current?: number; onSelect?: (u: number) => void; legend?: boolean }) {
  const { t } = useI18n();
  return (
    <div>
      <div className={cx('umap', onSelect && 'pick')} role="list" aria-label={t('inspections.units.label')}>
        {units.map((u) => {
          const label = `${t('inspections.units.unit')} ${u.unit} · ${t(`enums.unitState.${u.state}`)}${u.queued ? ` · ${t('common.queued')}` : ''}`;
          const cls = cx('uc', CLS[u.state], u.unit === current && 'cur');
          const content = (
            <>
              {u.unit}
              {u.queued && <Icon name="sync" size={8} />}
            </>
          );
          return onSelect ? (
            <button key={u.unit} role="listitem" type="button" className={cls} aria-current={u.unit === current ? 'true' : undefined} aria-label={label} title={label} onClick={() => onSelect(u.unit)}>
              {content}
            </button>
          ) : (
            <span key={u.unit} role="listitem" className={cls} aria-label={label} title={label}>
              {content}
            </span>
          );
        })}
      </div>
      {legend && (
        <div className="legend" style={{ marginBlockStart: 10 }}>
          {(['PASS', 'FAIL', 'PARTIAL', 'EMPTY'] as UnitState[]).map((st) => (
            <span key={st} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <i className={cx('uc', CLS[st])} style={{ width: 12, height: 12, display: 'inline-block' }} aria-hidden />
              {t(`enums.unitState.${st}`)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
