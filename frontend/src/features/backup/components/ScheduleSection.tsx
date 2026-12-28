import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { Button, ConfirmDialog, Field, Input, KeyValue, Section, SegmentedControl, useToast } from '@/design-system';
import { ConflictNotice, type ValueRow } from '@/features/inspection-plans/components/ConflictNotice';
import { useRecordForm } from '@/features/inspection-plans/hooks/useRecordForm';
import { useI18n } from '@/i18n';
import { useConfirmedSave } from '../hooks/useConfirmedSave';
import { scheduleSchema, scheduleValues, toSchedulePayload, type ScheduleForm } from '../schemas/backupSchemas';
import { backupService } from '../services/backupService';
import type { BackupErrorCode } from '../services/backupErrors';
import type { BackupSchedule } from '../types';
import { BackupSaveError, NotProvided } from './BackupErrors';

interface ScheduleSectionProps {
  schedule: BackupSchedule | null;
  canEdit: boolean;
  canDisable: boolean;
  onDirty: (dirty: boolean) => void;
}

export function ScheduleSection({ schedule, canEdit, canDisable, onDirty }: ScheduleSectionProps) {
  const { t } = useI18n();
  // the form only knows the nightly schedule of the specification: another one is shown, not edited
  const nightly = schedule?.frequency === 'nightly';
  return (
    <Section id="schedule" title={t('backup.sections.schedule')}>
      {!schedule ? (
        <NotProvided />
      ) : canEdit && nightly ? (
        <Editor schedule={schedule} canDisable={canDisable} onDirty={onDirty} />
      ) : (
        <>
          <KeyValue
            items={[
              { label: t('backup.scheduleForm.enabled'), value: t(schedule.enabled ? 'backup.scheduleForm.on' : 'backup.scheduleForm.off') },
              { label: t('backup.scheduleForm.frequency'), value: nightly ? t('backup.nightly') : <bdi>{schedule.frequency}</bdi> },
              { label: t('backup.scheduleForm.time'), value: <><bdi>{schedule.startTime}</bdi> · {t('backup.scheduleForm.timeHelp', { zone: schedule.timeZone })}</> },
            ]}
          />
          <p className="muted">{t('backup.scheduleForm.readOnly')}</p>
        </>
      )}
    </Section>
  );
}

function Editor({ schedule, canDisable, onDirty }: { schedule: BackupSchedule; canDisable: boolean; onDirty: (dirty: boolean) => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const form = useForm<ScheduleForm>({ resolver: zodResolver(scheduleSchema), defaultValues: scheduleValues(schedule) });
  const { register, control, formState: { errors, isDirty } } = form;
  const { base, keepMine, loadSaved, markSaved } = useRecordForm(schedule, scheduleValues, form);
  const save = useConfirmedSave(form, ['enabled', 'startTime'], (v) => backupService.saveSchedule(base ?? schedule, toSchedulePayload(v)), () => {
    markSaved();
    toast.show('ok', t('backup.scheduleForm.saved'));
  });
  useEffect(() => {
    onDirty(isDirty);
    return () => onDirty(false);
  }, [isDirty, onDirty]);
  const zone = schedule.timeZone;
  const onOff = (on: boolean) => t(on ? 'backup.scheduleForm.on' : 'backup.scheduleForm.off');
  const rows = (v: ScheduleForm): ValueRow[] => [
    { id: 'enabled', label: t('backup.scheduleForm.enabled'), value: onOff(v.enabled) },
    { id: 'startTime', label: t('backup.scheduleForm.time'), value: v.startTime },
  ];
  const timeError = errors.startTime?.message as BackupErrorCode | undefined;
  const off = save.asked !== null && !save.asked.enabled && schedule.enabled;

  return (
    <form className="grid" style={{ gap: 14 }} onSubmit={save.submit} noValidate>
      {save.conflict && (
        <ConflictNotice
          saved={rows(scheduleValues(schedule))}
          mine={rows(form.getValues())}
          onKeep={() => { keepMine(); save.reset(); }}
          onDiscard={() => { loadSaved(); save.reset(); }}
        />
      )}
      {(canDisable || !schedule.enabled) && (
        <Controller
          control={control}
          name="enabled"
          render={({ field }) => (
            <div className="grid" style={{ gap: 6, justifyItems: 'start' }}>
              <b>{t('backup.scheduleForm.enabled')}</b>
              <SegmentedControl
                label={t('backup.scheduleForm.enabled')}
                value={field.value ? 'on' : 'off'}
                onChange={(v) => field.onChange(v === 'on')}
                options={[{ value: 'on', label: onOff(true) }, { value: 'off', label: onOff(false) }]}
              />
            </div>
          )}
        />
      )}
      <KeyValue items={[{ label: t('backup.scheduleForm.frequency'), value: t('backup.nightly') }]} />
      <Field label={t('backup.scheduleForm.time')} required requiredLabel={t('common.validation.requiredMark')} help={t('backup.scheduleForm.timeHelp', { zone })} error={timeError && t(`backup.errors.${timeError}`)}>
        {(ids) => <Input type="time" style={{ maxWidth: 180 }} id={ids.id} aria-describedby={ids.describedBy} aria-invalid={ids.invalid || undefined} aria-required {...register('startTime')} />}
      </Field>
      {save.failed && <BackupSaveError error={save.error} />}
      <div className="row">
        <Button type="submit" variant="primary" disabled={!isDirty || save.conflict} loading={save.pending}>{t('backup.scheduleForm.save')}</Button>
      </div>
      <ConfirmDialog
        open={save.asked !== null}
        onClose={save.cancel}
        onConfirm={save.confirm}
        busy={save.pending}
        tone={off ? 'bad' : 'neutral'}
        title={t(off ? 'backup.scheduleForm.disableTitle' : 'backup.scheduleForm.confirmTitle')}
        description={
          !save.asked ? undefined
          : save.asked.enabled ? t('backup.scheduleForm.confirmBody', { time: save.asked.startTime, zone })
          : t('backup.scheduleForm.disableBody')
        }
        acknowledgement={off ? t('backup.scheduleForm.disableAck') : undefined}
        confirmVariant={off ? 'danger' : 'primary'}
        confirmLabel={t(off ? 'backup.scheduleForm.disable' : 'backup.scheduleForm.save')}
        cancelLabel={t('common.actions.cancel')}
        closeLabel={t('common.actions.close')}
      />
    </form>
  );
}
