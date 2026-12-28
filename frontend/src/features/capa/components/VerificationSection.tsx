import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useController, useForm } from 'react-hook-form';
import { Button, Callout, Field, Icon, KeyValue, RadioCards, Section, Tag, Textarea, useToast } from '@/design-system';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { aria, useSaveForm } from '../hooks/useSaveForm';
import { canJudge, capaRights, isClosed, isComparable } from '../rules';
import { toVerificationPayload, verificationSchema, type VerificationForm } from '../schemas/capaSchemas';
import { capaService } from '../services/capaService';
import type { CapaDetail, ComparisonRow, ComparisonWindow } from '../types';
import { CapaSaveError } from './CapaErrors';

/** The period, the figures before and after, and the recorded results. The server counts; the screen never concludes. */
export function VerificationSection({ capa }: { capa: CapaDetail }) {
  const { t } = useI18n();
  const f = useFormat();
  const v = capa.verification;
  const { canVerify } = capaRights(capa);
  const ready = canJudge(v, capa.closureBlockers);
  const waiting = v.startedAt !== null && capa.closureBlockers.includes('period');
  return (
    <Section id="verification" title={t('capa.sections.verification')}>
      <div className="grid" style={{ gap: 16 }}>
        <KeyValue
          items={[
            { label: t('capa.verification.period'), value: v.days === null ? t('capa.verification.notSet') : t('capa.verification.days', { n: v.days }) },
            {
              label: t('capa.cols.status'),
              value: v.startedAt === null ? t('capa.verification.notStarted') : (
                <>
                  {t('capa.verification.started', { date: f.date(v.startedAt) })}
                  {waiting && v.availableFrom && <> · {t('capa.verification.until', { date: f.date(v.availableFrom) })}</>}
                </>
              ),
            },
          ]}
        />
        {waiting && <Callout tone="info">{t('capa.verification.waiting')}</Callout>}
        <div className="grid" style={{ gap: 10 }}>
          <b>{t('capa.verification.compare')}</b>
          <p className="help" style={{ margin: 0 }}>{t('capa.verification.compareHelp')}</p>
          {v.comparison.length === 0 ? <Callout tone="warn">{t('capa.verification.noData')}</Callout> : v.comparison.map((r) => <Comparison key={`${r.defectCode.code}-${r.line.id}`} row={r} />)}
        </div>
        <div className="grid" style={{ gap: 10 }}>
          <b>{t('capa.verification.earlier')}</b>
          {v.rounds.length === 0 ? (
            <p style={{ margin: 0 }}>{t('capa.verification.noRound')}</p>
          ) : (
            <ul className="grid" style={{ gap: 10, margin: 0, padding: 0, listStyle: 'none' }}>
              {v.rounds.map((r) => (
                <li key={r.round}>
                  <span className="row" style={{ gap: 8 }}>
                    <b>{t('capa.verification.round', { n: r.round })}</b>
                    <Tag tone={r.effective ? 'ok' : 'bad'} icon={<Icon name={r.effective ? 'checkc' : 'xc'} size={13} />}>{t(r.effective ? 'capa.verification.effective' : 'capa.verification.notEffective')}</Tag>
                    <small className="muted">{t('capa.verification.by', { by: r.judgedBy.name, at: f.dateTime(r.judgedAt) })}</small>
                  </span>
                  {r.comment && <p style={{ margin: '4px 0 0', whiteSpace: 'pre-line' }}><bdi>{r.comment}</bdi></p>}
                </li>
              ))}
            </ul>
          )}
        </div>
        {canVerify && ready && <JudgeForm key={v.rounds.length} capa={capa} />}
        {canVerify && !ready && !waiting && v.startedAt !== null && <Callout tone="warn">{t('capa.verification.cannotJudge')}</Callout>}
        {!canVerify && !isClosed(capa) && <p className="help" style={{ margin: 0 }}><Icon name="lock" size={13} /> {t('capa.who.close')}</p>}
      </div>
    </Section>
  );
}

