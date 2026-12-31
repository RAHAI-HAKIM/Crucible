import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Button, Field, Icon, Input, Section, Select, useToast } from '@/design-system';
import { usePermissions } from '@/features/auth';
import { LOCALES, useI18n } from '@/i18n';
import { isApiError, IS_MOCK } from '@/lib/api';
import { useReport } from '../hooks/useReport';
import { lotReportSchema, type LotReportForm } from '../schemas/reportSchemas';
import { reportService } from '../services/reportService';
import { ReportError } from './ReportError';

const useLotReport = () => useReport((v: LotReportForm) => reportService.lotInspection(v.lot, v.language), (v) => `${v.lot}-${v.language}.pdf`);

/** F11: the inspection report of one lot, for someone who has its code. */
export function LotReport() {
  const { t, locale } = useI18n();
  const report = useLotReport();
  const { register, handleSubmit, formState: { errors } } = useForm<LotReportForm>({
    resolver: zodResolver(lotReportSchema),
    defaultValues: { lot: '', language: locale },
  });
  return (
    <Section title={t('reports.types.lotInspection')}>
      <form noValidate className="grid" style={{ gap: 14 }} onSubmit={handleSubmit((v) => report.mutate(v))}>
        <p style={{ margin: 0 }}>{t('reports.lotHelp')}</p>
        <div className="grid" style={{ gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
          <Field label={t('lots.lookupLabel')} required requiredLabel={t('common.validation.required')} error={errors.lot && t('common.validation.required')}>
            {({ id, describedBy, invalid }) => <Input id={id} mono dir="ltr" autoComplete="off" placeholder="LOT-24-1187" aria-describedby={describedBy} aria-invalid={invalid || undefined} {...register('lot')} />}
          </Field>
          <Field label={t('reports.language')}>
            {({ id }) => <Select id={id} {...register('language')}>{LOCALES.map((l) => <option key={l} value={l}>{t(`shell.languages.${l}`)}</option>)}</Select>}
          </Field>
        </div>
        {report.isError && <ReportError error={report.error} missing="reports.missing.lot" />}
        <div className="row"><Button type="submit" variant="primary" icon={<Icon name="download" />} loading={report.isPending}>{t('reports.generate')}</Button></div>
      </form>
    </Section>
  );
}

/** The same report from a lot or inspection page, in the language of the screen. Hidden without the right to export. */
export function LotReportButton({ lot, signed }: { lot: string; signed: boolean }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const report = useLotReport();
  if (!usePermissions()('defect.export')) return null;
  const send = () =>
    report.mutate({ lot, language: locale }, {
      onError: (e) => toast.show('bad', t('reports.generateFailedTitle'), t(isApiError(e) && e.kind === 'not_found' ? 'reports.missing.lot' : isApiError(e) && e.kind === 'forbidden' ? 'states.denied.body' : 'reports.generateFailed')),
    });
  const off = IS_MOCK || !signed;
  return (
    <Button variant="secondary" icon={<Icon name="download" />} disabled={off} title={off ? t(IS_MOCK ? 'common.notConnected' : 'reports.noSigned') : undefined} loading={report.isPending} onClick={send}>
      {t('reports.types.lotInspection')}
    </Button>
  );
}
