import type { Locale } from '@/i18n';
import type { Formatters } from '@/lib/format';
import type { Characteristic } from './types';

type Names = Record<'nameFr' | 'nameAr' | 'nameEn', string>;
/** The name in the user's language, or in French, the only required one. */
export const nameOf = (r: Names, locale: Locale) => (locale === 'ar' ? r.nameAr : locale === 'en' ? r.nameEn : r.nameFr) || r.nameFr;

/** `19.800000` (the database's six decimals) as `19.8`. Works on the text, so the value itself never changes. */
export const trimDecimal = (v: string | null) => (v?.includes('.') ? v.replace(/\.?0+$/, '') : v ?? '');

/** A limit with the characteristic's decimals, or more when it was entered with more: a limit is never shown rounded. */
export function showDecimal(f: Formatters, v: string, decimals: number): string {
  const own = trimDecimal(v).split('.')[1]?.length ?? 0;
  return f.measure(Number(v), Math.max(decimals, own));
}

/** `19.80 – 20.20 mm`, `≥ 5.0 N` or `≤ 0.100 mm`. Empty for an attribute. */
export function limitsText(f: Formatters, { lsl, usl, decimals, unit }: Pick<Characteristic, 'lsl' | 'usl' | 'decimals' | 'unit'>): string {
  const symbol = unit ? ` ${unit.symbol}` : '';
  if (lsl != null && usl != null) return `${showDecimal(f, lsl, decimals)} – ${showDecimal(f, usl, decimals)}${symbol}`;
  if (lsl != null) return `≥ ${showDecimal(f, lsl, decimals)}${symbol}`;
  if (usl != null) return `≤ ${showDecimal(f, usl, decimals)}${symbol}`;
  return '';
}
