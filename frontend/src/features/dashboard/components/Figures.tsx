import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';

/* Hand-drawn SVG figures of the design reference (Pareto, trend + rate, hero sparkline).
   Values come from the metrics service; the client only scales and draws them. */

function useSize<T extends HTMLElement>(): [RefObject<T | null>, { w: number; h: number }] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  return [ref, size];
}

export interface TipState {
  x: number;
  y: number;
  body: ReactNode;
}
function Tip({ tip }: { tip: TipState | null }) {
  return (
    <div className={`tip glass${tip ? ' on' : ''}`} style={tip ? { left: tip.x, top: tip.y } : undefined} aria-hidden>
      {tip?.body}
    </div>
  );
}
export const TipRow = ({ k, v }: { k: ReactNode; v: ReactNode }) => (
  <div className="tr">
    <span>{k}</span>
    <span>{v}</span>
  </div>
);

const GRAD = (
  <defs>
    <linearGradient id="gRust" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" style={{ stopColor: 'var(--brand)' }} />
      <stop offset="1" style={{ stopColor: 'var(--brand)', stopOpacity: 0.55 }} />
    </linearGradient>
    <linearGradient id="gSlate" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" style={{ stopColor: 'var(--steel)' }} />
      <stop offset="1" style={{ stopColor: 'var(--steel)', stopOpacity: 0.35 }} />
    </linearGradient>
  </defs>
);

export interface ParetoRow {
  id: string;
  label: string;
  count: number;
  share: number;
  cumulative: number;
}

/** Category label on at most two lines, split at spaces; a line still too long is shortened with an ellipsis. */
function wrapLabel(s: string, max: number): string[] {
  const cut = (x: string) => (x.length > max ? `${x.slice(0, max - 1)}…` : x);
  if (s.length <= max) return [s];
  const words = s.split(' ');
  let first = words[0] ?? s;
  let i = 1;
  while (i < words.length && `${first} ${words[i]}`.length <= max) first = `${first} ${words[i++]}`;
  const rest = words.slice(i).join(' ');
  return rest ? [cut(first), cut(rest)] : [cut(first)];
}

