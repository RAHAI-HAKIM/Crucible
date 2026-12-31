import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Button, Field, Icon, Input, Section, Select } from '@/design-system';
import { LOCALES, useI18n } from '@/i18n';
import { useReport } from '../hooks/useReport';
import { MAX_PERIOD_DAYS, periodSchema, PRESETS, presetPeriod, type PeriodForm } from '../schemas/reportSchemas';
import { reportService } from '../services/reportService';
import { ReportError } from './ReportError';

/** F11: the nonconformities of a period, for an audit. The corrective actions will come with F7. */
export function PeriodReport() {
  const { t, locale } = useI18n();
  const report = useReport(reportService.period, (r) => `crucible-${r.from}-${r.to}.${r.format}`);
  const { register, handleSubmit, setValue, formState: { errors } } = useForm<PeriodForm>({
    resolver: zodResolver(periodSchema),
    defaultValues: { ...presetPeriod('month'), format: 'xlsx', language: locale },
  });
  const message = (code?: string) =>
    code && (code === 'order' ? t('reports.errors.order') : code === 'tooLong' ? t('reports.errors.tooLong', { n: MAX_PERIOD_DAYS }) : t('common.validation.required'));
  const pick = (preset: (typeof PRESETS)[number]) => {
    const p = presetPeriod(preset);
    setValue('from', p.from, { shouldValidate: true });
    setValue('to', p.to, { shouldValidate: true });
  };
  return (
    <Section title={t('reports.periodReport')}>
      <form noValidate className="grid" style={{ gap: 14 }} onSubmit={handleSubmit((v) => report.mutate(v))}>
        <p style={{ margin: 0 }}>{t('reports.periodHelp')}</p>
        <div className="row" role="group" aria-label={t('reports.period')} style={{ gap: 8 }}>
          {PRESETS.map((x) => <Button key={x} size="sm" onClick={() => pick(x)}>{t(`reports.presets.${x}`)}</Button>)}
        </div>
        <div className="grid" style={{ gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
          <Field label={t('reports.from')} required requiredLabel={t('common.validation.required')} error={message(errors.from?.message)}>
            {({ id, describedBy, invalid }) => <Input id={id} type="date" aria-describedby={describedBy} aria-invalid={invalid || undefined} {...register('from', { deps: ['to'] })} />}
          </Field>
          <Field label={t('reports.to')} required requiredLabel={t('common.validation.required')} error={message(errors.to?.message)}>
            {({ id, describedBy, invalid }) => <Input id={id} type="date" aria-describedby={describedBy} aria-invalid={invalid || undefined} {...register('to')} />}
          </Field>
          <Field label={t('reports.format')}>
            {({ id }) => <Select id={id} {...register('format')}><option value="xlsx">{t('reports.formats.excel')}</option><option value="csv">{t('reports.formats.csv')}</option></Select>}
          </Field>
          <Field label={t('reports.language')}>
            {({ id }) => <Select id={id} {...register('language')}>{LOCALES.map((l) => <option key={l} value={l}>{t(`shell.languages.${l}`)}</option>)}</Select>}
          </Field>
        </div>
        {report.isError && <ReportError error={report.error} missing="reports.missing.period" />}
        <div className="row"><Button type="submit" variant="primary" icon={<Icon name="download" />} loading={report.isPending}>{t('reports.generate')}</Button></div>
        <p className="help" style={{ margin: 0 }}>{t('reports.exportNote')}</p>
      </form>
    </Section>
  );
}
