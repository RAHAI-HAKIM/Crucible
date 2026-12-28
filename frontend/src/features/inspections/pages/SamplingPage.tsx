import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useParams } from 'react-router';
import { Button, ButtonLink, Callout, Icon, PageHeader, Section, SegmentedControl } from '@/design-system';
import { ApiErrorState, MockDataPill, OutcomeTag, PageSkeleton, RecordId, ServerTag } from '@/components';
import { useI18n } from '@/i18n';
import { useAuth } from '@/features/auth';
import { isApiError } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { InspectionContextBar, InspectionStepper } from '../components/InspectionChrome';
import { SamplingFigures } from '../components/SamplingFigures';
import { UnitGrid } from '../components/UnitGrid';
import { useInspection, useResults } from '../hooks/useInspectionQueries';
import { inspectionService } from '../services/inspectionService';
import { inspectionKeys } from '../services/queryKeys';

type IdMode = 'sequential' | 'scan';

/** F4.2 — Sampling plan returned by the server (ISO 2859-1) and sampled-unit identification. */
export function SamplingPage() {
  const { id = '' } = useParams();
  const { t } = useI18n();
  const { can } = useAuth();
  const f = useFormat();
  const qc = useQueryClient();
  const ins = useInspection(id);
  const res = useResults(id);
  const [mode, setMode] = useState<IdMode>('sequential');
  const [serial, setSerial] = useState('');

  const nextUnit = res.data?.units.find((u) => !u.serial)?.unit ?? null;
  const assign = useMutation({
    mutationFn: (sn: string) => inspectionService.assignSerial(id, nextUnit ?? 1, sn),
    onSuccess: () => {
      setSerial('');
      void qc.invalidateQueries({ queryKey: inspectionKeys.results(id) });
    },
  });

  if (ins.isPending) return <PageSkeleton />;
  if (ins.isError) return <ApiErrorState error={ins.error} onRetry={() => void ins.refetch()} backTo="/inspections" />;
  const i = ins.data;
  const sp = i.sampling;
  const identified = res.data?.units.filter((u) => u.serial).length ?? 0;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (serial.trim() && nextUnit) assign.mutate(serial.trim());
  };

  return (
    <>
      <PageHeader
        crumbsLabel={t('shell.breadcrumbs')}
        crumbs={[{ label: t('ui.p.nav_insp'), to: '/inspections' }, { label: i.id, to: can('inspection.execute') ? `/inspections/${id}/execute` : `/inspections/${id}` }, { label: t('ui.p.s_t') }]}
        code="F4.2"
        eyebrow={`${t('ui.p.i_eyebrow')} · ${sp.standard}`}
        title={t('ui.p.s_t')}
        title2={t('ui.f4.sa.t2')}
        lead={t('ui.p.s_p')}
        meta={<MockDataPill />}
      />
      <InspectionStepper current="sampling" inspectionId={id} />
      <InspectionContextBar inspection={i} />
      <div className="grid sampg" style={{ gridTemplateColumns: 'minmax(0,1.5fr) minmax(0,1fr)', alignItems: 'start' }}>
        <div className="grid">
          <SamplingFigures sampling={sp} />
          <Section flush no="01" title={t('inspections.sampling.why', { n: sp.sampleSize })} aside={<ServerTag label={t('inspections.sampling.explanationFromServer')} />}>
            <ol style={{ margin: 0, paddingInlineStart: 20, display: 'grid', gap: 8, fontSize: 14 }}>
              {sp.explanation.map((x, k) => <li key={k}>{x}</li>)}
            </ol>
            <p className="help" style={{ margin: '12px 0 0' }}>{t('inspections.sampling.illustrative')}</p>
          </Section>
          <Section flush no="02" title={t('ui.f4.sa.units')} aside={<span className="mono muted" style={{ fontSize: 12 }}>{identified} / {sp.sampleSize} {t('ui.f4.sa.ident')}</span>}>
            <div className="grid" style={{ gap: 12 }}>
              <SegmentedControl<IdMode>
                label={t('inspections.sampling.idMode')}
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'sequential', label: t('inspections.sampling.sequential', { n: sp.sampleSize }) },
                  { value: 'scan', label: t('inspections.sampling.scan') },
                ]}
              />
              {mode === 'scan' && (
                <form onSubmit={submit} className="row" style={{ gap: 8, flexWrap: 'wrap', display: 'flex' }}>
                  <label className="search" style={{ flex: 1, minWidth: 220 }}>
                    <span className="visually-hidden">{t('inspections.sampling.serialFor', { n: nextUnit ?? '—' })}</span>
                    <Icon name="scan" />
                    <input value={serial} onChange={(e) => setSerial(e.target.value)} placeholder={t('inspections.sampling.scanPlaceholder')} autoFocus disabled={!nextUnit} style={{ paddingInlineEnd: 12 }} />
                  </label>
                  <Button type="submit" variant="secondary" icon={<Icon name="scan" />} loading={assign.isPending} disabled={!nextUnit || !serial.trim()}>
                    {t('inspections.sampling.assign', { n: nextUnit ?? '—' })}
                  </Button>
                </form>
              )}
              {assign.isError && (
                <Callout tone="bad" role="alert" title={isApiError(assign.error) && assign.error.code === 'duplicate_serial' ? t('inspections.sampling.duplicate') : t('states.error.title')}>
                  {isApiError(assign.error) && assign.error.code === 'duplicate_serial' ? t('inspections.sampling.duplicateBody', { unit: String(assign.error.details.unit) }) : t('states.error.body')}
                </Callout>
              )}
              {res.data && <UnitGrid legend={false} units={res.data.units.map((u) => ({ unit: u.unit, state: u.serial ? 'PASS' : 'EMPTY' }))} />}
            </div>
          </Section>
        </div>
        <div className="grid">
          <Section flush no="03" title={t('inspections.sampling.params')}>
            <dl className="kv">
              <dt>{t('inspections.sampling.standard')}</dt>
              <dd>{sp.standard}</dd>
              <dt>{t('inspections.sampling.edition')}</dt>
              <dd>{sp.edition ?? (sp.codeLetter ? <span className="b warn"><Icon name="help" />{t('common.toBeConfirmed')}</span> : '—')}</dd>
              <dt>{t('inspections.sampling.type')}</dt>
              <dd>{t('inspections.sampling.single')}</dd>
              <dt>{t('ui.f4.sa.sev')}</dt>
              <dd>{t(`enums.samplingSeverity.${sp.severity}`)}</dd>
              <dt>{t('inspections.sampling.level')}</dt>
              <dd>{sp.inspectionLevel || '—'}</dd>
              <dt>{t('inspections.sampling.aql')}</dt>
              <dd>{sp.aql || '—'}</dd>
              <dt>{t('inspections.sampling.lotSize')}</dt>
              <dd>{f.number(sp.lotSize)} · {t('inspections.sampling.fromLot')}</dd>
              <dt>{t('inspections.sampling.codeLetter')}</dt>
              <dd style={{ fontWeight: 700 }}>{sp.codeLetter || '—'}</dd>
              <dt>{t('inspections.sampling.sampleSize')}</dt>
              <dd style={{ fontWeight: 700 }}>{sp.sampleSize}</dd>
              <dt>Ac · Re</dt>
              <dd className="mono">{sp.acceptanceNumber} · {sp.rejectionNumber}</dd>
              <dt>{t('inspections.sampling.table')}</dt>
              <dd>{sp.tableReference || '—'}</dd>
              <dt>{t('inspections.sampling.calculated')}</dt>
              <dd className="mono">{f.dateTimeFull(sp.calculatedAt)}</dd>
              <dt>{t('inspections.sampling.request')}</dt>
              <dd className="mono" style={{ overflowWrap: 'anywhere' }}>{sp.requestId}</dd>
            </dl>
          </Section>
          <Section flush no="04" title={t('inspections.sampling.switching')} aside={<span className="muted" style={{ fontSize: 12 }}>{i.product.id} · {t(`enums.stage.${i.stage}`)}</span>}>
            <table className="tb">
              <tbody>
                {sp.switchingHistory.map((h) => (
                  <tr key={h.lotCode}>
                    <td><RecordId to={`/lots/${h.lotCode}`}>{h.lotCode}</RecordId></td>
                    <td><OutcomeTag outcome={h.outcome} /></td>
                    <td>{t(`enums.samplingSeverity.${h.severity as 'NORMAL'}`)}</td>
                    <td className="mono">{f.date(h.at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
          {i.allowedActions.canExecute && (
            <ButtonLink to={`/inspections/${id}/execute`} variant="brand" size="lg" arrow block>
              {i.progress.unitsComplete > 0 ? t('inspections.sampling.continue', { n: i.resumeAt.unit }) : t('ui.p.s_begin')}
            </ButtonLink>
          )}
        </div>
      </div>
    </>
  );
}
