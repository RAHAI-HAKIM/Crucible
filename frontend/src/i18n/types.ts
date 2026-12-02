export type Locale = 'fr' | 'ar' | 'en';
export const LOCALES: Locale[] = ['fr', 'ar', 'en'];
export const DEFAULT_LOCALE: Locale = 'fr';
export const isRtl = (l: Locale) => l === 'ar';

/** Deep dictionary whose leaves are strings. */
export interface Dictionary {
  [key: string]: string | Dictionary;
}

/** Dot-path union of every leaf key in a dictionary. */
export type LeafPaths<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : LeafPaths<T[K], `${P}${K}.`>;
}[keyof T & string];

/** Same shape as T but every leaf is a plain string (translations must mirror the source locale). */
export type Shape<T> = { [K in keyof T]: T[K] extends string ? string : Shape<T[K]> };

export type TranslationVars = Record<string, string | number>;
