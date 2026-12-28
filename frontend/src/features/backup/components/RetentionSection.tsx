import { useEffect, useMemo } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Button, Callout, ConfirmDialog, Field, Input, KeyValue, Section, useToast } from '@/design-system';
import { ConflictNotice, type ValueRow } from '@/features/inspection-plans/components/ConflictNotice';
import { useRecordForm } from '@/features/inspection-plans/hooks/useRecordForm';
import { useI18n } from '@/i18n';
import { useConfirmedSave } from '../hooks/useConfirmedSave';
import { retentionLimits } from '../rules';
import { retentionSchema, retentionValues, toRetentionPayload, type RetentionForm } from '../schemas/backupSchemas';
import { backupService } from '../services/backupService';
import type { BackupErrorCode } from '../services/backupErrors';
import type { DataRetention } from '../types';
import { BackupSaveError, NotProvided } from './BackupErrors';

export function RetentionSection({ retention, canEdit, onDirty }: { retention: DataRetention | null; canEdit: boolean; onDirty: (dirty: boolean) => void }) {
  const { t } = useI18n();
  const limits = retention && retentionLimits(retention);
  return (
    <Section id="retention" title={t('backup.sections.retention')}>
      {!retention ? (
        <NotProvided />
      ) : (
        <div className="grid" style={{ gap: 14 }}>
          <KeyValue items={[{ label: t('backup.dataRetention'), value: retention.years === null ? t('backup.retention.notSet') : t('backup.retention.value', { n: retention.years }) }]} />
          <p className="muted" style={{ margin: 0 }}>{t('backup.dataRetentionHelp')}</p>
          {canEdit && limits
            ? <Editor retention={retention} limits={limits} onDirty={onDirty} />
            : <NotProvided>{t(canEdit ? 'backup.retention.noLimits' : 'backup.retention.readOnly')}</NotProvided>}
        </div>
      )}
    </Section>
  );
}

function Editor({ retention, limits, onDirty }: { retention: DataRetention; limits: { min: number; max: number }; onDirty: (dirty: boolean) => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const { min, max } = limits;
  const resolver = useMemo(() => zodResolver(retentionSchema(min, max)), [min, max]);
  const form = useForm<RetentionForm>({ resolver, defaultValues: retentionValues(retention) });
  const { register, formState: { errors, isDirty } } = form;
  const { base, keepMine, loadSaved, markSaved } = useRecordForm(retention, retentionValues, form);
  const save = useConfirmedSave(form, ['years'], (v) => backupService.saveRetention(base ?? retention, toRetentionPayload(v)), () => {
    markSaved();
    toast.show('ok', t('backup.retention.saved'));
  });
  useEffect(() => {
    onDirty(isDirty);
    return () => onDirty(false);
  }, [isDirty, onDirty]);
  const rows = (v: RetentionForm): ValueRow[] => [{ id: 'years', label: t('backup.retention.years'), value: v.years }];
  const error = errors.years?.message as BackupErrorCode | undefined;
  const text = (n: number | null) => (n === null ? '—' : t('backup.retention.value', { n }));
  const asked = save.asked && Number(save.asked.years);

  return (
    <form className="grid" style={{ gap: 14 }} onSubmit={save.submit} noValidate>
      {save.conflict && (
        <ConflictNotice
          saved={rows(retentionValues(retention))}
          mine={rows(form.getValues())}
          onKeep={() => { keepMine(); save.reset(); }}
          onDiscard={() => { loadSaved(); save.reset(); }}
        />
      )}
      <Field label={t('backup.retention.years')} required requiredLabel={t('common.validation.requiredMark')} help={t('backup.retention.limits', { min, max })} error={error && t(`backup.errors.${error}`, { min, max })}>
        {(ids) => <Input inputMode="numeric" autoComplete="off" style={{ maxWidth: 180 }} id={ids.id} aria-describedby={ids.describedBy} aria-invalid={ids.invalid || undefined} aria-required {...register('years')} />}
      </Field>
      {save.failed && <BackupSaveError error={save.error} />}
      <div className="row">
        <Button type="submit" variant="primary" disabled={!isDirty || save.conflict} loading={save.pending}>{t('backup.retention.save')}</Button>
      </div>
      <ConfirmDialog
        open={asked !== null}
        onClose={save.cancel}
        onConfirm={save.confirm}
        busy={save.pending}
        title={t('backup.retention.confirmTitle')}
        description={asked === null ? undefined : t('backup.retention.confirmBody', { from: text(retention.years), to: text(asked) })}
        confirmLabel={t('backup.retention.save')}
        cancelLabel={t('common.actions.cancel')}
        closeLabel={t('common.actions.close')}
      >
        {asked !== null && (retention.years === null || asked < retention.years) && <Callout tone="warn">{t('backup.retention.shorter')}</Callout>}
      </ConfirmDialog>
    </form>
  );
}
