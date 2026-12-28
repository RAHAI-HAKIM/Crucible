import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState } from 'react';
import { useController, useForm } from 'react-hook-form';
import { Button, Field, Icon, Modal, Textarea, useToast } from '@/design-system';
import { ConflictNotice, type ValueRow } from '@/features/inspection-plans/components/ConflictNotice';
import { useRecordForm } from '@/features/inspection-plans/hooks/useRecordForm';
import { LeaveDialog } from '@/features/inspection-plans/hooks/useUnsavedGuard';
import { useI18n } from '@/i18n';
import { useCapaPeople } from '../hooks/useCapa';
import { aria, useSaveForm } from '../hooks/useSaveForm';
import { problemSchema, problemValues, toProblemPayload, type ProblemForm } from '../schemas/capaSchemas';
import { capaService } from '../services/capaService';
import type { CapaDetail } from '../types';
import { CapaSaveError } from './CapaErrors';
import { PeoplePicker, withCurrent } from './PeoplePicker';

/** Edits what belongs to the CAPA itself: the problem and the team. Mount it only while open. */
export function ProblemDialog({ capa, onClose }: { capa: CapaDetail; onClose: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const formId = useId();
  const [leaving, setLeaving] = useState(false);
  const form = useForm<ProblemForm>({ resolver: zodResolver(problemSchema), defaultValues: problemValues(capa) });
  const { base = capa, keepMine, loadSaved } = useRecordForm(capa, problemValues as (c: CapaDetail | undefined) => ProblemForm, form);
  const members = useController({ control: form.control, name: 'memberIds' }).field;
  const people = withCurrent(useCapaPeople(capa.site.id).data?.results ?? [], [...capa.team, ...base.team]);
  const save = useSaveForm(form, ['problem'], (v) => capaService.updateProblem(base, toProblemPayload(v)), () => {
    toast.show('ok', t('capa.detail.saved', { ref: capa.ref }));
    onClose();
  });
  const rows = (v: ProblemForm): ValueRow[] => [
    { id: 'problem', label: t('capa.form.problem'), value: v.problem },
    { id: 'team', label: t('capa.sections.team'), value: v.memberIds.map((id) => people.find((p) => p.id === id)?.name ?? id).sort().join(', ') },
  ];
  const close = () => (form.formState.isDirty ? setLeaving(true) : onClose());

  return (
    <>
      <Modal
        open
        wide
        onClose={close}
        busy={save.pending}
        icon={<Icon name="pen" />}
        title={t('capa.detail.editProblem')}
        closeLabel={t('common.actions.close')}
        footer={
          <>
            <Button variant="ghost" onClick={close} disabled={save.pending}>{t('common.actions.cancel')}</Button>
            <Button variant="primary" type="submit" form={formId} loading={save.pending} disabled={save.conflict}>{t('capa.detail.saveProblem')}</Button>
          </>
        }
      >
        <form id={formId} onSubmit={save.submit} noValidate className="grid" style={{ gap: 14 }}>
          <Field label={t('capa.form.problem')} required requiredLabel={t('common.validation.requiredMark')} help={t('capa.form.problemHelp')} error={save.errorOf('problem')}>
            {(ids) => <Textarea dir="auto" rows={5} {...aria(ids, true)} {...form.register('problem')} />}
          </Field>
          <div role="group" aria-label={t('capa.form.team')} className="grid" style={{ gap: 8 }}>
            <b>{t('capa.form.team')}</b>
            <PeoplePicker siteId={capa.site.id} current={base.team} value={members.value} onChange={members.onChange} />
          </div>
        </form>
        {save.conflict && (
          <ConflictNotice saved={rows(problemValues(capa))} mine={rows(form.getValues())} onKeep={() => { keepMine(); save.reset(); }} onDiscard={() => { loadSaved(); save.reset(); }} />
        )}
        {save.failed && <CapaSaveError error={save.error} />}
      </Modal>
      <LeaveDialog open={leaving} onStay={() => setLeaving(false)} onLeave={onClose} />
    </>
  );
}
