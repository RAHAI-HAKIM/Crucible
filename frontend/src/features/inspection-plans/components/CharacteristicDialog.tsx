import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Button, Callout, Checkbox, Field, Icon, Input, Modal, Select, Textarea, useToast } from '@/design-system';
import { useI18n } from '@/i18n';
import { newIdempotencyKey } from '@/lib/utils/id';
import { usePlanMutation } from '../hooks/usePlans';
import { useRecordForm } from '../hooks/useRecordForm';
import { LeaveDialog } from '../hooks/useUnsavedGuard';
import { characteristicSchema, characteristicValues, toCharacteristicPayload, VARIABLE_FIELDS, type CharacteristicForm } from '../schemas/planSchemas';
import { fieldErrors, isVersionConflict, type PlanErrorCode } from '../services/planErrors';
import { planService } from '../services/planService';
import { CHARACTERISTIC_KINDS, type Characteristic, type PlanOptions } from '../types';
import { ConflictNotice, type ValueRow } from './ConflictNotice';
import { PlanSaveError } from './PlanSaveError';

interface Choice {
  value: string;
  label: string;
}
/** A record that is no longer active stays listed for the characteristic that already uses it. */
const withCurrent = (choices: Choice[], current: Choice | null | undefined) =>
  current && !choices.some((c) => c.value === current.value) ? [current, ...choices] : choices;

type FieldName = keyof CharacteristicForm;

interface CharacteristicDialogProps {
  versionId: string;
  /** the characteristic to edit, as last loaded; without it, the form adds one */
  characteristic?: Characteristic;
  options: PlanOptions;
  onClose: () => void;
}

