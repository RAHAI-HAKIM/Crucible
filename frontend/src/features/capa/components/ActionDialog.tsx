import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button, Callout, Field, Icon, Input, Modal, Select, Textarea, useToast } from '@/design-system';
import { ConflictNotice, type ValueRow } from '@/features/inspection-plans/components/ConflictNotice';
import { useRecordForm } from '@/features/inspection-plans/hooks/useRecordForm';
import { LeaveDialog } from '@/features/inspection-plans/hooks/useUnsavedGuard';
import { useI18n } from '@/i18n';
import { newIdempotencyKey } from '@/lib/utils/id';
import { useCapaPeople } from '../hooks/useCapa';
import { aria, useSaveForm } from '../hooks/useSaveForm';
import { actionSchema, actionValues, toActionPayload, type ActionForm } from '../schemas/capaSchemas';
import { capaService } from '../services/capaService';
import { ACTION_TYPES, type CapaAction } from '../types';
import { CapaSaveError } from './CapaErrors';
import { withCurrent } from './PeoplePicker';

interface ActionDialogProps {
  capaRef: string;
  siteId: string;
  /** the action to edit, as last loaded; without it, the form adds one */
  action?: CapaAction;
  onClose: () => void;
}

const today = () => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

/** Adds or edits an action. Mount it only while open, so it always starts fresh. */
export function ActionDialog({ capaRef, siteId, action, onClose }: ActionDialogProps) {
  const { t } = useI18n();
  const toast = useToast();
  const formId = useId();
  const [key] = useState(newIdempotencyKey);
  const [leaving, setLeaving] = useState(false);
  const people = useCapaPeople(siteId);
  const form = useForm<ActionForm>({ resolver: zodResolver(actionSchema), defaultValues: actionValues(action) });
  const { register, formState: { isDirty } } = form;
  const { base, keepMine, loadSaved } = useRecordForm(action, actionValues, form);
  const save = useSaveForm(
    form,
    ['type', 'description', 'ownerId', 'dueDate'],
    (v) => (base ? capaService.updateAction(base, toActionPayload(v)) : capaService.addAction(capaRef, toActionPayload(v), key)),
    () => {
      toast.show('ok', t('capa.actions.saved'));
      onClose();
    },
  );
  const owners = withCurrent(people.data?.results ?? [], action ? [action.owner] : []);
  const required = { required: true, requiredLabel: t('common.validation.requiredMark') };
  const rows = (v: ActionForm): ValueRow[] => [
    { id: 'type', label: t('capa.actions.type'), value: v.type && t(`capa.actions.types.${v.type}`) },
    { id: 'description', label: t('capa.actions.description'), value: v.description },
    { id: 'ownerId', label: t('capa.actions.owner'), value: owners.find((p) => p.id === v.ownerId)?.name ?? v.ownerId },
    { id: 'dueDate', label: t('capa.actions.dueDate'), value: v.dueDate },
  ];
  const close = () => (isDirty ? setLeaving(true) : onClose());
  const choose = <option value="" disabled>{t('common.select')}</option>;

  return (
    <>
      <Modal
        open
        wide
        onClose={close}
        busy={save.pending}
        icon={<Icon name={action ? 'pen' : 'plus'} />}
        title={t(action ? 'capa.actions.edit' : 'capa.actions.add')}
        closeLabel={t('common.actions.close')}
        footer={
          <>
            <Button variant="ghost" onClick={close} disabled={save.pending}>{t('common.actions.cancel')}</Button>
            <Button variant="primary" type="submit" form={formId} loading={save.pending} disabled={save.conflict}>{t('capa.actions.save')}</Button>
          </>
        }
      >
        <form id={formId} onSubmit={save.submit} noValidate className="grid" style={{ gap: 14 }}>
          <Field label={t('capa.actions.type')} {...required} help={t('capa.actions.typesHelp')} error={save.errorOf('type')}>
            {(ids) => (
              <Select {...aria(ids, true)} {...register('type')}>
                {choose}
                {ACTION_TYPES.map((k) => <option key={k} value={k}>{t(`capa.actions.types.${k}`)}</option>)}
              </Select>
            )}
          </Field>
          <Field label={t('capa.actions.description')} {...required} error={save.errorOf('description')}>
            {(ids) => <Textarea dir="auto" {...aria(ids, true)} {...register('description')} />}
          </Field>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(200px,100%),1fr))', gap: 14, alignItems: 'start' }}>
            <Field label={t('capa.actions.owner')} {...required} help={people.isSuccess && owners.length === 0 ? t('capa.actions.noOwner') : undefined} error={save.errorOf('ownerId')}>
              {(ids) => (
                // key: the choices can arrive after the form, which then selects its value again
                <Select key={owners.length} {...aria(ids, true)} {...register('ownerId')}>
                  {choose}
                  {owners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              )}
            </Field>
            <Field label={t('capa.actions.dueDate')} {...required} error={save.errorOf('dueDate')}>
              {(ids) => <Input type="date" min={today()} {...aria(ids, true)} {...register('dueDate')} />}
            </Field>
          </div>
        </form>
        {people.isError && (
          <Callout tone="bad" role="alert" action={<Button size="sm" onClick={() => void people.refetch()}>{t('common.actions.retry')}</Button>}>{t('states.error.body')}</Callout>
        )}
        {save.conflict && action && (
          <ConflictNotice saved={rows(actionValues(action))} mine={rows(form.getValues())} onKeep={() => { keepMine(); save.reset(); }} onDiscard={() => { loadSaved(); save.reset(); }} />
        )}
        {(save.failed || (save.conflict && !action)) && <CapaSaveError error={save.error} />}
      </Modal>
      <LeaveDialog open={leaving} onStay={() => setLeaving(false)} onLeave={onClose} />
    </>
  );
}
