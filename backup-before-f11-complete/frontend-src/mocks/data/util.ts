/* MOCK BACKEND — helpers. Nothing in /src/mocks ships in a live build. */
export interface L {
  en: string;
  fr: string;
  ar: string;
}
export type MockLocale = keyof L;
export const l = (en: string, fr: string, ar: string): L => ({ en, fr, ar });
export const loc = (x: L, locale: string): string => x[(locale as MockLocale) in x ? (locale as MockLocale) : 'en'];

/** Deterministic PRNG so mock data is stable between reloads. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
export const hash = (str: string) => [...str].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export const NOW = () => new Date();
export const hoursAgo = (h: number) => new Date(Date.now() - h * 3600e3).toISOString();
export const hoursAhead = (h: number) => new Date(Date.now() + h * 3600e3).toISOString();
/** Today at hh:mm local time. */
export const todayAt = (hh: number, mm = 0, dayOffset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hh, mm, 0, 0);
  return d.toISOString();
};
export const pad = (n: number, w = 4) => String(n).padStart(w, '0');
