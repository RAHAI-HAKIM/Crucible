import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Button, Callout, Field, Icon, Input, KeyValue, Section, Select, useToast } from '@/design-system';
import { useI18n } from '@/i18n';
import { newIdempotencyKey } from '@/lib/utils/id';
import { usePlanMutation } from '../hooks/usePlans';
import { useRecordForm } from '../hooks/useRecordForm';
import { needsValue, rulesSchema, rulesValues, toRulesPayload, type RulesForm as Values } from '../schemas/planSchemas';
import { fieldErrors, isStatusChanged, isVersionConflict, type PlanErrorCode } from '../services/planErrors';
import { planService } from '../services/planService';
import { FREQUENCIES, SAMPLING_RULES, type PlanOptions, type PlanVersion } from '../types';
import { ConflictNotice, type ValueRow } from './ConflictNotice';
import { PlanSaveError } from './PlanSaveError';

/** The rules as label and value, only those that apply. */
function useRulesRows() {
  const { t } = useI18n();
  return (v: Values): ValueRow[] => [
    { id: 'samplingRule', label: t('plans.sampling.rule'), value: v.samplingRule && t(`enums.samplingRule.${v.samplingRule}`) },
    ...(v.samplingRule === 'ISO_2859_1'
      ? [
          { id: 'inspectionLevel', label: t('plans.sampling.level'), value: v.inspectionLevel },
          { id: 'aql', label: t('plans.sampling.aql'), value: v.aql },
        ]
      : []),
    ...(v.samplingRule === 'FIXED'
      ? [
          { id: 'fixedSampleSize', label: t('plans.sampling.size'), value: v.fixedSampleSize },
          { id: 'fixedAcceptanceNumber', label: t('plans.sampling.acceptance'), value: v.fixedAcceptanceNumber },
        ]
      : []),
    { id: 'frequency', label: t('plans.frequency.rule'), value: t(`enums.planFrequency.${v.frequency}`) },
    ...(needsValue(v.frequency)
      ? [{ id: 'frequencyValue', label: t(v.frequency === 'EVERY_N_UNITS' ? 'plans.frequency.units' : 'plans.frequency.hours'), value: v.frequencyValue }]
      : []),
  ];
}

/** What a reader could otherwise get wrong about these rules. */
function RulesNotes({ rule, frequency }: { rule: string; frequency: string }) {
  const { t } = useI18n();
  return (
    <>
      {rule === 'ISO_2859_1' && <Callout tone="info">{`${t('plans.sampling.serverNote')} ${t('plans.sampling.tableNote')}`}</Callout>}
      {frequency !== 'EVERY_LOT' && <Callout tone="info">{t('plans.frequency.manual')}</Callout>}
    </>
  );
}

/** Sampling and frequency of a version that is only read. */
export function RulesSummary({ version, options }: { version: PlanVersion; options: PlanOptions | undefined }) {
  const { t } = useI18n();
  const rows = useRulesRows();
  return (
    <Section title={t('plans.version.rules')}>
      <div className="grid" style={{ gap: 14 }}>
        <KeyValue items={rows(rulesValues(version, options)).map((r) => ({ label: r.label, value: <bdi>{r.value || '—'}</bdi> }))} />
        <RulesNotes rule={version.samplingRule} frequency={version.frequency} />
      </div>
    </Section>
  );
}

interface RulesFormProps {
  planId: string;
  /** the draft to edit; without it, saving starts the plan's first version */
  version?: PlanVersion;
  options: PlanOptions;
  onDirtyChange: (dirty: boolean) => void;
}

