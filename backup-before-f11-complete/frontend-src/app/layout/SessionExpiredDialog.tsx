import { useQueryClient } from '@tanstack/react-query';
import { useState, useSyncExternalStore } from 'react';
import { Icon, Button, Modal } from '@/design-system';
import { useI18n } from '@/i18n';
import { useAuth } from '@/features/auth';
import { authKeys, authService } from '@/features/auth/services/authService';
import type { SessionUser } from '@/features/auth/types';
import { IS_MOCK } from '@/lib/api';
import { sessionStore } from '@/lib/api/sessionStore';

/** 401 anywhere → recoverable dialog. Unsaved form input stays in place underneath. Not on a first visit: see AuthProvider. */
export function SessionExpiredDialog() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const { loading, signingIn } = useAuth();
  const expired = useSyncExternalStore(sessionStore.subscribe, sessionStore.get);
  const [checking, setChecking] = useState(false);
  const reopen = () => {
    sessionStore.set(false);
    void qc.invalidateQueries();
  };
  /**
   * Stage 6.2.3: who is signed in now? Checked while the dialog stays open, so a different user never sees the
   * previous user's page, drafts or cached data (also when a background tab missed the cross-tab signal).
   * 401 or no answer: the dialog stays. Same user: closes and refreshes, form input kept. Another user: reload.
   */
  const restore = async () => {
    if (IS_MOCK) return reopen();
    if (checking) return;
    const held = qc.getQueryData<SessionUser>(authKeys.me)?.id;
    setChecking(true);
    try {
      const me = await authService.me();
      if (held && me.id !== held) {
        window.location.reload();
        return;
      }
      qc.setQueryData(authKeys.me, me);
      reopen();
    } catch {
      /* still no session (401) or unreachable: keep the dialog open */
    } finally {
      setChecking(false);
    }
  };
  return (
    <Modal
      open={expired && !loading && !signingIn}
      onClose={() => void restore()}
      busy={checking}
      title={t('shell.session.title')}
      description={t('shell.session.body')}
      icon={<Icon name="key" size={20} />}
      tone="warn"
      closeLabel={t('common.actions.close')}
      footer={
        IS_MOCK ? (
          <Button variant="primary" onClick={() => void restore()}>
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
