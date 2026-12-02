import type { CSSProperties, ReactNode } from 'react';
import { cx } from '@/lib/utils/cx';
import { Icon, type IconName } from '../icons/Icon';

/** Skeleton bar (.sk). */
export function Skeleton({ height = 16, width, style }: { height?: number; width?: number | string; style?: CSSProperties }) {
  return <span className="sk" style={{ display: 'block', height, width, ...style }} aria-hidden />;
}

export function Spinner({ size = 18, label }: { size?: number; label?: string }) {
  return (
    <span role={label ? 'status' : undefined} aria-label={label} style={{ display: 'inline-flex' }}>
      <Icon name="sync" size={size} className="spin" />
    </span>
  );
}

export type StateTone = 'neutral' | 'bad' | 'warn' | 'info';

export interface StateBlockProps {
  tone?: StateTone;
  icon?: ReactNode;
  /** big code, e.g. 403, 409 */
  code?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  meta?: ReactNode;
  compact?: boolean;
  role?: 'alert' | 'status';
}

const TONE_COLOR: Record<StateTone, string | undefined> = { neutral: undefined, bad: 'var(--bad)', warn: 'var(--warn)', info: 'var(--info)' };

/** Empty, error, denied and insufficient-data states (.empty, blueprint style). */
export function StateBlock({ tone = 'neutral', icon, code, title, description, actions, meta, compact, role }: StateBlockProps) {
  return (
    <div className={cx('empty', !compact && 'blueprint')} role={role} style={compact ? { padding: '28px 16px' } : undefined}>
      {code ? (
        <span className="mono" style={{ font: '600 28px/1.25 var(--f-ui)', fontStretch: '112%', color: TONE_COLOR[tone] ?? 'var(--ink)' }}>
          {code}
        </span>
      ) : (
        icon && <span style={{ color: TONE_COLOR[tone], display: 'inline-flex' }}>{icon}</span>
      )}
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {actions && <div className="row" style={{ justifyContent: 'center', marginTop: 6 }}>{actions}</div>}
      {meta && <span className="mono muted" style={{ fontSize: 11 }}>{meta}</span>}
    </div>
  );
}

export type CalloutTone = 'info' | 'warn' | 'bad' | 'ok' | 'question';
const CALLOUT_ICON: Record<CalloutTone, IconName> = { info: 'info', warn: 'tri', bad: 'octa', ok: 'checkc', question: 'help' };

/** Alert / callout (.al). `question` renders the open-decision flag (.flag). */
export function Callout({
  tone = 'info', title, children, action, role, style,
  icon,
}: { tone?: CalloutTone; title?: ReactNode; children?: ReactNode; action?: ReactNode; role?: 'alert' | 'status' | 'note'; style?: CSSProperties; icon?: IconName }) {
  if (tone === 'question') {
    return (
      <div className="flag" role={role} style={style}>
        <Icon name="help" />
        <div>
          {title && <b>{title}</b>}
          {title && children ? ' · ' : null}
          {children}
          {action && <div style={{ marginTop: 8 }}>{action}</div>}
        </div>
      </div>
    );
  }
  return (
    <div className={cx('al', tone)} role={role} style={style}>
      <Icon name={icon ?? CALLOUT_ICON[tone]} />
      <div className="t">
        {title && <b>{title}</b>}
        {children && (typeof children === 'string' ? <p>{children}</p> : <div style={{ marginTop: title ? 2 : 0 }}>{children}</div>)}
      </div>
      {action && <div style={{ marginInlineStart: 'auto', alignSelf: 'center' }}>{action}</div>}
    </div>
  );
}

export const ErrorIcon = () => <Icon name="alert" size={26} />;
