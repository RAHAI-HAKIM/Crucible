import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Button, Callout, Checkbox, Field, Icon, Input, Modal, Select, useToast } from '@/design-system';
import { useI18n } from '@/i18n';
import { isApiError } from '@/lib/api';
import { SEVERITIES } from '@/types/domain';
import { useSaveMasterRecord } from '../hooks/useMasterData';
import { fieldsOf, RESOURCES } from '../resources';
import { errorCode, initialValues, makeMasterSchema, toPayload, type MasterErrorCode } from '../schemas/masterDataSchema';
import type { MasterFormValues, MasterRecord, MasterResource } from '../types';
import { ParentSelect } from './ParentSelect';

/** Create form, or edit form when `record` is given. Mount it only while open, so it always starts fresh. */
export function MasterDataFormDialog({ resource, record, onClose }: { resource: MasterResource; record?: MasterRecord; onClose: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const formId = useId();
  const fields = useMemo(() => fieldsOf(resource), [resource]);
  const { parent, addNoteKey } = RESOURCES[resource];
  const initial = useMemo(() => initialValues(resource, fields, record), [resource, fields, record]);
  const save = useSaveMasterRecord(resource, record);
  const { register, control, handleSubmit, setError, formState: { errors } } = useForm<MasterFormValues>({
    resolver: zodResolver(makeMasterSchema(fields)),
    defaultValues: initial,
  });
  const conflict = isApiError(save.error) && save.error.code === 'version_conflict';
  // Field errors are shown on their fields; anything else needs a message of its own.
  const failed = save.isError && !conflict && Object.keys(errors).length === 0;

  const submit = handleSubmit((values) => {
    if (save.isPending) return;
    save.mutate(toPayload(resource, values, record), {
      onSuccess: () => {
        toast.show('ok', t(record ? 'admin.updated' : 'admin.created', { code: String(values.code) }));
        onClose();
      },
      onError: (e) => {
        if (!isApiError(e) || e.kind !== 'validation') return;
        for (const [name, codes] of Object.entries(e.fieldErrors)) {
          const code = errorCode(codes[0]);
          // A code repeated within its parent (for example a line's site) is reported without a field name.
          const key = name === parent?.field ? parent.key : name;
          const field = fields.some((f) => f.key === key) ? key : code === 'duplicate' ? 'code' : undefined;
          if (field) setError(field, { message: code });
        }
      },
    });
  });

  return (
    <Modal
      open
      onClose={onClose}
      busy={save.isPending}
      icon={<Icon name={record ? 'pen' : 'plus'} />}
      title={record ? t('admin.editTitle', { code: record.code }) : t('admin.addTitle', { list: t(RESOURCES[resource].labelKey) })}
      closeLabel={t('common.actions.close')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={save.isPending}>{t('common.actions.cancel')}</Button>
          <Button variant="primary" type="submit" form={formId} loading={save.isPending} disabled={conflict}>{t(record ? 'admin.save' : 'admin.add')}</Button>
        </>
      }
    >
      <form id={formId} onSubmit={(e) => void submit(e)} noValidate className="grid" style={{ gap: 14 }}>
        {fields.map((f) => {
          if (f.kind === 'checkbox')
            return (
              <div key={f.key} className="f">
                <Checkbox label={t(f.labelKey)} aria-describedby={f.helpKey && `${formId}-${f.key}`} {...register(f.key)} />
                {f.helpKey && <span id={`${formId}-${f.key}`} className="help">{t(f.helpKey)}</span>}
              </div>
            );
          const code = errors[f.key]?.message as MasterErrorCode | undefined;
          const error = code && t(`admin.errors.${code}`, { min: 0, max: f.max ?? '' });
          if (f.kind === 'parent' && parent)
            return (
              <Field key={f.key} label={t(f.labelKey)} required={f.required} requiredLabel={t('common.validation.requiredMark')} error={error}>
                {(ids) => (
                  <Controller
                    control={control}
                    name={f.key}
                    render={({ field }) => (
                      <ParentSelect {...ids} parent={parent} value={String(field.value)} onChange={field.onChange} current={String(initial[f.key])} disabled={record && !parent.changeable} />
                    )}
                  />
                )}
              </Field>
            );
          return (
            <Field
              key={f.key}
              label={t(f.labelKey)}
              required={f.required}
              requiredLabel={t('common.validation.requiredMark')}
              help={record && f.fixed ? t('admin.help.fixed') : f.helpKey && t(f.helpKey)}
              error={error}
            >
              {({ id, describedBy, invalid }) => f.kind === 'severity' ? (
                <Select id={id} aria-required={f.required} aria-describedby={describedBy} aria-invalid={invalid || undefined} {...register(f.key)}>
                  <option value="" disabled>{t('common.select')}</option>
                  {SEVERITIES.map((s) => <option key={s} value={s}>{t(`enums.severity.${s}`)}</option>)}
                </Select>
              ) : (
                <Input id={id} type={f.kind === 'time' ? 'time' : 'text'} inputMode={f.kind === 'number' ? 'numeric' : undefined} dir={f.dir} mono={f.mono} autoComplete="off" readOnly={record && f.fixed} aria-required={f.required} aria-describedby={describedBy} aria-invalid={invalid || undefined} {...register(f.key)} />
              )}
            </Field>
          );
        })}
      </form>
      {!record && addNoteKey && <Callout tone="info">{t(addNoteKey)}</Callout>}
      {conflict && (
        <Callout tone="warn" role="alert" title={t('states.conflict.title')}>
          <p>{t('states.conflict.body')}</p>
          <Button size="sm" style={{ marginTop: 8 }} onClick={onClose}>{t('common.actions.reload')}</Button>
        </Callout>
      )}
      {failed && <SaveError error={save.error} />}
    </Modal>
  );
}

/** Why a write was refused, when it is not about one field. */
export function SaveError({ error }: { error: unknown }) {
  const { t } = useI18n();
  const kind = isApiError(error) ? error.kind : undefined;
  if (kind === 'conflict')
    return <Callout tone="warn" role="alert" title={t('states.conflict.title')}>{t('states.conflict.body')}</Callout>;
  return <Callout tone="bad" role="alert">{t(kind === 'forbidden' ? 'admin.who' : kind === 'validation' ? 'admin.errors.invalid' : 'admin.errors.saveFailed')}</Callout>;
}
