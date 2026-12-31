import { useEffect, useRef } from 'react';
import { useBlocker } from 'react-router';
import { ConfirmDialog } from '@/design-system';
import { useI18n } from '@/i18n';

/** Asks before leaving the page, or changing version, with unsaved text. Render `dialog`; call `allow` before a planned exit. */
export function useUnsavedGuard(dirty: boolean, text?: LeaveText) {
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
    dialog: <LeaveDialog {...text} open={blocker.state === 'blocked'} onStay={() => blocker.reset?.()} onLeave={() => blocker.proceed?.()} />,
  };
}

interface LeaveText {
  title: string;
  body: string;
}

export function LeaveDialog({ open, onStay, onLeave, title, body }: { open: boolean; onStay: () => void; onLeave: () => void } & Partial<LeaveText>) {
  const { t } = useI18n();
  return (
    <ConfirmDialog
      open={open}
      onClose={onStay}
      onConfirm={onLeave}
      tone="warn"
      title={title ?? t('plans.form.leaveTitle')}
      description={body ?? t('plans.form.leaveBody')}
      confirmLabel={t('plans.form.leave')}
      cancelLabel={t('plans.form.stay')}
      closeLabel={t('common.actions.close')}
    />
  );
}
