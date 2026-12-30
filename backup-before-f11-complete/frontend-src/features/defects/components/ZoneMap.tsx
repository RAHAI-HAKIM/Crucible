import type { KeyboardEvent } from 'react';
import type { NamedRef } from '@/types/api';
import { useI18n } from '@/i18n';
import s from './defects.module.css';

/**
 * Part-zone selector drawn as a shaft schematic. Zones come from the backend catalogue.
 * Keyboard: radio-group semantics, arrow keys move selection (always left→right along the part).
 */
export function ZoneMap({ zones, value, onChange, label }: { zones: NamedRef[]; value: string; onChange: (id: string) => void; label: string }) {
  const { t } = useI18n();
  const idx = zones.findIndex((z) => z.id === value);
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = zones[(Math.max(idx, 0) + d + zones.length) % zones.length];
    if (next) {
      onChange(next.id);
      (e.currentTarget.parentElement?.querySelector(`[data-id="${next.id}"]`) as HTMLElement | null)?.focus();
    }
  };
  return (
    <div className={s.zoneMap}>
      <div role="radiogroup" aria-label={label} className={s.shaft}>
        {zones.map((z, i) => (
          <button
            key={z.id}
            type="button"
            role="radio"
            data-id={z.id}
            aria-checked={z.id === value}
            tabIndex={z.id === value || (idx < 0 && i === 0) ? 0 : -1}
            className={s.zone}
            onClick={() => onChange(z.id === value ? '' : z.id)}
            onKeyDown={onKey}
          >
            {z.name}
          </button>
        ))}
      </div>
      <div className="row">
        <span className="muted">{value ? t('defects.report.zoneSelected', { zone: zones[idx]?.name ?? value }) : t('defects.report.zoneNone')}</span>
        {value && (
          <button type="button" className="ml-auto" onClick={() => onChange('')} style={{ textDecoration: 'underline', fontSize: 'var(--fs-sm)' }}>
            {t('defects.report.zoneClear')}
          </button>
        )}
      </div>
    </div>
  );
}
