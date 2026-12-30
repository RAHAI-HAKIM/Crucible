import { useState } from 'react';
import { Button, Callout, Field, Icon, Input, PageHeader, Select, useToast } from '@/design-system';
import { useI18n } from '@/i18n';
import { ApiError } from '@/lib/api/errors';
import { IS_MOCK } from '@/lib/api/config';
import { downloadReport } from '../services/reportService';

type FileFormat = 'csv' | 'xlsx';
type ListName = 'ncrs' | 'inspections' | 'lots';

/** F11: period report, lot and NCR PDFs, and list exports. The server checks rights and audits each file. */
export function ReportsPage() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [format, setFormat] = useState<FileFormat>('xlsx');
  const [lot, setLot] = useState('');
  const [ncr, setNcr] = useState('');
  const [list, setList] = useState<ListName>('inspections');

  const run = async (id: string, path: string, query: Record<string, string> = {}) => {
    setBusy(id);
    try {
      await downloadReport(path, { ...query, lang: locale });
      toast.show('ok', t('reports.done'));
    } catch (error) {
      const notFound = error instanceof ApiError && error.status === 404;
      toast.show('bad', t('reports.failed'), notFound ? t('states.notFound.body') : t('states.error.body'));
    } finally {
      setBusy(null);
    }
  };

  const button = (id: string, ready: boolean, onClick: () => void) => (
    <Button variant="primary" icon={<Icon name="download" />} loading={busy === id} disabled={IS_MOCK || !ready || busy !== null} onClick={onClick}>
      {t('reports.download')}
    </Button>
  );

  const formatField = (
    <Field label={t('reports.format')}>
      {({ id }) => (
        <Select id={id} value={format} onChange={(e) => setFormat(e.target.value as FileFormat)}>
          <option value="xlsx">Excel</option>
          <option value="csv">CSV</option>
        </Select>
      )}
    </Field>
  );

  const textField = (label: string, value: string, onChange: (v: string) => void) => (
    <Field label={label}>
      {({ id }) => <Input id={id} dir="ltr" mono value={value} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );

  const dateField = (label: string, value: string, onChange: (v: string) => void) => (
    <Field label={label}>{({ id }) => <Input id={id} type="date" value={value} onChange={(e) => onChange(e.target.value)} />}</Field>
  );

  return (
    <>
      <PageHeader title={t('reports.title')} lead={t('reports.lead')} />
      {IS_MOCK && <Callout tone="info">{t('reports.liveOnly')}</Callout>}
      <div className="grid" style={{ gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))' }}>
        <section className="card">
          <div className="card-h"><b>{t('reports.period')}</b></div>
          <div className="card-b grid" style={{ gap: 12 }}>
            {dateField(t('reports.from'), from, setFrom)}
            {dateField(t('reports.to'), to, setTo)}
            {formatField}
            {button('period', !!from && !!to && from <= to, () => void run('period', '/reports/period/export', { from, to, file_format: format }))}
          </div>
        </section>
        <section className="card">
          <div className="card-h"><b>{t('reports.lot')}</b></div>
          <div className="card-b grid" style={{ gap: 12 }}>
            {textField(t('reports.lotCode'), lot, setLot)}
            {button('lot', !!lot.trim(), () => void run('lot', `/reports/lots/${encodeURIComponent(lot.trim())}/inspection.pdf`))}
          </div>
        </section>
        <section className="card">
          <div className="card-h"><b>{t('reports.ncr')}</b></div>
          <div className="card-b grid" style={{ gap: 12 }}>
            {textField(t('reports.ncrRef'), ncr, setNcr)}
            {button('ncr', !!ncr.trim(), () => void run('ncr', `/reports/ncr/${encodeURIComponent(ncr.trim())}/report.pdf`))}
          </div>
        </section>
        <section className="card">
          <div className="card-h"><b>{t('reports.lists')}</b></div>
          <div className="card-b grid" style={{ gap: 12 }}>
            <Field label={t('reports.list')}>
              {({ id }) => (
                <Select id={id} value={list} onChange={(e) => setList(e.target.value as ListName)}>
                  <option value="inspections">{t('reports.inspections')}</option>
                  <option value="lots">{t('reports.lotList')}</option>
                  <option value="ncrs">{t('reports.ncrs')}</option>
                </Select>
              )}
            </Field>
            {formatField}
            {button('list', true, () => void run('list', `/reports/lists/${list}/export`, { file_format: format }))}
          </div>
        </section>
      </div>
    </>
  );
}
