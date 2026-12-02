import { useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { Icon, Button, Modal } from '@/design-system';
import { useI18n } from '@/i18n';
import { IS_MOCK } from '@/lib/api';
import { sessionStore } from '@/lib/api/sessionStore';

/** 401 anywhere → recoverable dialog. Unsaved form input stays in place underneath. */
export function SessionExpiredDialog() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const expired = useSyncExternalStore(sessionStore.subscribe, sessionStore.get);
  const restore = () => {
    sessionStore.set(false);
    void qc.invalidateQueries();
  };
  return (
    <Modal
      open={expired}
      onClose={restore}
      title={t('shell.session.title')}
      description={t('shell.session.body')}
      icon={<Icon name="key" size={20} />}
      tone="warn"
      closeLabel={t('common.actions.close')}
      footer={
        IS_MOCK ? (
          <Button variant="primary" onClick={restore}>
            {t('shell.session.restoreMock')}
          </Button>
        ) : (
          // INTEGRATION: confirm the Django login URL and "next" parameter.
          <Button variant="primary" onClick={() => (window.location.href = `/accounts/login/?next=${encodeURIComponent(window.location.pathname)}`)}>
            {t('shell.session.signIn')}
          </Button>
        )
      }
    />
  );
}
