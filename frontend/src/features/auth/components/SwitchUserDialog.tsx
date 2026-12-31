import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, Callout, Field, Icon, Input, Modal } from '@/design-system';
import { useI18n } from '@/i18n';
import { isApiError } from '@/lib/api';
import { switchUser } from '../services/switchUser';

/** F1: badge number and PIN of the next user of a shared tablet. Waits for the server: lib/readiness.ts. */
export function SwitchUserDialog({ onClose, onSwitched = () => window.location.reload() }: { onClose: () => void; onSwitched?: () => void }) {
  const { t } = useI18n();
  const [badge, setBadge] = useState('');
  const [pin, setPin] = useState('');
  const [missing, setMissing] = useState(false);
  const change = useMutation({
    networkMode: 'always',
    gcTime: 0, // the PIN does not stay in memory after the dialog
    mutationFn: () => switchUser(badge.trim(), pin),
    onSuccess: onSwitched,
    onError: () => setPin(''),
  });
  const required = (v: string) => (missing && !v.trim() ? t('common.validation.required') : undefined);
  const status = isApiError(change.error) ? change.error.status : 0;
  return (
    <Modal
      open
      onClose={onClose}
      busy={change.isPending}
      icon={<Icon name="user" size={20} />}
      title={t('shell.switchUser')}
      description={t('shell.switchBody')}
      closeLabel={t('common.actions.close')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={change.isPending}>{t('common.actions.cancel')}</Button>
          <Button variant="primary" type="submit" form="switch-user" loading={change.isPending}>{t('shell.switchUser')}</Button>
        </>
      }
    >
      <form
        id="switch-user"
        noValidate
        autoComplete="off"
        className="grid"
        style={{ gap: 14 }}
        onSubmit={(e) => {
          e.preventDefault();
          setMissing(true);
          if (badge.trim() && pin) change.mutate();
        }}
      >
        <Field label={t('shell.badgeNumber')} required requiredLabel={t('common.validation.required')} error={required(badge)}>
          {({ id, describedBy, invalid }) => <Input id={id} mono dir="ltr" autoComplete="off" autoFocus value={badge} onChange={(e) => setBadge(e.target.value)} aria-describedby={describedBy} aria-invalid={invalid || undefined} />}
        </Field>
        <Field label={t('shell.pin')} required requiredLabel={t('common.validation.required')} error={required(pin)}>
          {({ id, describedBy, invalid }) => <Input id={id} mono dir="ltr" type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} aria-describedby={describedBy} aria-invalid={invalid || undefined} />}
        </Field>
        {change.isError && <Callout tone="bad" role="alert">{t(status === 423 ? 'inspections.pin.lockedBody' : status === 422 ? 'shell.switchRefused' : 'shell.switchFailed')}</Callout>}
      </form>
    </Modal>
  );
}
