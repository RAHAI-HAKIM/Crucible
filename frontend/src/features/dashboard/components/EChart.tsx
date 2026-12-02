import { BarChart, LineChart } from 'echarts/charts';
import { GridComponent, MarkLineComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';
import { useEffect, useRef } from 'react';
import { useI18n } from '@/i18n';
import { readCssVar, useTheme } from '@/lib/theme/ThemeProvider';

echarts.use([BarChart, LineChart, GridComponent, TooltipComponent, MarkLineComponent, SVGRenderer]);

/** Chart palette resolved from design tokens, so light/dark come from the same CSS variables as the UI. */
export interface ChartColors {
  ink: string;
  muted: string;
  grid: string;
  surface: string;
  series: string;
  previous: string;
  accent: string;
  font: string;
  mono: string;
}

const readColors = (): ChartColors => ({
  ink: readCssVar('--c-ink'),
  muted: readCssVar('--c-muted'),
  grid: readCssVar('--c-chart-grid'),
  surface: readCssVar('--c-surface'),
  series: readCssVar('--c-chart-1'),
  previous: readCssVar('--c-chart-2'),
  accent: readCssVar('--c-chart-accent'),
  font: readCssVar('--font-sans'),
  mono: readCssVar('--font-mono'),
});

export interface EChartProps {
  /** Builds the option from resolved colours and direction; re-run on theme/locale change. */
  build: (c: ChartColors, rtl: boolean) => echarts.EChartsCoreOption;
  height?: number;
  /** Short text summary for screen readers; the full data is in the companion table. */
  label: string;
  /** Changing this re-renders with a new option. */
  deps: unknown[];
}

/**
 * Thin ECharts wrapper: tree-shaken SVG renderer, resize-aware, token-themed, RTL-aware.
 * The canvas is decorative for assistive tech (role="img" + label); each chart ships a data table.
 */
export function EChart({ build, height = 280, label, deps }: EChartProps) {
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);
  const { theme } = useTheme();
  const { dir } = useI18n();

  useEffect(() => {
    if (!el.current) return;
    const c = echarts.init(el.current, null, { renderer: 'svg' });
    chart.current = c;
    const ro = new ResizeObserver(() => c.resize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      c.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    // The theme attribute is applied by the provider's effect, which runs after this one: wait a frame.
    const id = requestAnimationFrame(() => chart.current?.setOption(build(readColors(), dir === 'rtl'), true));
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, dir, ...deps]);

  return <div ref={el} role="img" aria-label={label} style={{ inlineSize: '100%', blockSize: height, direction: 'ltr' }} />;
}

/** Shared axis/tooltip styling: recessive grid, text in text inks, never series colour. */
export function baseOption(c: ChartColors, rtl: boolean) {
  return {
    animationDuration: 300,
    textStyle: { fontFamily: c.font, color: c.ink },
    grid: { left: rtl ? 16 : 44, right: rtl ? 44 : 16, top: 24, bottom: 36, containLabel: false },
    tooltip: {
      trigger: 'axis' as const,
      backgroundColor: c.surface,
      borderColor: c.ink,
      borderWidth: 2,
      borderRadius: 0,
      padding: [8, 10],
      textStyle: { color: c.ink, fontFamily: c.font, fontSize: 12 },
      axisPointer: { type: 'line' as const, lineStyle: { color: c.muted, width: 1, type: 'dashed' as const } },
    },
    axisCommon: {
      axisLine: { lineStyle: { color: c.ink, width: 2 } },
      axisTick: { show: false },
      axisLabel: { color: c.muted, fontFamily: c.mono, fontSize: 11 },
      splitLine: { lineStyle: { color: c.grid, width: 1 } },
    },
  };
}