export function ParetoFigure({
  rows, reference, onPick, tipFor, label,
}: { rows: ParetoRow[]; reference: number | null; onPick: (r: ParetoRow) => void; tipFor: (r: ParetoRow, i: number) => ReactNode; label: string }) {
  const { dir, locale } = useI18n();
  const rtl = dir === 'rtl';
  const [ref, { w: W, h: H }] = useSize<HTMLDivElement>();
  const [tip, setTip] = useState<TipState | null>(null);
  const ml = rtl ? 16 : 40, mr = rtl ? 40 : 16, mt = 26, mb = W < 520 ? 44 : 56;
  const iw = Math.max(0, W - ml - mr), ih = Math.max(0, H - mt - mb);
  const bw = rows.length ? iw / rows.length : 0;
  const y = (v: number) => mt + ih - (v / 100) * ih;
  const X = (i: number) => (rtl ? ml + iw - (i + 1) * bw : ml + i * bw);
  const pts = rows.map((r, i) => [X(i) + bw / 2, y(r.cumulative)] as const);
  return (
    <div className="fig" id="pareto" ref={ref} style={{ minHeight: 340, margin: '4px 6px' }} role="img" aria-label={label}>
      {W > 0 && (
        <svg>
          {GRAD}
          <g>
            {[0, 25, 50, 75, 100].map((v) => (
              <g key={v}>
                <line className="gl" x1={ml} x2={ml + iw} y1={y(v)} y2={y(v)} />
                {/* direction ltr: in an RTL page 'start' would otherwise grow leftwards over the bars */}
                <text x={rtl ? ml + iw + 6 : ml - 6} y={y(v) + 4} textAnchor={rtl ? 'start' : 'end'} direction="ltr">{v}%</text>
              </g>
            ))}
          </g>
          {reference != null && (
            <>
              <line className="ref" x1={ml} x2={ml + iw} y1={y(reference)} y2={y(reference)} />
              <text x={rtl ? ml + 4 : ml + iw - 4} y={y(reference) - 6} textAnchor={rtl ? 'start' : 'end'} className="halo" style={{ fill: 'var(--bad)' }}>{reference}%</text>
            </>
          )}
          {rows.map((r, i) => {
            const x = X(i) + bw * 0.16, w = bw * 0.68;
            const vital = reference != null && r.cumulative - r.share < reference;
            const mxc = Math.max(3, Math.floor(bw / (locale === 'ar' ? 5.5 : 7)));
            const lab = r.label.split(' / ')[0] ?? r.label;
            const lines = wrapLabel(lab, mxc);
            return (
              <g key={r.id}>
                <rect className={`bar grow${vital ? ' top' : ''}`} x={x} y={y(r.share)} width={w} height={Math.max(0, ih - (y(r.share) - mt))} rx={2} style={{ animationDelay: `${i * 50}ms` }} />
                <text className="v" x={x + w / 2} y={y(r.share) - 6} textAnchor="middle">{r.count}</text>
                <text className="lab" x={x + w / 2} y={mt + ih + 16} textAnchor="middle">
                  {lines.map((l, k) => <tspan key={k} x={x + w / 2} dy={k ? 14 : 0}>{l}</tspan>)}
                </text>
                {W >= 520 && <text x={x + w / 2} y={mt + ih + (lines.length > 1 ? 46 : 32)} textAnchor="middle">#{i + 1}</text>}
              </g>
            );
          })}
          <path className="cum draw" d={pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(' ')} />
          {pts.map((p, i) => <circle key={i} className="cumd" cx={p[0]} cy={p[1]} r={4} />)}
          {rows.map((r, i) => (
            <rect
              key={r.id}
              className="hit"
              x={X(i)}
              y={mt}
              width={bw}
              height={ih + mb}
              onMouseMove={() => setTip({ x: X(i) + bw / 2, y: y(r.share) - 4, body: tipFor(r, i) })}
              onMouseLeave={() => setTip(null)}
              onClick={() => onPick(r)}
            />
          ))}
        </svg>
      )}
      <Tip tip={tip} />
    </div>
  );
}

export interface TrendPoint {
  label: string;
  value: number;
  previous: number | null;
  rate: number | null;
}

export function TrendFigure({
  points, tipFor, onPick, label, rateLabel,
}: { points: TrendPoint[]; tipFor: (p: TrendPoint) => ReactNode; onPick: () => void; label: string; rateLabel: string }) {
  const { dir } = useI18n();
  const fmt = useFormat(); // locale decimal separator on the rate axis, like the KPI tiles
  const rtl = dir === 'rtl';
  const [ref, { w: W, h: H }] = useSize<HTMLDivElement>();
  const [refR, { w: Wr, h: Hr }] = useSize<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const [tip, setTip] = useState<TipState | null>(null);
  const ml = rtl ? 8 : 36, mr = rtl ? 36 : 8, mt = 12, mb = 22;
  const iw = Math.max(0, W - ml - mr), ih = Math.max(0, H - mt - mb);
  const D = points;
  const mx = Math.max(10, Math.ceil(Math.max(...D.map((d) => Math.max(d.value, d.previous ?? 0))) / 10) * 10);
  const bw = D.length ? iw / D.length : 0;
  const X = (i: number) => (rtl ? ml + iw - (i + 1) * bw : ml + i * bw);
  const y = (v: number) => mt + ih - (v / mx) * ih;
  const step = W < 520 ? Math.ceil(D.length / 4) : D.length > 20 ? 5 : 2;
  const rates = D.map((d) => d.rate ?? 0);
  const rmx = Math.max(0.1, ...rates) * 1.1;
  const mtr = 8, ihr = Math.max(0, Hr - 16);
  const yr = (v: number) => mtr + ihr - (v / rmx) * ihr;
  const lp = D.map((d, i) => `${i ? 'L' : 'M'}${X(i) + bw / 2} ${yr(d.rate ?? 0)}`).join(' ');
  const hasPrev = D.some((d) => d.previous != null);
  return (
    <>
      <div className="fig" id="trend" ref={ref} style={{ minHeight: 210, margin: '4px 6px 0' }} role="img" aria-label={label}>
        {W > 0 && (
          <svg>
            {GRAD}
            {[0, 0.5, 1].map((f) => (
              <g key={f}>
                <line className="gl" x1={ml} x2={ml + iw} y1={y(mx * f)} y2={y(mx * f)} />
                <text x={rtl ? ml + iw + 4 : ml - 6} y={y(mx * f) + 4} textAnchor={rtl ? 'start' : 'end'}>{Math.round(mx * f)}</text>
              </g>
            ))}
            {D.map((d, i) => (
              <rect key={i} className="bar grow" x={X(i) + bw * 0.18} y={y(d.value)} width={bw * 0.64} height={Math.max(0, mt + ih - y(d.value))} rx={1.5} style={{ animationDelay: `${i * 14}ms` }} />
            ))}
            {hasPrev && <path className="prev" d={D.map((d, i) => `${i ? 'L' : 'M'}${X(i) + bw / 2} ${y(d.previous ?? 0)}`).join(' ')} />}
            {D.map((d, i) => (i % step === 0 ? <text key={`l${i}`} className="lab" x={X(i) + bw / 2} y={H - 6} textAnchor="middle">{d.label}</text> : null))}
            {hover != null && <line className="xh" x1={X(hover) + bw / 2} x2={X(hover) + bw / 2} y1={mt} y2={mt + ih} />}
            {D.map((d, i) => (
              <rect
                key={`h${i}`}
                className="hit"
                x={X(i)}
                y={0}
                width={bw}
                height={H}
                onMouseMove={() => {
                  setHover(i);
                  setTip({ x: X(i) + bw / 2, y: y(Math.max(d.value, d.previous ?? 0)), body: tipFor(d) });
                }}
                onMouseLeave={() => {
                  setHover(null);
                  setTip(null);
                }}
                onClick={onPick}
              />
            ))}
          </svg>
        )}
        <Tip tip={tip} />
      </div>
      <div className="fig" id="trendr" ref={refR} style={{ minHeight: 80, margin: '0 6px 10px' }} role="img" aria-label={rateLabel}>
        {Wr > 0 && D.some((d) => d.rate != null) && (
          <svg>
            <defs>
              <linearGradient id="ga" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" style={{ stopColor: 'var(--brand)', stopOpacity: 0.28 }} />
                <stop offset="1" style={{ stopColor: 'var(--brand)', stopOpacity: 0 }} />
              </linearGradient>
            </defs>
            <line className="gl" x1={ml} x2={ml + iw} y1={yr(0)} y2={yr(0)} />
            <text x={rtl ? ml + iw + 4 : ml - 6} y={yr(rmx / 1.1) + 4} textAnchor={rtl ? 'start' : 'end'}>{fmt.number(rmx / 1.1, 1)}</text>
            <path className="area" d={`${lp} L${X(D.length - 1) + bw / 2} ${yr(0)} L${X(0) + bw / 2} ${yr(0)}Z`} />
            <path className="line draw" d={lp} />
            {hover != null && <circle r={4} cx={X(hover) + bw / 2} cy={yr(D[hover]?.rate ?? 0)} style={{ fill: 'var(--brand)', stroke: 'var(--surface)' }} strokeWidth={2} />}
          </svg>
        )}
      </div>
    </>
  );
}

/** Masthead sparkline: defect rate over the period, last point pulsing. */
export function HeroSpark({ values, tipFor }: { values: Array<{ label: string; rate: number }>; tipFor: (i: number) => ReactNode }) {
  const { dir } = useI18n();
  const rtl = dir === 'rtl';
  const [ref, { w: W, h: H }] = useSize<HTMLDivElement>();
  const [hx, setHx] = useState<number | null>(null);
  const [tip, setTip] = useState<TipState | null>(null);
  const D = values;
  if (D.length < 2) return <div className="hm-chart" ref={ref} />;
  const mx = Math.max(...D.map((d) => d.rate)) * 1.08, mn = Math.min(...D.map((d) => d.rate)) * 0.85;
  const X = (i: number) => (rtl ? W - (i / (D.length - 1)) * W : (i / (D.length - 1)) * W);
  const y = (v: number) => H - 6 - ((v - mn) / (mx - mn || 1)) * (H - 14);
  const p = D.map((d, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${y(d.rate).toFixed(1)}`).join(' ');
  const last = D.length - 1;
  return (
    <div className="hm-chart" id="herochart" ref={ref}>
      {W > 0 && (
        <svg>
          <defs>
            <linearGradient id="hg" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" style={{ stopColor: 'var(--hero-line)', stopOpacity: 0.45 }} />
              <stop offset="1" style={{ stopColor: 'var(--hero-line)', stopOpacity: 0 }} />
            </linearGradient>
          </defs>
          {D.map((_, i) => <line key={i} x1={X(i)} x2={X(i)} y1={H} y2={H - 4 - (i % 7 === 0 ? 6 : 0)} style={{ stroke: 'var(--hero-tick)' }} />)}
          <path d={`${p} L${X(last)} ${H} L${X(0)} ${H}Z`} fill="url(#hg)" />
          <path d={p} fill="none" style={{ stroke: 'var(--hero-line)' }} strokeWidth={1.8} className="draw" pathLength={1} />
          <circle cx={X(last)} cy={y(D[last]!.rate)} r={4} style={{ fill: 'var(--hero-dot)' }} />
          <circle cx={X(last)} cy={y(D[last]!.rate)} r={9} fill="none" style={{ stroke: 'var(--hero-dot)' }} strokeOpacity={0.4} className="pulse" />
          {hx != null && <line x1={X(hx)} x2={X(hx)} y1={0} y2={H} style={{ stroke: 'var(--hero-tick)' }} strokeDasharray="2 3" />}
          <rect
            width={W}
            height={H}
            fill="transparent"
            onMouseMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              let f = (e.clientX - r.left) / W;
              if (rtl) f = 1 - f;
              const i = Math.max(0, Math.min(last, Math.round(f * last)));
              setHx(i);
              setTip({ x: X(i), y: y(D[i]!.rate), body: tipFor(i) });
            }}
            onMouseLeave={() => {
              setHx(null);
              setTip(null);
            }}
          />
        </svg>
      )}
      <Tip tip={tip} />
    </div>
  );
}
