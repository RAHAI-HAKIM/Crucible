import type { ReactNode } from 'react';
import { cx } from '@/lib/utils/cx';

export type Tone = 'neutral' | 'ok' | 'warn' | 'bad' | 'info' | 'brand';

export interface TagProps {
  tone?: Tone;
  /** solid fill — reserved for decisive states. */
  solid?: boolean;
  /** HOLD: hatched critical block. */
  hold?: boolean;
  /** dashed outline — work stored on this device only. */
  queued?: boolean;
  /** Record-type prefix (DEF, LOT, NCR, TSK …) so separate lifecycles are never confused. */
  prefix?: string;
  icon?: ReactNode;
  size?: 'md' | 'lg';
  title?: string;
  children: ReactNode;
}

const T: Record<Tone, string> = { neutral: 'neu', ok: 'ok', warn: 'warn', bad: 'bad', info: 'info', brand: 'brand' };

/** Status label (.b badge, or .st prefixed status). Always text + icon: colour is never the only signal (WCAG 1.4.1). */
export function Tag({ tone = 'neutral', hold, queued, prefix, icon, size = 'md', title, children }: TagProps) {
  if (prefix) {
    return (
      <span className={cx('st', tone !== 'neutral' && T[tone])} title={title}>
        <span>{prefix}</span>
        <span>
          {icon}
          {children}
        </span>
      </span>
    );
  }
  return (
    <span
      className={cx('b', hold ? 'hold' : T[tone], size === 'lg' && 'lg')}
      title={title}
      style={queued ? { borderStyle: 'dashed' } : undefined}
    >
      {icon}
      {children}
    </span>
  );
}