function Comparison({ row }: { row: ComparisonRow }) {
  const { t } = useI18n();
  return (
    <div className="grid" style={{ gap: 10, padding: 14, border: '1px solid var(--line)', borderRadius: 10 }}>
      <span><bdi className="id">{row.defectCode.code}</bdi> · <bdi>{row.defectCode.name}</bdi> · <bdi>{row.line.name}</bdi></span>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 12 }}>
        <Period label={t('capa.verification.before')} window={row.before} />
        <Period label={t('capa.verification.after')} window={row.after} />
      </div>
      {!isComparable(row) && <Callout tone="warn">{t('capa.verification.noData')}</Callout>}
    </div>
  );
}

function Period({ label, window: w }: { label: string; window: ComparisonWindow | null }) {
  const { t } = useI18n();
  const f = useFormat();
  return (
    <div role="group" aria-label={label}>
      <span className="lbl">{label}</span>
      <b style={{ display: 'block', fontSize: 28, lineHeight: 1.2 }}>{f.number(w?.defects)}</b>
      <small style={{ display: 'block' }}>{t('capa.verification.defects')}</small>
      <small className="muted" style={{ display: 'block', marginTop: 6 }}>{t('capa.verification.inspected')}{t('common.colon')}{f.number(w?.inspected)}</small>
      <small className="muted" style={{ display: 'block' }}>{t('capa.verification.rate')}{t('common.colon')}{f.percent(w?.rate, 2)}</small>
      {w && <small className="muted" style={{ display: 'block' }}>{t('capa.verification.window', { from: f.date(w.from), to: f.date(w.to) })}</small>}
    </div>
  );
}

/** The quality manager's result. Nothing is chosen in advance. */
function JudgeForm({ capa }: { capa: CapaDetail }) {
  const { t } = useI18n();
  const toast = useToast();
  const [base, setBase] = useState(capa);
  const form = useForm<VerificationForm>({ resolver: zodResolver(verificationSchema), defaultValues: { result: '', comment: '' } });
  const result = useController({ control: form.control, name: 'result' }).field;
  const save = useSaveForm(form, ['comment'], (v) => capaService.verify(base, toVerificationPayload(v)), () => toast.show('ok', t('capa.verification.saved', { ref: capa.ref })));
  const missing = form.formState.errors.result !== undefined;
  const notEffective = result.value === 'notEffective';
  // the record changed since it was read: the figures must be read again before a result is recorded
  const stale = capa.version !== base.version;
  return (
    <form onSubmit={save.submit} noValidate className="grid" style={{ gap: 14, borderTop: '1px solid var(--line)', paddingTop: 16 }}>
      <b>{t('capa.verification.judge')}</b>
      <RadioCards
        label={t('capa.verification.judge')}
        value={result.value || undefined}
        onChange={result.onChange}
        invalid={missing}
        options={[
          { value: 'effective' as const, title: t('capa.verification.effective'), icon: <Icon name="checkc" /> },
          { value: 'notEffective' as const, title: t('capa.verification.notEffective'), icon: <Icon name="xc" /> },
        ]}
      />
      {missing && <span className="emsg" role="alert"><Icon name="alert" /> {t('capa.verification.choose')}</span>}
      {notEffective && <Callout tone="warn" role="status">{t('capa.verification.notEffectiveHelp')}</Callout>}
      <Field label={t('capa.verification.comment')} required={notEffective} requiredLabel={t('common.validation.requiredMark')} help={t('capa.verification.commentHelp')} error={save.errorOf('comment')}>
        {(ids) => <Textarea dir="auto" {...aria(ids, notEffective)} {...form.register('comment')} />}
      </Field>
      {save.failed && <CapaSaveError error={save.error} />}
      {stale && !save.pending && (
        <Callout
          tone="warn"
          role="alert"
          title={t('states.conflict.title')}
          action={<Button size="sm" onClick={() => { setBase(capa); result.onChange(''); save.reset(); }}>{t('common.actions.reload')}</Button>}
        >
          {t('capa.detail.conflict')}
        </Callout>
      )}
      <div><Button type="submit" variant="primary" icon={<Icon name="save" />} loading={save.pending} disabled={stale}>{t('capa.verification.confirm')}</Button></div>
    </form>
  );
}