/** Adds or edits a characteristic of a draft. Mount it only while open, so it always starts fresh. */
export function CharacteristicDialog({ versionId, characteristic, options, onClose }: CharacteristicDialogProps) {
  const { t } = useI18n();
  const toast = useToast();
  const formId = useId();
  const [key] = useState(newIdempotencyKey);
  const [leaving, setLeaving] = useState(false);
  const [unmatched, setUnmatched] = useState(false);
  const form = useForm<CharacteristicForm>({ resolver: zodResolver(characteristicSchema), defaultValues: characteristicValues(characteristic) });
  const { register, control, handleSubmit, setError, getValues, formState: { errors, isDirty } } = form;
  const { base, keepMine, loadSaved } = useRecordForm(characteristic, characteristicValues, form);
  const v = useWatch({ control }) as CharacteristicForm;
  const variable = v.kind === 'VARIABLE';

  const save = usePlanMutation((values: CharacteristicForm) => {
    const payload = toCharacteristicPayload(values, base?.kind);
    return base ? planService.updateCharacteristic(base, payload) : planService.addCharacteristic(versionId, payload, key);
  });
  const conflict = isVersionConflict(save.error);

  const units = withCurrent(
    options.units.map((u) => ({ value: u.id, label: `${u.symbol} · ${u.name}` })),
    base?.unit && { value: base.unit.id, label: base.unit.symbol },
  );
  const severities = withCurrent(
    options.severities.map((s) => ({ value: s.id, label: t(`enums.severity.${s.code}`) })),
    base && { value: base.severity.id, label: t(`enums.severity.${base.severity.code}`) },
  );
  const defectCodes = withCurrent(
    options.defectCodes.map((d) => ({ value: d.id, label: `${d.code} · ${d.name}` })),
    base?.defaultDefectCode && { value: base.defaultDefectCode.id, label: `${base.defaultDefectCode.code} · ${base.defaultDefectCode.name}` },
  );

  const labels: Record<FieldName, string> = {
    code: t('plans.chars.code'),
    nameFr: t('plans.form.nameFr'),
    nameAr: t('plans.form.nameAr'),
    nameEn: t('plans.form.nameEn'),
    kind: t('plans.chars.kind'),
    unitId: t('plans.chars.unit'),
    lsl: t('plans.chars.lsl'),
    usl: t('plans.chars.usl'),
    nominal: t('plans.chars.nominal'),
    decimals: t('plans.chars.decimals'),
    criterion: t('plans.chars.criterion'),
    severityId: t('plans.chars.severity'),
    defaultDefectCodeId: t('plans.chars.defectCode'),
    photoOnFail: t('plans.chars.photoOnFail'),
    failureInstruction: t('plans.chars.failureInstruction'),
  };
  const labelOf = (choices: Choice[], value: string) => choices.find((c) => c.value === value)?.label ?? value;
  const rows = (x: CharacteristicForm): ValueRow[] =>
    (Object.keys(labels) as FieldName[]).map((id) => ({
      id,
      label: labels[id],
      value:
        id === 'kind' ? t(`enums.charType.${x.kind}`)
        : id === 'unitId' ? labelOf(units, x.unitId)
        : id === 'severityId' ? labelOf(severities, x.severityId)
        : id === 'defaultDefectCodeId' ? labelOf(defectCodes, x.defaultDefectCodeId)
        : id === 'photoOnFail' ? t(x.photoOnFail ? 'plans.yes' : 'plans.no')
        : x[id],
    }));

  // the old type's values stay in the form until the save, so switching back by mistake loses nothing
  const cleared = base && base.kind !== v.kind && (variable ? v.criterion.trim() !== '' : VARIABLE_FIELDS.some((f) => v[f] !== ''));

  const submit = handleSubmit((values) => {
    if (save.isPending || conflict) return;
    save.mutate(values, {
      onSuccess: () => {
        toast.show('ok', t(base ? 'plans.chars.updated' : 'plans.chars.added', { code: values.code }));
        onClose();
      },
      onError: (e) => {
        const visible = Object.keys(values).filter((n) => (variable ? n !== 'criterion' : n !== 'decimals' && !VARIABLE_FIELDS.some((f) => f === n)));
        const { fields, complete } = fieldErrors(e, visible);
        setUnmatched(!complete);
        for (const [name, message] of fields) setError(name as FieldName, { message });
      },
    });
  });

  const close = () => (isDirty ? setLeaving(true) : onClose());

  const field = (name: FieldName, control: (aria: object) => ReactNode, opts: { required?: boolean; help?: string } = {}) => {
    const code = errors[name]?.message as PlanErrorCode | undefined;
    return (
      <Field label={labels[name]} required={opts.required} requiredLabel={t('common.validation.requiredMark')} help={opts.help} error={code && t(`plans.errors.${code}`)}>
        {(ids) => control({ id: ids.id, 'aria-describedby': ids.describedBy, 'aria-invalid': ids.invalid || undefined, 'aria-required': opts.required || undefined, ...register(name) })}
      </Field>
    );
  };
  const select = (choices: Choice[], empty: string, needed: boolean) => (aria: object) => (
    <Select {...aria}>
      <option value="" disabled={needed}>{empty}</option>
      {choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
    </Select>
  );
  const input = (props: object) => (aria: object) => <Input autoComplete="off" {...props} {...aria} />;
  const number = input({ inputMode: 'decimal', mono: true, dir: 'ltr' });
  const pair = { gridTemplateColumns: 'repeat(auto-fit,minmax(min(200px,100%),1fr))', gap: 14, alignItems: 'start' };

  return (
    <>
      <Modal
        open
        wide
        onClose={close}
        busy={save.isPending}
        icon={<Icon name={base ? 'pen' : 'plus'} />}
        title={base ? <>{t('plans.chars.edit')} <bdi className="id">{base.code}</bdi></> : t('plans.chars.add')}
        closeLabel={t('common.actions.close')}
        footer={
          <>
            <Button variant="ghost" onClick={close} disabled={save.isPending}>{t('common.actions.cancel')}</Button>
            <Button variant="primary" type="submit" form={formId} loading={save.isPending} disabled={conflict}>{t(base ? 'plans.chars.save' : 'plans.chars.addShort')}</Button>
          </>
        }
      >
        <form id={formId} onSubmit={(e) => void submit(e)} noValidate className="grid" style={{ gap: 14 }}>
          <div className="grid" style={pair}>
            {field('code', input({ mono: true, dir: 'ltr' }), { required: true })}
            {field('kind', (aria) => (
              <Select {...aria}>
                {CHARACTERISTIC_KINDS.map((k) => <option key={k} value={k}>{t(`enums.charType.${k}`)}</option>)}
              </Select>
            ), { required: true, help: t(variable ? 'plans.chars.variableHelp' : 'plans.chars.attributeHelp') })}
          </div>
          {cleared && <Callout tone="warn" role="status">{t('plans.chars.kindChange')}</Callout>}
          {field('nameFr', input({ dir: 'ltr' }), { required: true })}
          <div className="grid" style={pair}>
            {field('nameAr', input({ dir: 'rtl' }))}
            {field('nameEn', input({ dir: 'ltr' }))}
          </div>
          {variable ? (
            <>
              <div className="grid" style={pair}>
                {field('lsl', number, { help: t('plans.chars.limitsHelp') })}
                {field('usl', number)}
              </div>
              <div className="grid" style={pair}>
                {field('unitId', select(units, t('common.select'), true), { required: true })}
                {field('nominal', number)}
                {field('decimals', input({ inputMode: 'numeric', mono: true, dir: 'ltr' }), { required: true, help: t('plans.chars.decimalsHelp') })}
              </div>
            </>
          ) : (
            field('criterion', (aria) => <Textarea dir="auto" {...aria} />, { help: t('plans.chars.criterionHelp') })
          )}
          <div className="grid" style={pair}>
            {field('severityId', select(severities, t('common.select'), true), { required: true })}
            {field('defaultDefectCodeId', select(defectCodes, t('plans.chars.noDefectCode'), false))}
          </div>
          <Checkbox label={labels.photoOnFail} {...register('photoOnFail')} />
          {field('failureInstruction', (aria) => <Textarea dir="auto" {...aria} />, { help: t('plans.chars.failureInstructionHelp') })}
        </form>
        {conflict && characteristic && (
          <ConflictNotice
            saved={rows(characteristicValues(characteristic))}
            mine={rows(getValues())}
            onKeep={() => { keepMine(); save.reset(); }}
            onDiscard={() => { loadSaved(); save.reset(); }}
          />
        )}
        {save.isError && !(conflict && characteristic) && unmatched && <PlanSaveError error={save.error} />}
      </Modal>
      <LeaveDialog open={leaving} onStay={() => setLeaving(false)} onLeave={onClose} />
    </>
  );
}
