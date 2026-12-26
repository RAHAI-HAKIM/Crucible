import { Link } from 'react-router';

/**
 * Identifiers (LOT-24-1187, DEF-2026-0891 …) stay LTR and monospaced inside Arabic text (.id).
 * `touch`: a link standing alone in text (not in a table row) gets a 44 px target on touch screens and tablets
 * (.id-t, spec §7.2 Usability); its look and the layout around it do not change.
 */
export function RecordId({ children, to, strong, touch }: { children: string; to?: string; strong?: boolean; touch?: boolean }) {
  const inner = strong ? <b className="id">{children}</b> : children;
  const cls = [strong ? '' : 'id', to && touch ? 'id-t' : ''].filter(Boolean).join(' ') || undefined;
  return to ? (
    <Link to={to} className={cls} dir="ltr" style={{ color: 'inherit', textDecoration: 'none' }}>
      {inner}
    </Link>
  ) : strong ? (
    inner
  ) : (
    <bdi className="id" dir="ltr">
      {children}
    </bdi>
  );
}

/** Measurement or numeric value with unit, always LTR. */
export function Measure({ children }: { children: string }) {
  return (
    <bdi className="id" dir="ltr">
      {children}
    </bdi>
  );
}