/** Sampling and frequency of a draft. */
export function RulesForm({ planId, version, options, onDirtyChange }: RulesFormProps) {
  const { t } = useI18n();
  const toast = useToast();
  const rows = useRulesRows();
  const [key] = useState(newIdempotencyKey);
  const toValues = useCallback((v: PlanVersion | undefined) => rulesValues(v, options), [options]);
  const form = useForm<Values>({ resolver: zodResolver(rulesSchema), defaultValues: toValues(version) });
  const { register, control, handleSubmit, setError, getValues, formState: { errors, isDirty } } = form;
  const { base, keepMine, loadSaved, markSaved } = useRecordForm(version, toValues, form);
  const rule = useWatch({ control, name: 'samplingRule' });
  const frequency = useWatch({ control, name: 'frequency' });
  const [unmatched, setUnmatched] = useState(false);

  const save = usePlanMutation((v: Values) => {
    const payload = toRulesPayload(v);
    return base ? planService.updateRules(base, payload) : planService.createVersion(planId, payload, key);
  });
  const conflict = isVersionConflict(save.error);
  // someone submitted this draft meanwhile: the typed values stay readable, but cannot be saved any more
  const locked = version !== undefined && version.status !== 'DRAFT';

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  const submit = handleSubmit((values) => {
    if (save.isPending || locked) return;
    save.mutate(values, {
      onSuccess: () => {
        markSaved();
        toast.show('ok', t('plans.version.saved'));
      },
      onError: (e) => {
        const { fields, complete } = fieldErrors(e, Object.keys(values));
        setUnmatched(!complete);
        for (const [name, message] of fields) setError(name as keyof Values, { message });
      },
    });
  });

  const errorOf = (name: keyof Values) => {
    const code = errors[name]?.message as PlanErrorCode | undefined;
    return code && t(`plans.errors.${code}`);
  };
  const required = { required: true, requiredLabel: t('common.validation.requiredMark') };
  const aria = (ids: { id: string; describedBy: string | undefined; invalid: boolean }, needed = true) => ({
    id: ids.id, 'aria-describedby': ids.describedBy, 'aria-invalid': ids.invalid || undefined, 'aria-required': needed,
  });
  const choose = <option value="" disabled>{t('common.select')}</option>;

  return (
    <Section title={version ? t('plans.version.rules') : t('plans.version.firstTitle')}>
      <form onSubmit={(e) => void submit(e)} noValidate className="grid" style={{ gap: 16 }}>
        {!version && <p className="muted" style={{ margin: 0 }}>{t('plans.version.firstHelp')}</p>}
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(220px,100%),1fr))', gap: 14, alignItems: 'start' }}>
          <Field label={t('plans.sampling.rule')} {...required} error={errorOf('samplingRule')}>
            {(ids) => (
              <Select {...aria(ids)} {...register('samplingRule')}>
                {choose}
                {SAMPLING_RULES.map((r) => <option key={r} value={r}>{t(`enums.samplingRule.${r}`)}</option>)}
              </Select>
            )}
          </Field>
          {rule === 'ISO_2859_1' && (
            <>
              <Field label={t('plans.sampling.level')} {...required} error={errorOf('inspectionLevel')}>
                {(ids) => (
                  <Select {...aria(ids)} {...register('inspectionLevel')}>
                    {choose}
                    {options.inspectionLevels.map((l) => <option key={l} value={l}>{l}</option>)}
                  </Select>
                )}
              </Field>
              <Field label={t('plans.sampling.aql')} {...required} error={errorOf('aql')}>
                {(ids) => (
                  <Select {...aria(ids)} {...register('aql')}>
                    {choose}
                    {options.aqlValues.map((a) => <option key={a} value={a}>{a}</option>)}
                  </Select>
                )}
              </Field>
            </>
          )}
          {rule === 'FIXED' && (
            <>
              <Field label={t('plans.sampling.size')} {...required} error={errorOf('fixedSampleSize')}>
                {(ids) => <Input {...aria(ids)} inputMode="numeric" autoComplete="off" mono {...register('fixedSampleSize')} />}
              </Field>
              <Field label={t('plans.sampling.acceptance')} help={t('plans.sampling.acceptanceHelp')} error={errorOf('fixedAcceptanceNumber')}>
                {(ids) => <Input {...aria(ids, false)} inputMode="numeric" autoComplete="off" mono {...register('fixedAcceptanceNumber')} />}
              </Field>
            </>
          )}
          <Field label={t('plans.frequency.rule')} {...required} error={errorOf('frequency')}>
            {(ids) => (
              <Select {...aria(ids)} {...register('frequency')}>
                {FREQUENCIES.map((r) => <option key={r} value={r}>{t(`enums.planFrequency.${r}`)}</option>)}
              </Select>
            )}
          </Field>
          {needsValue(frequency) && (
            <Field label={t(frequency === 'EVERY_N_UNITS' ? 'plans.frequency.units' : 'plans.frequency.hours')} {...required} error={errorOf('frequencyValue')}>
              {(ids) => <Input {...aria(ids)} inputMode="numeric" autoComplete="off" mono {...register('frequencyValue')} />}
            </Field>
          )}
        </div>
        <RulesNotes rule={rule} frequency={frequency} />
        {locked ? (
          <Callout tone="warn" role="alert" title={t('plans.version.lockedMeanwhile')}>
            <p>{t('plans.version.lockedHelp')}</p>
            <Button size="sm" style={{ marginTop: 8 }} onClick={loadSaved}>{t('plans.conflict.discard')}</Button>
          </Callout>
        ) : conflict && version ? (
          <ConflictNotice
            saved={rows(toValues(version))}
            mine={rows(getValues())}
            onKeep={() => { keepMine(); save.reset(); }}
            onDiscard={() => { loadSaved(); save.reset(); }}
          />
        ) : (
          save.isError && (unmatched || isStatusChanged(save.error)) && <PlanSaveError error={save.error} />
        )}
        <div className="row">
          <Button type="submit" variant={version ? 'secondary' : 'primary'} icon={<Icon name="save" />} loading={save.isPending} disabled={locked || conflict || (version !== undefined && !isDirty)}>
            {t(version ? 'plans.version.save' : 'plans.version.createFirst')}
          </Button>
          {version && isDirty && <span className="help">{t('plans.version.unsaved')}</span>}
        </div>
      </form>
    </Section>
  );
}
