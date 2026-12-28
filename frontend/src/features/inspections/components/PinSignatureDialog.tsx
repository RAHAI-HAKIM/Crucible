import { useEffect, useState } from 'react';
import { Button, Callout, Icon, Modal } from '@/design-system';
import { useI18n } from '@/i18n';
import { isApiError } from '@/lib/api';
import type { SessionUser } from '@/features/auth';
import type { RecommendationStatus } from '../types';

const PIN_LENGTH = 4; // INTEGRATION: confirm PIN length with the authentication service.

export interface PinSignatureDialogProps {
  open: boolean;
  onClose: () => void;
  user: SessionUser;
  recommendation: RecommendationStatus;
  /** replaces the inspection's title when another record is signed (F7) */
  title?: string;
  /** what the signature will do, shown above the keypad */
  notice?: string;
  pending: boolean;
  error: unknown;
  onSign: (pin: string) => void;
}

/** Badge + PIN confirmation of the system recommendation (blueprint §5.2 step 12). */
export function PinSignatureDialog({ open, onClose, user, recommendation, title, notice, pending, error, onSign }: PinSignatureDialogProps) {
  const { t } = useI18n();
  const [pin, setPin] = useState('');
  useEffect(() => {
    if (open) setPin('');
  }, [open]);
  useEffect(() => {
    if (error) setPin('');
  }, [error]);
  const details = isApiError(error) ? error.details : {};
  const locked = isApiError(error) && (error.status === 423 || details.locked === true);
  const attemptsLeft = typeof details.attemptsRemaining === 'number' ? details.attemptsRemaining : null;
  const press = (d: string) => {
    if (locked || pending) return;
    const next = (pin + d).slice(0, PIN_LENGTH);
    setPin(next);
    if (next.length === PIN_LENGTH) onSign(next);
  };
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      if (e.key === 'Backspace') setPin((p) => p.slice(0, -1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const reject = recommendation === 'REJECT';
  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={pending}
      tone={reject ? 'bad' : 'ok'}
      icon={<Icon name="key" size={20} />}
      title={title ?? (reject ? t('inspections.pin.titleReject') : t('inspections.pin.titleAccept'))}
      description={t('inspections.pin.description', { name: user.name, id: user.workId })}
      closeLabel={t('common.actions.close')}
      footer={
        <Button variant="ghost" onClick={onClose} disabled={pending}>
          {t('common.actions.cancel')}
        </Button>
      }
    >
      {notice && <p style={{ margin: 0 }}>{notice}</p>}
      <div>
        <div className={`pinrow${error && !locked ? ' err' : ''}`} aria-label={t('inspections.pin.entered', { n: pin.length, total: PIN_LENGTH })} role="status">
          {Array.from({ length: PIN_LENGTH }, (_, i) => (
            <i key={i} className={i < pin.length ? 'f' : undefined} />
          ))}
        </div>
        <div className="pinpad" role="group" aria-label={t('inspections.pin.keypad')}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button key={d} type="button" onClick={() => press(d)} disabled={locked || pending}>
              {d}
            </button>
          ))}
          <span />
          <button type="button" onClick={() => press('0')} disabled={locked || pending}>
            0
          </button>
          <button type="button" aria-label={t('inspections.pin.delete')} onClick={() => setPin((p) => p.slice(0, -1))} disabled={locked || pending}>
            <Icon name="backspace" />
          </button>
        </div>
      </div>
      {pending && <Callout tone="info">{t('inspections.pin.signing')}</Callout>}
      {locked && (
        <Callout tone="bad" title={t('inspections.pin.lockedTitle')} role="alert">
          {t('inspections.pin.lockedBody')}
        </Callout>
      )}
      {!locked && isApiError(error) && error.status === 422 && (
        <Callout tone="bad" role="alert" title={t('inspections.pin.wrong')}>
          {attemptsLeft != null ? t('inspections.pin.attemptsLeft', { n: attemptsLeft }) : null}
        </Callout>
      )}
      {!locked && isApiError(error) && error.status !== 422 && (
        <Callout tone="bad" role="alert" title={error.kind === 'conflict' ? t('states.conflict.title') : t('states.error.title')}>
          {error.kind === 'conflict' ? t('states.conflict.body') : t('states.error.body')}
        </Callout>
      )}
    </Modal>
  );
}
