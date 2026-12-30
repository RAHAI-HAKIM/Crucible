import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Button, Callout, Field, Icon, Modal, RadioCards, Textarea, useToast } from '@/design-system';
import { useI18n } from '@/i18n';
import { useNcrMutation } from '../hooks/useNcr';
import { dispositionSchema, type DispositionForm } from '../schemas/ncrSchemas';
import type { NcrFieldError } from '../services/ncrErrors';
import { ncrService } from '../services/ncrService';
import { DISPOSITIONS, type NcrDetail } from '../types';
import { NcrSaveError } from './NcrSaveError';

/** What happens to the parts. Nothing is chosen in advance, and the server does not let the decision change afterwards. */
export function DispositionDialog({ ncr, onClose }: { ncr: NcrDetail; onClose: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const formId = useId();
  const { register, control, handleSubmit, formState: { errors } } = useForm<DispositionForm>({ resolver: zodResolver(dispositionSchema), defaultValues: { justification: '' } });
  const save = useNcrMutation((v: DispositionForm) => ncrService.decide(ncr, v));
  const errorOf = (name: keyof DispositionForm) => {
    const code = errors[name]?.message as NcrFieldError | undefined;
    return code && t(`ncr.errors.${code}`);
  };
  const submit = handleSubmit((v) =>
    save.send(v, {
      onSuccess: () => {
        toast.show('ok', t('ncr.decision.saved', { ref: ncr.reference }));
        onClose();
      },
    }),
  );
  return (
    <Modal
      open
      wide
      onClose={onClose}
      busy={save.isPending}
      icon={<Icon name="file" />}
      title={t('ncr.decision.decide')}
      closeLabel={t('common.actions.close')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={save.isPending}>{t('common.actions.cancel')}</Button>
          <Button variant="primary" type="submit" form={formId} loading={save.isPending}>{t('ncr.decision.confirm')}</Button>
        </>
      }
    >
      <form id={formId} onSubmit={(e) => void submit(e)} noValidate className="grid" style={{ gap: 14 }}>
        <Field label={t('ncr.decision.choose')} required requiredLabel={t('common.validation.requiredMark')} error={errorOf('disposition')}>
          {(ids) => (
            <div id={ids.id} aria-describedby={ids.describedBy}>
              <Controller
                control={control}
                name="disposition"
                render={({ field }) => (
                  <RadioCards label={t('ncr.decision.choose')} value={field.value} onChange={field.onChange} invalid={ids.invalid} options={DISPOSITIONS.map((d) => ({ value: d, title: t(`enums.ncrDisposition.${d}`) }))} />
                )}
              />
            </div>
          )}
        </Field>
        <Field label={t('ncr.decision.justification')} required requiredLabel={t('common.validation.requiredMark')} help={t('ncr.decision.justificationHelp')} error={errorOf('justification')}>
          {(ids) => <Textarea id={ids.id} dir="auto" rows={4} aria-describedby={ids.describedBy} aria-invalid={ids.invalid || undefined} aria-required {...register('justification')} />}
        </Field>
        <Callout tone="warn">{t('ncr.decision.final')}</Callout>
        {save.isError && <NcrSaveError error={save.error} />}
      </form>
    </Modal>
  );
}
