import { useId, useRef, useState, type FormEvent } from 'react';
import { Button, Callout, Checkbox, Field, Icon, Input, Modal } from '@/design-system';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { newIdempotencyKey } from '@/lib/utils/id';
import type { RestorePoint } from '../types';
import { RestoreTestText, WithRef } from './BackupParts';

interface RestoreDialogProps {
  point: RestorePoint;
  busy: boolean;
  onClose: () => void;
  onConfirm: (confirmation: string, idempotencyKey: string) => void;
}

/** Two explicit steps before a restore: tick the box and type the reference. Mount it only while open. */
export function RestoreDialog({ point, busy, onClose, onConfirm }: RestoreDialogProps) {
  const { t } = useI18n();
  const f = useFormat();
  const formId = useId();
  const [key] = useState(newIdempotencyKey);
  const [ack, setAck] = useState(false);
  const [typed, setTyped] = useState('');
  const [tried, setTried] = useState(false);
  /** one dialog sends one request, even on a double click before `busy` arrives */
  const sent = useRef(false);
  const { ref } = point;
  const matches = typed.trim() === ref;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!ack || !matches || sent.current) return;
    sent.current = true;
    onConfirm(typed.trim(), key);
  };
  return (
    <Modal
      open
      onClose={onClose}
      busy={busy}
      tone="bad"
      icon={<Icon name="octa" />}
      title={<WithRef text={(m) => t('backup.restore.title', { ref: m })} value={ref} />}
      description={t('backup.restore.date', { at: f.dateTimeFull(point.dataAt) })}
      closeLabel={t('common.actions.close')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>{t('common.actions.cancel')}</Button>
          <Button variant="danger" type="submit" form={formId} loading={busy}>{t('backup.restore.confirm')}</Button>
        </>
      }
    >
      <form id={formId} className="grid" style={{ gap: 14 }} onSubmit={submit} noValidate>
        <Callout tone="bad">{t('backup.restore.warning')}</Callout>
        <p style={{ margin: 0 }}><RestoreTestText test={point.restoreTest} /></p>
        <div>
          <Checkbox label={t('backup.restore.ack')} checked={ack} disabled={busy} aria-invalid={(tried && !ack) || undefined} aria-describedby={tried && !ack ? `${formId}-ack` : undefined} onChange={(e) => setAck(e.target.checked)} />
          {tried && !ack && <span id={`${formId}-ack`} role="alert" style={{ display: 'block', color: 'var(--bad)', fontSize: 13 }}>{t('backup.restore.ackError')}</span>}
        </div>
        <Field label={<WithRef text={(m) => t('backup.restore.type', { ref: m })} value={ref} />} required requiredLabel={t('common.validation.requiredMark')} error={tried && !matches ? t('backup.restore.typeError', { ref: `\u2068${ref}\u2069` }) : undefined}>
          {(ids) => (
            <Input mono dir="ltr" autoComplete="off" spellCheck={false} id={ids.id} aria-describedby={ids.describedBy} aria-invalid={ids.invalid || undefined} aria-required disabled={busy} value={typed} onChange={(e) => setTyped(e.target.value)} />
          )}
        </Field>
      </form>
    </Modal>
  );
}
