import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { Button, Field, Icon, Modal, Textarea, useToast } from '@/design-system';
import { useI18n } from '@/i18n';
import { useNcrMutation } from '../hooks/useNcr';
import { containmentSchema, type ContainmentForm } from '../schemas/ncrSchemas';
import type { NcrFieldError } from '../services/ncrErrors';
import { ncrService } from '../services/ncrService';
import type { NcrDetail } from '../types';
import { NcrSaveError } from './NcrSaveError';

/** Records what was done to contain the parts. After a refusal the text stays, and the next save uses the new version. */
export function ContainmentDialog({ ncr, onClose }: { ncr: NcrDetail; onClose: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const formId = useId();
  const { register, handleSubmit, formState: { errors } } = useForm<ContainmentForm>({ resolver: zodResolver(containmentSchema), defaultValues: { description: '' } });
  const save = useNcrMutation((v: ContainmentForm) => ncrService.contain(ncr, v.description));
  const code = errors.description?.message as NcrFieldError | undefined;
  const submit = handleSubmit((v) =>
    save.send(v, {
      onSuccess: () => {
        toast.show('ok', t('ncr.containment.saved', { ref: ncr.reference }));
        onClose();
      },
    }),
  );
  return (
    <Modal
      open
      onClose={onClose}
      busy={save.isPending}
      icon={<Icon name="layers" />}
      title={t('ncr.containment.add')}
      closeLabel={t('common.actions.close')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={save.isPending}>{t('common.actions.cancel')}</Button>
          <Button variant="primary" type="submit" form={formId} loading={save.isPending}>{t('ncr.containment.add')}</Button>
        </>
      }
    >
      <form id={formId} onSubmit={(e) => void submit(e)} noValidate className="grid" style={{ gap: 14 }}>
        <Field label={t('ncr.containment.description')} required requiredLabel={t('common.validation.requiredMark')} help={t('ncr.containment.help')} error={code && t(`ncr.errors.${code}`)}>
          {(ids) => <Textarea id={ids.id} dir="auto" rows={4} aria-describedby={ids.describedBy} aria-invalid={ids.invalid || undefined} aria-required {...register('description')} />}
        </Field>
        {save.isError && <NcrSaveError error={save.error} />}
      </form>
    </Modal>
  );
}
