import { useMemo } from 'react';
import { useI18n } from '@/i18n';

/**
 * Locale-aware display formatting only. Values stay ISO / numeric in the API.
 * No quality calculation happens here.
 */
export function createFormatters(intlLocale: string) {
  const nf = (d: number) => new Intl.NumberFormat(intlLocale, { minimumFractionDigits: d, maximumFractionDigits: d });
  // 24-hour clock in every language (en-GB and fr-FR already use it; Arabic would otherwise show 08:06 م while
  // shift names say 06–14)
  const dt = new Intl.DateTimeFormat(intlLocale, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const dtFull = new Intl.DateTimeFormat(intlLocale, {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const dOnly = new Intl.DateTimeFormat(intlLocale, { day: '2-digit', month: 'short', year: 'numeric' });
  const tOnly = new Intl.DateTimeFormat(intlLocale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const dm = new Intl.DateTimeFormat(intlLocale, { day: '2-digit', month: 'short' });
  const my = new Intl.DateTimeFormat(intlLocale, { month: 'short', year: '2-digit' });
  const hrs = new Intl.NumberFormat(intlLocale, { style: 'unit', unit: 'hour', unitDisplay: 'short', maximumFractionDigits: 0 });
  const rtf = new Intl.RelativeTimeFormat(intlLocale, { numeric: 'auto', style: 'short' });
  return {
    number: (n: number | null | undefined, decimals = 0) => (n == null || Number.isNaN(n) ? '—' : nf(decimals).format(n)),
    /** Measurement value with the characteristic's declared resolution. */
    measure: (n: number | null | undefined, decimals = 2) => (n == null || Number.isNaN(n) ? '—' : nf(decimals).format(n)),
    percent: (n: number | null | undefined, decimals = 1) =>
      n == null ? '—' : new Intl.NumberFormat(intlLocale, { style: 'percent', minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n / 100),
    dateTime: (iso: string | null | undefined) => (iso ? dt.format(new Date(iso)) : '—'),
    dateTimeFull: (iso: string | null | undefined) => (iso ? dtFull.format(new Date(iso)) : '—'),
    date: (iso: string | null | undefined) => (iso ? dOnly.format(new Date(iso)) : '—'),
    time: (iso: string | null | undefined) => (iso ? tOnly.format(new Date(iso)) : '—'),
    /** chart axis labels: whole localized day and month, or month and year (never cut from a longer string) */
    dayMonth: (iso: string | null | undefined) => (iso ? dm.format(new Date(iso)) : '—'),
    monthYear: (iso: string | null | undefined) => (iso ? my.format(new Date(iso)) : '—'),
    /** a duration in hours with the locale's own unit (« h », « س ») */
    hours: (n: number | null | undefined) => (n == null ? '—' : hrs.format(n)),
    relative: (iso: string | null | undefined) => {
      if (!iso) return '—';
      const mins = Math.round((new Date(iso).getTime() - Date.now()) / 60000);
      if (Math.abs(mins) < 60) return rtf.format(mins, 'minute');
      const h = Math.round(mins / 60);
      if (Math.abs(h) < 48) return rtf.format(h, 'hour');
      return rtf.format(Math.round(h / 24), 'day');
    },
    fileSize: (bytes: number) => `${nf(1).format(bytes / 1048576)} MB`,
  };
}

export type Formatters = ReturnType<typeof createFormatters>;

export function useFormat(): Formatters {
  const { intlLocale } = useI18n();
  return useMemo(() => createFormatters(intlLocale), [intlLocale]);
}
