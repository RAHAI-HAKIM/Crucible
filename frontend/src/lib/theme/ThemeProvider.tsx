import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { withViewTransition } from '@/lib/motion';
import { storage } from '@/lib/utils/storage';

export type Theme = 'light' | 'dark';
interface ThemeValue {
  theme: Theme;
  setTheme: (t: Theme) => void;
  toggle: () => void;
}
const ThemeContext = createContext<ThemeValue | null>(null);

const systemTheme = (): Theme =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => storage.get<Theme | null>('theme', null) ?? systemTheme());
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    // The design reference scopes its palettes on `.light` / `.dark` classes.
    document.body.classList.remove('light', 'dark');
    document.body.classList.add(theme);
    storage.set('theme', theme);
  }, [theme]);
  // Theme changes cross-fade through a View Transition where supported (instant with reduced motion).
  const setTheme = useCallback((t: Theme) => withViewTransition(() => flushSync(() => setThemeState(t))), []);
  const value = useMemo(() => ({ theme, setTheme, toggle: () => setTheme(theme === 'dark' ? 'light' : 'dark') }), [theme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}

/** Reads resolved CSS custom properties (used to theme ECharts canvases). */
export function readCssVar(name: string): string {
  return getComputedStyle(document.body).getPropertyValue(name).trim();
}
