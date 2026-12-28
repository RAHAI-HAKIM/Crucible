import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { setApiLocale } from '@/lib/api';
import { storage } from '@/lib/utils/storage';
import { messages, type MessageKey } from './messages';
import { DEFAULT_LOCALE, isRtl, LOCALES, type Dictionary, type Locale, type TranslationVars } from './types';

export interface I18nValue {
  locale: Locale;
  dir: 'ltr' | 'rtl';
  setLocale: (l: Locale) => void;
  t: (key: MessageKey, vars?: TranslationVars) => string;
  /** Lookup for keys composed at runtime (enum values from the API). Falls back to the raw value. */
  tDynamic: (key: string, fallback?: string, vars?: TranslationVars) => string;
  /** Intl locale tag. Arabic uses Latin digits (ar-DZ convention) so measurements stay unambiguous. */
  intlLocale: string;
}

const I18nContext = createContext<I18nValue | null>(null);

function lookup(dict: Dictionary, key: string): string | undefined {
  let node: string | Dictionary | undefined = dict;
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node == null) return undefined;
    node = node[part];
  }
  return typeof node === 'string' ? node : undefined;
}

const interpolate = (s: string, vars?: TranslationVars) =>
  vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;

export const INTL_LOCALE: Record<Locale, string> = { fr: 'fr-FR', ar: 'ar-DZ-u-nu-latn', en: 'en-GB' };

const isLocale = (v: unknown): v is Locale => LOCALES.includes(v as Locale);

/** The language chosen in this browser. Not an account preference: the API has none yet (docs/design/T13). */
const savedLocale = (): Locale => {
  const saved = storage.get<unknown>('locale', DEFAULT_LOCALE);
  return isLocale(saved) ? saved : DEFAULT_LOCALE;
};

/**
 * Tells the server which language to answer in: the Accept-Language header for API calls, and Django's own language
 * cookie for the pages it renders itself (sign-in, password), which this application cannot send headers for.
 */
function applyServerLocale(l: Locale) {
  setApiLocale(l);
  document.cookie = `django_language=${l}; path=/; max-age=31536000; samesite=lax`;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    const l = savedLocale();
    // Set before any child query runs (child effects fire before this provider's effects).
    applyServerLocale(l);
    return l;
  });
  const qc = useQueryClient();
  const first = useRef(true);

  // Before paint, so the texts and the direction never change in separate frames.
  useLayoutEffect(() => {
    const html = document.documentElement;
    html.lang = locale;
    html.dir = isRtl(locale) ? 'rtl' : 'ltr';
    applyServerLocale(locale);
    // Master-data labels are localised by the server: refetch on language change.
    if (first.current) first.current = false;
    else void qc.invalidateQueries();
  }, [locale, qc]);

  // Only an explicit choice is stored. Following another tab must not write, or two tabs could answer each other.
  const setLocale = useCallback((l: Locale) => {
    storage.set('locale', l);
    setLocaleState(l);
  }, []);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'crucible.locale' && e.storageArea === localStorage) setLocaleState(savedLocale());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const t = useCallback(
    (key: MessageKey, vars?: TranslationVars) =>
      interpolate(lookup(messages[locale], key) ?? lookup(messages.en, key) ?? key, vars),
    [locale],
  );
  const tDynamic = useCallback(
    (key: string, fallback?: string, vars?: TranslationVars) =>
      interpolate(lookup(messages[locale], key) ?? fallback ?? key, vars),
    [locale],
  );

  const value = useMemo<I18nValue>(
    () => ({
      locale,
      dir: isRtl(locale) ? 'rtl' : 'ltr',
      setLocale,
      t,
      tDynamic,
      intlLocale: INTL_LOCALE[locale],
    }),
    [locale, setLocale, t, tDynamic],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>');
  return ctx;
}
