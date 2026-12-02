import { Icon } from '@/design-system';
import { useI18n } from '@/i18n';

/** On-screen numeric keypad (.keypad) for gloved/tablet entry (§6.3). Shown in shop-floor (tablet) layouts. Decimal key follows the locale. */
export function MeasurementKeypad({ onKey, onOk, okLabel, decimalSeparator, disabled }: { onKey: (k: string) => void; onOk?: () => void; okLabel?: string; decimalSeparator: string; disabled?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="keypad" role="group" aria-label={t('inspections.exec.keypad')} dir="ltr">
      {['7', '8', '9', '4', '5', '6', '1', '2', '3', decimalSeparator, '0'].map((k) => (
        <button key={k} type="button" onClick={() => onKey(k === decimalSeparator ? '.' : k)} disabled={disabled}>
          {k}
        </button>
      ))}
      <button type="button" onClick={() => onKey('back')} aria-label={t('inspections.pin.delete')} disabled={disabled}>
        <Icon name="backspace" />
      </button>
      {onOk && (
        <button type="button" className="kok" onClick={onOk} disabled={disabled}>
          <Icon name="check" /> {okLabel}
        </button>
      )}
    </div>
  );
}
