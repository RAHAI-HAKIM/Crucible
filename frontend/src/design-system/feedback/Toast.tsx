import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { cx } from '@/lib/utils/cx';
import { Icon, type IconName } from '../icons/Icon';

export type ToastTone = 'ok' | 'bad' | 'warn' | 'info';
interface ToastItem {
  id: number;
  tone: ToastTone;
  title: string;
  body?: string;
}
interface ToastApi {
  show: (tone: ToastTone, title: string, body?: string) => void;
}
const ToastContext = createContext<ToastApi | null>(null);
const ICON: Record<ToastTone, IconName> = { ok: 'checkc', bad: 'octa', warn: 'tri', info: 'info' };

export function ToastProvider({ children, closeLabel }: { children: ReactNode; closeLabel: string }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const dismiss = useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), []);
  const show = useCallback(
    (tone: ToastTone, title: string, body?: string) => {
      const id = Date.now() + Math.random();
      setItems((xs) => [...xs.slice(-3), { id, tone, title, body }]);
      window.setTimeout(() => dismiss(id), tone === 'bad' ? 8000 : 4500);
    },
    [dismiss],
  );
  const api = useMemo(() => ({ show }), [show]);
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div id="toasts" aria-live="polite" aria-atomic="false">
        {items.map((t) => {
          return (
            <div key={t.id} className={cx('toast glass', t.tone)} role={t.tone === 'bad' ? 'alert' : 'status'}>
              <Icon name={ICON[t.tone]} />
              <div>
                <b>{t.title}</b>
                {t.body && <p>{t.body}</p>}
              </div>
              <button type="button" className="x" aria-label={closeLabel} onClick={() => dismiss(t.id)}>
                <Icon name="x" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
