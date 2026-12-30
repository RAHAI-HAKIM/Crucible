import type { ReactNode } from 'react';
import { Callout } from '@/design-system';
import { useI18n } from '@/i18n';

/** A limit of this release that users need to know. Open business decisions belong in the project documents, not here. */
export function IntegrationQuestion({ children, }: { children: ReactNode; kind: 'contract' }) {
  const { t } = useI18n();
  return (
    <Callout tone="question" title={t('common.integrationQuestion')} role="note">
      {children}
    </Callout>
  );
}
