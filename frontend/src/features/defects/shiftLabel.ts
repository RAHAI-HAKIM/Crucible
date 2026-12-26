import { useI18n } from '@/i18n';

/** A shift's time range in its name: "07–15", "22–06", "06:00–14:00". */
const RANGE = /\d{1,2}(?::\d{2})?\s*[–—-]\s*\d{1,2}(?::\d{2})?/g;
const LRI = '\u2066';
const PDI = '\u2069';

/**
 * Keeps the time range of a shift name left to right inside right-to-left text (NF7), so "الوردية الصباحية · 07–15"
 * and "الوردية C · 22–06" both show their hours in chronological order. Display only: the name is master data and
 * nothing is stored or sent. Unicode isolates work in plain text, including <option> labels.
 */
export const isolateTimeRanges = (name: string) => name.replace(RANGE, (m) => `${LRI}${m}${PDI}`);

/** Shift name for display: isolated in Arabic, unchanged in English and French. */
export function useShiftLabel() {
  const { locale } = useI18n();
  return (name: string | null | undefined) => (name ? (locale === 'ar' ? isolateTimeRanges(name) : name) : name ?? '');
}
