import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { ToastProvider } from '@/design-system';
import { AuthProvider } from '@/features/auth';
import { registerDefectSync } from '@/features/defects/services/offlineDefects';
import { registerInspectionSync } from '@/features/inspections/services/offlineResults';
import { I18nProvider, useI18n } from '@/i18n';
import { syncQueue } from '@/lib/offline';
import { ThemeProvider } from '@/lib/theme';
import { queryClient } from './queryClient';

registerInspectionSync();
registerDefectSync();

function LocalisedToasts({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  return <ToastProvider closeLabel={t('common.actions.close')}>{children}</ToastProvider>;
}

export function AppProviders({ children }: { children: ReactNode }) {
  useEffect(() => {
    void syncQueue.processAll();
  }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <I18nProvider>
          <LocalisedToasts>
            <AuthProvider>{children}</AuthProvider>
          </LocalisedToasts>
        </I18nProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
