import { cx } from '@/lib/utils/cx';

/**
 * Technical line drawings (engineering-drawing style) used as Crucible's imagery: thin strokes on a
 * light tile, drawn in on reveal. Decorative only (aria-hidden), theme-aware via currentColor.
 */
export type IllustrationKind = 'shaft' | 'caliper' | 'mill' | 'assembly' | 'furnace' | 'coating' | 'gauge';

const P: Record<IllustrationKind, { vb: string; d: string[]; thin?: string[]; dash?: string[]; text?: Array<[number, number, string]> }> = {
  shaft: {
    vb: '0 0 320 150',
    d: [
      'M30 60h40v30H30z', 'M70 50h90v50H70z', 'M160 56h70v38h-70z', 'M230 64h55v22h-55z',
      'M70 50l6-6h78l6 6', 'M70 100l6 6h78l6-6', 'M285 64l6 4v14l-6 4',
    ],
    dash: ['M18 75h286'],
    thin: ['M70 122v12M160 122v12M70 128h90', 'M175 40V18M175 112V128', 'M30 30h255', 'M30 26v8M285 26v8'],
    text: [[104, 144, 'Ø20 ±0,20'], [140, 24, '255']],
  },
  caliper: {
    vb: '0 0 320 150',
    d: [
      'M24 46h272v20H24z', 'M40 66v58l16 10V66', 'M150 40h44v34h-44z', 'M156 74v50l16 10V74',
      'M150 46h44', 'M162 52h20v14h-20z',
    ],
    thin: ['M60 46v8M80 46v6M100 46v8M120 46v6M140 46v8M200 46v8M220 46v6M240 46v8M260 46v6M280 46v8'],
    text: [[160, 62, '20,04']],
  },
  gauge: {
    vb: '0 0 320 150',
    d: ['M160 75m-56 0a56 56 0 1 0 112 0a56 56 0 1 0-112 0', 'M160 75m-44 0a44 44 0 1 0 88 0a44 44 0 1 0-88 0', 'M160 75l30-22', 'M152 131h16v12h-16z'],
    thin: ['M116 75h8M196 75h8M160 31v8M129 44l6 6M191 44l-6 6M129 106l6-6M191 106l-6-6'],
  },
  mill: {
    vb: '0 0 320 150',
    d: ['M40 128h240', 'M60 128V96h200v32', 'M120 96V20h80v76', 'M140 20v-8h40v8', 'M152 96v10h16V96', 'M157 106l3 10 3-10', 'M80 84h160v12H80z'],
    thin: ['M120 40h80M120 60h80', 'M100 112h20M200 112h20'],
    dash: ['M160 4v124'],
  },
  assembly: {
    vb: '0 0 320 150',
    d: ['M20 116h280', 'M20 128h280', 'M40 116l8-8h40l8 8', 'M130 116l8-8h40l8 8', 'M220 116l8-8h40l8 8', 'M150 20h20v50h-20z', 'M146 70h28l-6 14h-16z', 'M160 84v14'],
    thin: ['M60 108V96h20v12', 'M240 108V92h20v16', 'M30 122h0M70 122h0'],
    dash: ['M160 98v10'],
  },
  furnace: {
    vb: '0 0 320 150',
    d: ['M70 24h180v104H70z', 'M88 40h144v70H88z', 'M108 110v18M212 110v18', 'M130 100c0-14 12-14 12-28 6 8 10 14 10 28', 'M162 100c0-12 10-12 10-24 6 8 8 12 8 24'],
    thin: ['M70 36h180', 'M264 40v60M264 40h10M264 100h10'],
    text: [[248, 120, '860 °C']],
  },
  coating: {
    vb: '0 0 320 150',
    d: ['M40 70h60v16H40z', 'M100 74h24v8h-24z', 'M60 86v34h20V86', 'M190 30h80v90h-80z'],
    thin: ['M128 78l52-30M128 78l52-14M128 78l52 2M128 78l52 18M128 78l52 34'],
    dash: ['M190 50h80M190 70h80M190 90h80M190 110h80'],
  },
};

export function Illustration({ kind, className, title }: { kind: IllustrationKind; className?: string; title?: string }) {
  const p = P[kind];
  return (
    <svg className={cx('ill', className)} viewBox={p.vb} fill="none" stroke="currentColor" aria-hidden={title ? undefined : true} role={title ? 'img' : undefined}>
      {title && <title>{title}</title>}
      <g className="ill-m">{p.d.map((d, i) => <path key={i} d={d} pathLength={1} />)}</g>
      {p.thin && <g className="ill-t">{p.thin.map((d, i) => <path key={i} d={d} />)}</g>}
      {p.dash && <g className="ill-c">{p.dash.map((d, i) => <path key={i} d={d} />)}</g>}
      {p.text?.map(([x, y, s], i) => <text key={i} x={x} y={y} className="ill-x" textAnchor="middle">{s}</text>)}
    </svg>
  );
}
