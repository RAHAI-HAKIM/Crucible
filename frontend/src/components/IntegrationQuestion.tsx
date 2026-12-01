import type { ReactNode } from 'react';
import { Callout } from '@/design-system';
import { useI18n } from '@/i18n';

/** Unresolved business rule or contract: shown, never silently assumed. */
export function IntegrationQuestion({ children, kind = 'decision' }: { children: ReactNode; kind?: 'decision' | 'contract' }) {
  const { t } = useI18n();
  return (
    <Callout tone="question" title={kind === 'decision' ? t('common.openDecision') : t('common.integrationQuestion')} role="note">
      {children}
    </Callout>
  );
}
