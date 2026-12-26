import { SplitText } from './SplitText';
import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { cx } from '@/lib/utils/cx';
import { Icon } from '../icons/Icon';

export interface Crumb {
  label: ReactNode;
  to?: string;
}

/** Breadcrumb trail (.crumb). */
export function Breadcrumbs({ items, label }: { items: Crumb[]; label: string }) {
  return (
    <nav className="crumb" aria-label={label}>
      {items.map((c, i) => (
        <Fragment key={i}>
          {i < items.length - 1 && c.to ? <Link to={c.to}>{c.label}</Link> : <span aria-current={i === items.length - 1 ? 'page' : undefined}>{c.label}</span>}
          {i < items.length - 1 && <Icon name="chev" className="flip" />}
        </Fragment>
      ))}
    </nav>
  );
}

export interface PageHeaderProps {
  /** feature code, e.g. F4.3 */
  code?: string;
  eyebrow?: ReactNode;
  title: ReactNode;
  /** second, muted title line (editorial voice) */
  title2?: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
  meta?: ReactNode;
  crumbs?: Crumb[];
  crumbsLabel?: string;
}

/** Eyebrow: feature number + rule + label. */
export function Eyebrow({ children }: { no?: ReactNode; children: ReactNode }) {
  return (
    <div className="eyebrow">
      {children}
    </div>
  );
}

/** Page head (.ph): eyebrow, two-tone title, lede and actions. */
export function PageHeader({ code, eyebrow, title, title2, lead, actions, meta, crumbs, crumbsLabel }: PageHeaderProps) {
  return (
    <>
      {crumbs && <Breadcrumbs items={crumbs} label={crumbsLabel ?? 'Breadcrumb'} />}
      <div className="ph">
        <div>
          {(code || eyebrow) && <Eyebrow no={code}>{typeof eyebrow === 'string' && code ? eyebrow.replace(/^F\d+(\.\d+)? · /, '') : eyebrow}</Eyebrow>}
          <h1 className={typeof title === 'string' ? 't' : 't t-in'}>
            {typeof title === 'string' ? <SplitText text={title} /> : title}
            {title2 && <span className="t2">{typeof title2 === 'string' ? <SplitText text={title2} delay={260} /> : title2}</span>}
          </h1>
          {lead && <p>{lead}</p>}
          {meta && <div className="row" style={{ marginTop: 10, gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>{meta}</div>}
        </div>
        <div className="ph-a">{actions}</div>
      </div>
    </>
  );
}

export interface SectionProps {
  /** No bottom margin (inside a .grid). */
  flush?: boolean;
  /** section number, e.g. "02" */
  no?: string;
  title: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
  as?: 'section' | 'div';
  /** render as a card with a numbered header (default) or as a bare block */
  bare?: boolean;
  pad?: boolean;
}

/** Numbered card section (.card > .card-h > h2.h). */
export function Section({ title, aside, children, className, id, as: As = 'section', bare, pad = true, flush }: SectionProps) {
  const headingId = id ? `${id}-h` : undefined;
  return (
    <As className={cx(!bare && 'card', className)} id={id} aria-labelledby={headingId} style={flush ? undefined : { marginBottom: 16 }}>
      <div className="card-h">
        <h2 className="h" id={headingId}>
          {title}
        </h2>
        <span className="sp" />
        {aside}
      </div>
      <div className={pad ? 'card-b' : undefined}>{children}</div>
    </As>
  );
}

export function Panel({ children, inverse, className }: { children: ReactNode; inverse?: boolean; className?: string }) {
  return <div className={cx('card pad', inverse && 'attn', className)}>{children}</div>;
}

export interface KeyValueItem {
  label: ReactNode;
  value: ReactNode;
}
export function KeyValue({ items }: { items: KeyValueItem[]; ruled?: boolean }) {
  return (
    <dl className="kv">
      {items.map((it, i) => (
        <Fragment key={i}>
          <dt>{it.label}</dt>
          <dd>{it.value}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

export interface Fact {
  label: ReactNode;
  value: ReactNode;
  lead?: boolean;
}
/** Persistent context bar (.ctxbar): lot, product, line, plan, shift (blueprint §6.3). */
export function FactStrip({ facts, label }: { facts: Fact[]; label: string }) {
  return (
    <div className="ctxbar" role="group" aria-label={label}>
      {facts.map((f, i) => (
        <div key={i} className={cx('ci', f.lead && 'lot')}>
          <span className="lbl">{f.label}</span>
          <b>{f.value}</b>
        </div>
      ))}
    </div>
  );
}

export interface StepItem {
  label: ReactNode;
  to?: string;
  state: 'done' | 'current' | 'todo';
}
/** Inspection stepper (.stepper > .stp). */
export function Stepper({ steps, label }: { steps: StepItem[]; label: string }) {
  return (
    <nav className="stepper" aria-label={label}>
      {steps.map((st, i) => {
        const cls = cx('stp', st.state === 'done' && 'done', st.state === 'current' && 'on');
        const inner = (
          <>
            <span className="sn">{st.state === 'done' ? <Icon name="check" /> : String(i + 1)}</span>
            {st.label}
          </>
        );
        return (
          <Fragment key={i}>
            {i > 0 && <span className="stp-l" />}
            {st.to && st.state !== 'current' ? (
              <Link to={st.to} className={cls}>
                {inner}
              </Link>
            ) : (
              <span className={cls} aria-current={st.state === 'current' ? 'step' : undefined}>
                {inner}
              </span>
            )}
          </Fragment>
        );
      })}
    </nav>
  );
}

export interface TabItem<V extends string> {
  value: V;
  label: ReactNode;
  count?: number;
  countTone?: 'bad';
}
/** Tabs (.tabs). */
export function Tabs<V extends string>({ items, value, onChange, label, style }: { items: TabItem<V>[]; value: V; onChange: (v: V) => void; label: string; style?: CSSProperties }) {
  return (
    <div className="tabs" role="tablist" aria-label={label} style={{ marginBottom: 12, ...style }}>
      {items.map((t) => (
        <button
          key={t.value}
          role="tab"
          type="button"
          id={`tab-${t.value}`}
          aria-selected={t.value === value}
          aria-controls={`panel-${t.value}`}
          className={t.value === value ? 'on' : undefined}
          onClick={() => onChange(t.value)}
        >
          {t.label}
          {t.count != null && (
            <span className="c" style={t.countTone === 'bad' && t.count > 0 ? { background: 'var(--bad-fill)', color: '#fff' } : undefined}>
              {t.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

export function TabPanel({ value, children }: { value: string; children: ReactNode }) {
  return (
    <div role="tabpanel" id={`panel-${value}`} aria-labelledby={`tab-${value}`}>
      {children}
    </div>
  );
}

/** Open business decision flag (.flag): marks questions the blueprint leaves open. */
export function Flag({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="flag">
      <Icon name="help" />
      <div>
        <b>{title}</b> · {children}
      </div>
    </div>
  );
}

export const layoutStyles: Record<string, string> = {};
