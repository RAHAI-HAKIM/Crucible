import type { CSSProperties, ReactNode } from 'react';
import { cx } from '@/lib/utils/cx';
import { Icon, type IconName } from '../icons/Icon';

/** Filter bar (.filters.glass). */
export function FilterBar({ lead, children, end, style, sticky = true }: { lead?: ReactNode; children: ReactNode; end?: ReactNode; style?: CSSProperties; sticky?: boolean }) {
  return (
    <div className="filters glass" role="group" aria-label={typeof lead === 'string' ? lead : undefined} style={{ ...(sticky ? null : { position: 'static' }), ...style }}>
      {lead && typeof lead !== 'string' && lead}
      {children}
      <span className="sp" />
      {end}
    </div>
  );
}

export interface FilterOption {
  value: string;
  label: string;
  /** shown but not selectable */
  disabled?: boolean;
}

export interface FilterSelectProps {
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (v: string) => void;
  /** value considered "no filter" (default 'all') */
  neutralValue?: string;
  icon?: IconName;
}

/** Filter chip (.fchip: small label + bold value + chevron) backed by a native select for keyboard, screen-reader and touch use. */
export function FilterSelect({ label, value, options, onChange, neutralValue = 'all', icon }: FilterSelectProps) {
  const current = options.find((o) => o.value === value)?.label ?? value;
  return (
    <span className={cx('fchip', value !== neutralValue && 'act')} style={{ position: 'relative' }}>
      {icon && <Icon name={icon} />}
      <small aria-hidden>{label}</small>
      <b aria-hidden>{current}</b>
      <Icon name="chevd" />
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%' }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
    </span>
  );
}

/** Search field (.search). */
export function SearchInput({ value, onChange, placeholder, label, style }: { value: string; onChange: (v: string) => void; placeholder: string; label: string; style?: CSSProperties }) {
  return (
    <label className="search" style={{ maxWidth: 280, ...style }}>
      <span className="sr">{label}</span>
      <Icon name="search" />
      <input type="search" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} style={{ paddingInlineEnd: 12 }} />
    </label>
  );
}

export function FilterCount({ children }: { children: ReactNode }) {
  return (
    <span className="mono muted" style={{ fontSize: 12 }}>
      {children}
    </span>
  );
}

export function ClearFilters({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="btn g sm" onClick={onClick}>
      <Icon name="x" />
      {children}
    </button>
  );
}

/** Toggle chip (.fchip) for on/off filters such as "My tasks". */
export function FilterToggle({ on, onClick, icon, children }: { on: boolean; onClick: () => void; icon?: IconName; children: ReactNode }) {
  return (
    <button type="button" className={cx('fchip', on && 'act')} aria-pressed={on} onClick={onClick}>
      {icon && <Icon name={icon} />}
      <b>{children}</b>
    </button>
  );
}
