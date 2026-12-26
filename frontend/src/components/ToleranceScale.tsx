import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';

export interface ToleranceScaleProps {
  lsl: number;
  usl: number;
  nominal?: number;
  value: number | null;
  decimals?: number;
  unit?: string;
}

/**
 * Engineering-drawing tolerance band with the measured value marked (reference tolSVG, wrapped in .tol).
 * Limits come from the approved plan; the marker position is presentation only.
 */
export function ToleranceScale({ lsl, usl, nominal, value, decimals = 2, unit = '' }: ToleranceScaleProps) {
  const { t } = useI18n();
  const f = useFormat();
  const span = usl - lsl;
  let a = lsl - span * 0.5;
  let b = usl + span * 0.5;
  if (value != null && !Number.isNaN(value)) {
    a = Math.min(a, value - span * 0.15);
    b = Math.max(b, value + span * 0.15);
  }
  const W = 600;
  const x = (q: number) => 20 + ((q - a) / (b - a)) * (W - 40);
  const out = value != null && (value < lsl || value > usl);
  const st = span / 8;
  const ticks: number[] = [];
  if (st > 0) for (let q = Math.ceil(a / st) * st; q <= b + 1e-9; q += st) ticks.push(q);
  const label =
    value == null
      ? t('components.tolerance.summaryEmpty', { lsl: f.measure(lsl, decimals), usl: f.measure(usl, decimals), unit })
      : t(out ? 'components.tolerance.summaryOut' : 'components.tolerance.summaryIn', { value: f.measure(value, decimals), lsl: f.measure(lsl, decimals), usl: f.measure(usl, decimals), unit });
  const mk = out ? 'var(--bad)' : 'var(--ok)';
  return (
    // Scales always read low → high left-to-right, like the drawing, in both directions.
    <div className="tol" style={{ direction: 'ltr' }}>
      <svg viewBox={`0 0 ${W} 96`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={label}>
        <rect className="oos" x={20} y={28} width={Math.max(0, x(lsl) - 20)} height={18} rx={2} />
        <rect className="oos" x={x(usl)} y={28} width={Math.max(0, W - 20 - x(usl))} height={18} rx={2} />
        <rect className="zone" x={x(lsl)} y={28} width={x(usl) - x(lsl)} height={18} />
        {nominal != null && <line x1={x(nominal)} x2={x(nominal)} y1={24} y2={50} stroke="var(--ok)" strokeDasharray="2 2" />}
        {ticks.map((q, i) => (
          <line key={i} x1={x(q)} x2={x(q)} y1={46} y2={Math.abs(q / (span / 2) - Math.round(q / (span / 2))) < 1e-6 ? 56 : 51} stroke="var(--line2)" />
        ))}
        <line x1={x(lsl)} x2={x(lsl)} y1={18} y2={60} stroke="var(--ink)" strokeWidth={1.5} />
        <line x1={x(usl)} x2={x(usl)} y1={18} y2={60} stroke="var(--ink)" strokeWidth={1.5} />
        <text x={x(lsl)} y={74} textAnchor="middle" style={{ fill: 'var(--ink)', fontWeight: 600 }}>LSL {f.measure(lsl, decimals)}</text>
        <text x={x(usl)} y={74} textAnchor="middle" style={{ fill: 'var(--ink)', fontWeight: 600 }}>USL {f.measure(usl, decimals)}</text>
        {nominal != null && (
          <text x={x(nominal)} y={90} textAnchor="middle">
            {t('components.tolerance.nominal')} {f.measure(nominal, decimals)}
          </text>
        )}
        {value != null && !Number.isNaN(value) && (
          <g className="mk" style={{ transform: `translateX(${x(value)}px)` }}>
            <line x1={0} x2={0} y1={10} y2={50} stroke={mk} strokeWidth={2.5} />
            <path d="M-7 2h14L0 12z" fill={mk} />
            <text x={0} y={-2} textAnchor="middle" style={{ fill: mk, fontWeight: 700, fontSize: 13 }}>{f.measure(value, decimals)}</text>
          </g>
        )}
      </svg>
    </div>
  );
}
