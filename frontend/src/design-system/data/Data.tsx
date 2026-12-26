import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { cx } from '@/lib/utils/cx';
import { Icon, type IconName } from '../icons/Icon';

export type MetricTone = 'neutral' | 'ok' | 'bad' | 'warn' | 'hold';

export interface MetricCellProps {
  no?: string;
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  sub?: ReactNode;
  delta?: ReactNode;
  tone?: MetricTone;
  /** small bar visual under the value (.mi-bar) */
  viz?: ReactNode;
  icon?: IconName;
  /** drill-down target */
  to?: string;
  onClick?: () => void;
  info?: ReactNode;
  ariaLabel?: string;
}

/** KPI index cell (.mi). With `to`, the whole cell drills down to the pre-filtered records (blueprint §6.1). */
export function MetricCell({ no, label, value, unit, sub, delta, tone = 'neutral', viz, icon, to, onClick, info, ariaLabel }: MetricCellProps) {
  const cls = cx('mi', tone === 'hold' || tone === 'bad' ? 'alert' : tone === 'warn' ? 'warnc' : undefined);
  const valueColor = tone === 'bad' || tone === 'hold' ? 'var(--bad)' : tone === 'ok' ? 'var(--ok)' : undefined;
  const body = (
    <>
      <div className="mi-h" style={info ? { paddingInlineEnd: 26 } : undefined}>
        {icon && <Icon name={icon} size={15} />}
        {no && <span className="mi-n">{no}</span>}
        <span className="lbl">{label}</span>
      </div>
      <div className="mi-v" style={valueColor ? { color: valueColor } : undefined}>
        {value}
        {unit && <small>{unit}</small>}
      </div>
      {viz ?? <span />}
      <div className="mi-s">
        {delta && <span>{delta}</span>}
        {sub && <span>{sub}</span>}
      </div>
    </>
  );
  return (
    <div style={{ position: 'relative', display: 'grid' }} role="listitem">
      {to ? (
        <Link to={to} className={cls} aria-label={ariaLabel} style={{ textDecoration: 'none', color: 'inherit' }}>
          {body}
        </Link>
      ) : onClick ? (
        <button type="button" className={cls} onClick={onClick} aria-label={ariaLabel} style={{ textAlign: 'start', font: 'inherit', color: 'inherit', border: 0 }}>
          {body}
        </button>
      ) : (
        <div className={cls} style={{ cursor: 'default' }}>
          {body}
        </div>
      )}
      {info && <span style={{ position: 'absolute', insetBlockStart: 12, insetInlineEnd: 12 }}>{info}</span>}
    </div>
  );
}

/** KPI index row (.mindex). */
export function MetricRow({ children, label, columns }: { children: ReactNode; label: string; columns?: number }) {
  return (
    <div className="mindex" role="list" aria-label={label} style={columns ? { gridTemplateColumns: `repeat(${columns},minmax(0,1fr))` } : undefined}>
      {children}
    </div>
  );
}

/** Delta vs previous period. `goodWhen` says which direction is an improvement; values come from the backend. */
export function Delta({ value, text, goodWhen }: { value: number; text: ReactNode; goodWhen: 'down' | 'up' }) {
  const dir = value === 0 ? 'flat' : value < 0 ? 'down' : 'up';
  const good = dir === 'flat' ? 'flat' : dir === goodWhen ? 'good' : 'badd';
  return (
    <span className={cx('delta', good)}>
      <Icon name={dir === 'flat' ? 'flat' : dir === 'down' ? 'down' : 'up'} />
      {text}
    </span>
  );
}

export function BigNumber({ value, unit, label }: { value: ReactNode; unit?: ReactNode; label?: string }) {
  return (
    <span className="kv1" aria-label={label}>
      {value}
      {unit && <small>{unit}</small>}
    </span>
  );
}

export interface TimelineEvent {
  id: string;
  icon: ReactNode;
  tone?: 'neutral' | 'ok' | 'bad' | 'warn' | 'info';
  title: ReactNode;
  meta?: ReactNode;
  time: ReactNode;
  before?: ReactNode;
  after?: ReactNode;
  /** extra lines under the entry, such as a list of field changes */
  details?: ReactNode;
  reason?: ReactNode;
}

/** Append-only audit timeline (.feed.tl): no edit or delete controls, ever (blueprint §10). */
export function Timeline({ events, label }: { events: TimelineEvent[]; label: string }) {
  return (
    <ul className="feed tl" aria-label={label} style={{ marginTop: 6 }}>
      {events.map((e) => (
        <li key={e.id}>
          <span className={cx('fi', e.tone && e.tone !== 'neutral' && e.tone)}>{e.icon}</span>
          <div>
            <b>{e.title}</b>
            {e.meta && <small style={{ display: 'block', color: 'var(--muted)', fontSize: 12 }}>{e.meta}</small>}
            {(e.before != null || e.after != null) && (
              <small className="mono" style={{ display: 'block', fontSize: 12 }}>
                {e.before != null && <del style={{ color: 'var(--muted)' }}>{e.before}</del>} → {e.after != null && <ins style={{ textDecoration: 'none', fontWeight: 600 }}>{e.after}</ins>}
              </small>
            )}
            {e.details}
            {e.reason && <small style={{ display: 'block', fontSize: 12, color: 'var(--ink2)' }}>{e.reason}</small>}
          </div>
          <time>{e.time}</time>
        </li>
      ))}
    </ul>
  );
}

export type AttachmentStatus = 'uploading' | 'uploaded' | 'local' | 'failed';

export interface AttachmentTileProps {
  src: string;
  name: string;
  sizeLabel?: string;
  status: AttachmentStatus;
  progress?: number;
  statusTag?: ReactNode;
  onOpen?: () => void;
  onRemove?: () => void;
  onRetry?: () => void;
  removeLabel?: string;
  retryLabel?: string;
  openLabel?: string;
}

/** Photo slot (.ph-slot). */
export function AttachmentTile({
  src, name, sizeLabel, status, progress, statusTag, onOpen, onRemove, onRetry, removeLabel, retryLabel, openLabel,
}: AttachmentTileProps) {
  return (
    <div className={cx('ph-slot', 'has', status === 'failed' && 'errp')} title={sizeLabel ? `${name} · ${sizeLabel}` : name}>
      <img src={src} alt={name} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      {onOpen && <button type="button" className="ov" onClick={onOpen} aria-label={`${openLabel ?? ''} ${name}`} style={{ position: 'absolute', inset: 0, background: 'none', border: 0 }} />}
      {statusTag && <span style={{ position: 'absolute', insetBlockStart: 4, insetInlineStart: 4 }}>{statusTag}</span>}
      {status === 'uploading' && (
        <span className="up" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((progress ?? 0) * 100)} aria-label={name}>
          <i style={{ width: `${Math.round((progress ?? 0) * 100)}%` }} />
        </span>
      )}
      {onRetry && status === 'failed' && (
        <button type="button" className="rm" style={{ insetInlineEnd: 30, opacity: 1 }} onClick={onRetry} aria-label={retryLabel}>
          <Icon name="refresh" />
        </button>
      )}
      {onRemove && (
        <button type="button" className="rm" style={{ opacity: 1 }} onClick={onRemove} aria-label={`${removeLabel ?? ''} ${name}`}>
          <Icon name="x" />
        </button>
      )}
    </div>
  );
}

export function EmptyTile({ children }: { children: ReactNode }) {
  return <div className="ph-slot">{children}</div>;
}

export function TileGrid({ children }: { children: ReactNode }) {
  return <div className="gal">{children}</div>;
}
