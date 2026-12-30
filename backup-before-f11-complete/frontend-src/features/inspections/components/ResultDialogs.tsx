import { useEffect, useState } from 'react';
import { Button, Field, Icon, Input, Modal, SegmentedControl, Select, Textarea } from '@/design-system';
import { useI18n } from '@/i18n';
import type { Characteristic, ResultEntry } from '../types';

const REASONS = ['GAUGE_UNAVAILABLE', 'PART_DAMAGED', 'NOT_ACCESSIBLE', 'OTHER'] as const;

export function NotMeasuredDialog({ open, onClose, onConfirm, pending }: { open: boolean; onClose: () => void; onConfirm: (reason: string) => void; pending: boolean }) {
  const { t } = useI18n();
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (open) { setReason(''); setNote(''); setTried(false); }
  }, [open]);
  const invalid = !reason || (reason === 'OTHER' && !note.trim());
  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={pending}
      tone="warn"
      icon={<Icon name="help" size={20} />}
      title={t('inspections.exec.notMeasured.title')}
      description={t('inspections.exec.notMeasured.body')}
      closeLabel={t('common.actions.close')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t('common.actions.cancel')}</Button>
          <Button variant="primary" loading={pending} onClick={() => { setTried(true); if (!invalid) onConfirm(reason === 'OTHER' ? note.trim() : t(`inspections.exec.notMeasured.reasons.${reason as (typeof REASONS)[number]}`)); }}>
            {t('inspections.exec.notMeasured.confirm')}
          </Button>
        </>
      }
    >
      <Field label={t('inspections.exec.notMeasured.reason')} required error={tried && !reason ? t('common.validation.required') : undefined}>
        {({ id, describedBy, invalid: inv }) => (
          <Select id={id} aria-describedby={describedBy} aria-invalid={inv || undefined} value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="">{t('common.select')}</option>
            {REASONS.map((r) => <option key={r} value={r}>{t(`inspections.exec.notMeasured.reasons.${r}`)}</option>)}
          </Select>
        )}
      </Field>
      {reason === 'OTHER' && (
        <Field label={t('inspections.exec.notMeasured.note')} required error={tried && !note.trim() ? t('common.validation.required') : undefined}>
          {({ id, describedBy, invalid: inv }) => <Textarea id={id} aria-describedby={describedBy} aria-invalid={inv || undefined} value={note} onChange={(e) => setNote(e.target.value)} />}
        </Field>
      )}
    </Modal>
  );
}

export interface CorrectionValue {
  value: number | null;
  attribute: 'PASS' | 'FAIL' | null;
  reason: string;
}

/** Correcting a recorded result creates an audit event with a reason; the original is never overwritten silently. */
export function CorrectionDialog({
  open, onClose, onConfirm, pending, characteristic, entry, parse,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (v: CorrectionValue) => void;
  pending: boolean;
  characteristic: Characteristic;
  entry: ResultEntry;
  parse: (s: string) => number | null;
}) {
  const { t } = useI18n();
  const [raw, setRaw] = useState('');
  const [attr, setAttr] = useState<'PASS' | 'FAIL'>('PASS');
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const V = characteristic.type === 'VARIABLE';
  useEffect(() => {
    if (open) {
      setRaw(entry.value != null ? String(entry.value) : '');
      setAttr(entry.attribute === 'FAIL' ? 'PASS' : 'FAIL');
      setReason('');
      setTried(false);
    }
  }, [open, entry]);
  const value = V ? parse(raw) : null;
  const invalid = !reason.trim() || (V && value == null);
  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={pending}
      tone="warn"
      icon={<Icon name="pen" size={20} />}
      title={t('inspections.exec.correct.title')}
      description={t('inspections.exec.correct.body')}
      closeLabel={t('common.actions.close')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t('common.actions.cancel')}</Button>
          <Button variant="primary" loading={pending} onClick={() => { setTried(true); if (!invalid) onConfirm({ value, attribute: V ? null : attr, reason: reason.trim() }); }}>
            {t('inspections.exec.correct.confirm')}
          </Button>
        </>
      }
    >
      {V ? (
        <Field label={`${t('inspections.exec.correct.newValue')} (${characteristic.unit ?? ''})`} required error={tried && value == null ? t('inspections.exec.invalidNumber') : undefined}>
          {({ id, describedBy, invalid: inv }) => <Input id={id} mono inputMode="decimal" aria-describedby={describedBy} aria-invalid={inv || undefined} value={raw} onChange={(e) => setRaw(e.target.value)} />}
        </Field>
      ) : (
        <SegmentedControl<'PASS' | 'FAIL'> label={t('inspections.exec.correct.newValue')} value={attr} onChange={setAttr} options={[{ value: 'PASS', label: t('enums.result.PASS') }, { value: 'FAIL', label: t('enums.result.FAIL') }]} />
      )}
      <Field label={t('inspections.exec.correct.reason')} required error={tried && !reason.trim() ? t('common.validation.required') : undefined} help={t('inspections.exec.correct.reasonHelp')}>
        {({ id, describedBy, invalid: inv }) => <Textarea id={id} aria-describedby={describedBy} aria-invalid={inv || undefined} value={reason} onChange={(e) => setReason(e.target.value)} />}
      </Field>
    </Modal>
  );
}
