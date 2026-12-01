import { Link } from 'react-router';

/** Identifiers (LOT-24-1187, DEF-2026-0891 …) stay LTR and monospaced inside Arabic text (.id). */
export function RecordId({ children, to, strong }: { children: string; to?: string; strong?: boolean }) {
  const inner = strong ? <b className="id">{children}</b> : children;
  return to ? (
    <Link to={to} className={strong ? undefined : 'id'} dir="ltr" style={{ color: 'inherit', textDecoration: 'none' }}>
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
