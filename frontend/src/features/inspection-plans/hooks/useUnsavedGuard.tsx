import { useEffect, useRef } from 'react';
import { useBlocker } from 'react-router';
import { ConfirmDialog } from '@/design-system';
import { useI18n } from '@/i18n';

/** Asks before leaving the page, or changing version, with unsaved text. Render `dialog`; call `allow` before a planned exit. */
export function useUnsavedGuard(dirty: boolean) {
  const allowed = useRef(false);
  const blocker = useBlocker(({ currentLocation: a, nextLocation: b }) => dirty && !allowed.current && a.pathname + a.search !== b.pathname + b.search);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  return {
    allow: () => {
      allowed.current = true;
    },
    dialog: <LeaveDialog open={blocker.state === 'blocked'} onStay={() => blocker.reset?.()} onLeave={() => blocker.proceed?.()} />,
  };
}

export function LeaveDialog({ open, onStay, onLeave }: { open: boolean; onStay: () => void; onLeave: () => void }) {
  const { t } = useI18n();
  return (
    <ConfirmDialog
      open={open}
      onClose={onStay}
      onConfirm={onLeave}
      tone="warn"
      title={t('plans.form.leaveTitle')}
      description={t('plans.form.leaveBody')}
      confirmLabel={t('plans.form.leave')}
      cancelLabel={t('plans.form.stay')}
      closeLabel={t('common.actions.close')}
    />
  );
}
