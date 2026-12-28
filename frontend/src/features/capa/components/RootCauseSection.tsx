import { useEffect } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { Button, Callout, Checkbox, Field, Icon, IconButton, Input, Section, Textarea, useToast } from '@/design-system';
import { ConflictNotice, type ValueRow } from '@/features/inspection-plans/components/ConflictNotice';
import { useRecordForm } from '@/features/inspection-plans/hooks/useRecordForm';
import { useI18n } from '@/i18n';
import { aria, useSaveForm } from '../hooks/useSaveForm';
import { isClosed } from '../rules';
import { analysisValues, toAnalysisPayload, type AnalysisForm } from '../schemas/capaSchemas';
import { capaService } from '../services/capaService';
import { CAUSE_CATEGORIES, type CapaDetail } from '../types';
import { CapaSaveError } from './CapaErrors';

const toValues = (c: CapaDetail | undefined) => analysisValues(c);

/** The analysis as it was saved. */
export function RootCauseSummary({ capa }: { capa: CapaDetail }) {
  const { t } = useI18n();
  const none = capa.whys.length === 0 && capa.causes.length === 0 && !capa.rootCause;
  return (
    <Section id="root-cause" title={t('capa.sections.rootCause')}>
      {none ? (
        <p style={{ margin: 0 }}>{t('capa.rootCause.none')}</p>
      ) : (
        <dl className="kv">
          {capa.whys.map((w, i) => <Row key={i} label={t('capa.rootCause.why', { n: i + 1 })} value={w} />)}
          {capa.causes.map((c) => <Row key={c.category} label={t(`capa.rootCause.category.${c.category}`)} value={c.description || '—'} />)}
          <Row label={t('capa.rootCause.conclusion')} value={capa.rootCause || '—'} />
        </dl>
      )}
    </Section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}><bdi>{value}</bdi></dd>
    </>
  );
}

interface RootCauseFormProps {
  capa: CapaDetail;
  /** the CAPA was closed, or the right removed, while the user was typing: the text stays readable but cannot be saved */
  locked: boolean;
  onDirtyChange: (dirty: boolean) => void;
}

/** Ordered "why" answers, optional 6M families and the conclusion. It can be saved unfinished. */
export function RootCauseForm({ capa, locked, onDirtyChange }: RootCauseFormProps) {
  const { t } = useI18n();
  const toast = useToast();
  const form = useForm<AnalysisForm>({ defaultValues: toValues(capa) });
  const { register, control, getValues, formState: { isDirty } } = form;
  const { base = capa, keepMine, loadSaved, markSaved } = useRecordForm(capa, toValues, form);
  const whys = useFieldArray({ control, name: 'whys' });
  const causes = useWatch({ control, name: 'causes' });
  const save = useSaveForm(form, ['rootCause'], (v) => capaService.updateAnalysis(base, toAnalysisPayload(v)), () => {
    markSaved();
    toast.show('ok', t('capa.detail.saved', { ref: capa.ref }));
  });

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  const rows = (v: AnalysisForm): ValueRow[] => {
    const p = toAnalysisPayload(v);
    return [
      ...p.whys.map((value, i) => ({ id: `why-${i}`, label: t('capa.rootCause.why', { n: i + 1 }), value })),
      ...p.causes.map((c) => ({ id: c.category, label: t(`capa.rootCause.category.${c.category}`), value: c.description || '✓' })),
      { id: 'rootCause', label: t('capa.rootCause.conclusion'), value: p.rootCause },
    ];
  };

  return (
    <Section id="root-cause" title={t('capa.sections.rootCause')}>
      <form onSubmit={save.submit} noValidate className="grid" style={{ gap: 18 }}>
        <div role="group" aria-label={t('capa.rootCause.whys')} className="grid" style={{ gap: 10 }}>
          <b>{t('capa.rootCause.whys')}</b>
          <p className="help" style={{ margin: 0 }}>{t('capa.rootCause.whysHelp')}</p>
          {whys.fields.map((w, i) => (
            <div key={w.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 8, alignItems: 'end' }}>
              <Field label={t('capa.rootCause.why', { n: i + 1 })}>
                {(ids) => <Input dir="auto" autoComplete="off" {...aria(ids)} {...register(`whys.${i}.answer`)} />}
              </Field>
              <IconButton label={t('capa.rootCause.removeWhy', { n: i + 1 })} onClick={() => whys.remove(i)} disabled={whys.fields.length === 1}><Icon name="x" /></IconButton>
            </div>
          ))}
          <div><Button size="sm" icon={<Icon name="plus" />} onClick={() => whys.append({ answer: '' })}>{t('capa.rootCause.addWhy')}</Button></div>
        </div>
        <div role="group" aria-label={t('capa.rootCause.categories')} className="grid" style={{ gap: 10 }}>
          <b>{t('capa.rootCause.categories')}</b>
          <p className="help" style={{ margin: 0 }}>{t('capa.rootCause.categoriesHelp')}</p>
          <div className="row" style={{ gap: '8px 18px' }}>
            {CAUSE_CATEGORIES.map((k) => <Checkbox key={k} label={t(`capa.rootCause.category.${k}`)} {...register(`causes.${k}.on`)} />)}
          </div>
          {CAUSE_CATEGORIES.filter((k) => causes[k].on).map((k) => (
            <Field key={k} label={`${t(`capa.rootCause.category.${k}`)} · ${t('capa.rootCause.causeDescription')}`}>
              {(ids) => <Input dir="auto" autoComplete="off" {...aria(ids)} {...register(`causes.${k}.description`)} />}
            </Field>
          ))}
        </div>
        <Field label={t('capa.rootCause.conclusion')} help={t('capa.rootCause.conclusionHelp')} error={save.errorOf('rootCause')}>
          {(ids) => <Textarea dir="auto" {...aria(ids)} {...register('rootCause')} />}
        </Field>
        {locked ? (
          <Callout tone="warn" role="alert" action={<Button size="sm" onClick={loadSaved}>{t('plans.conflict.discard')}</Button>}>{t(isClosed(capa) ? 'capa.errors.closed' : 'capa.errors.denied')}</Callout>
        ) : save.conflict ? (
          <ConflictNotice saved={rows(toValues(capa))} mine={rows(getValues())} onKeep={() => { keepMine(); save.reset(); }} onDiscard={() => { loadSaved(); save.reset(); }} />
        ) : (
          save.failed && <CapaSaveError error={save.error} />
        )}
        <div className="row">
          <Button type="submit" variant="secondary" icon={<Icon name="save" />} loading={save.pending} disabled={!isDirty || save.conflict || locked}>{t('capa.rootCause.save')}</Button>
          {isDirty && <span className="help">{t('plans.version.unsaved')}</span>}
        </div>
      </form>
    </Section>
  );
}
