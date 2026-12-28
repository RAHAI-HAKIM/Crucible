import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button, ButtonLink, Callout, Field, Icon, PageHeader, Select, Skeleton } from '@/design-system';
import { ApiErrorState, LotStatusTag, MockDataPill, RecordId, ServerTag, Illustration, type IllustrationKind } from '@/components';
import { useAuth } from '@/features/auth';
import { useShiftLabel } from '@/features/defects/shiftLabel';
import { useI18n } from '@/i18n';
import { isApiError } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { useNetwork } from '@/lib/offline';
import { newIdempotencyKey } from '@/lib/utils/id';
import { InspectionStepper } from '../components/InspectionChrome';
import { useEligibility, useLotsForWorkOrder, useStartContext, useTask } from '../hooks/useInspectionQueries';
import { startInspectionSchema, type StartInspectionForm } from '../schemas/startInspection';
import { inspectionService } from '../services/inspectionService';
import type { Eligibility } from '../types';

/** F4.1 — Inspection initiation and lot selection, with dependent selections. */
/** Picks the technical drawing for a production line from its process name (fallback: position). */
const LINE_ART: Array<[RegExp, IllustrationKind]> = [
  [/usin|machin|تشغيل/i, 'mill'], [/assembl|تجميع/i, 'assembly'], [/therm|heat|حرار/i, 'furnace'], [/rev[êe]t|coat|طلاء/i, 'coating'],
];
const lineArt = (name: string, i: number): IllustrationKind =>
  LINE_ART.find(([re]) => re.test(name))?.[1] ?? (['mill', 'assembly', 'furnace', 'coating'] as const)[i % 4]!;

export function CreateInspectionPage() {
  const { t } = useI18n();
  const shiftLabel = useShiftLabel();
  const f = useFormat();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { online } = useNetwork();
  const [params] = useSearchParams();
  const taskId = params.get('task');
  const task = useTask(taskId);
  const ctx = useStartContext();
  const { user } = useAuth();
  const key = useRef(newIdempotencyKey());

  const form = useForm<StartInspectionForm>({
    resolver: zodResolver(startInspectionSchema),
    defaultValues: { lineId: '', workOrder: '', lotCode: '', stage: 'FINAL', shiftId: '', station: '' },
  });
  const { register, watch, setValue, handleSubmit, formState, reset } = form;
  const v = watch();

  // Prefill from the scheduled task.
  useEffect(() => {
    if (task.data && ctx.data) {
      reset({ lineId: task.data.line.id, workOrder: task.data.workOrder, lotCode: task.data.lotCode, stage: task.data.stage, shiftId: task.data.shift.id, station: ctx.data.stations[task.data.line.id]?.[0] ?? '' });
    }
  }, [task.data, ctx.data, reset]);

  const workOrders = useMemo(() => ctx.data?.workOrders.filter((w) => w.lineId === v.lineId) ?? [], [ctx.data, v.lineId]);
  const wo = workOrders.find((w) => w.id === v.workOrder);
  const lots = useLotsForWorkOrder(v.workOrder || undefined);
  const lot = lots.data?.find((l) => l.code === v.lotCode);
  const elig = useEligibility(v.lotCode || undefined, v.stage);

  const create = useMutation({
    mutationFn: (x: StartInspectionForm) =>
      inspectionService.create(
        { taskId, lotCode: x.lotCode, stage: x.stage, planId: elig.data?.plan?.id ?? '', planVersion: elig.data?.plan?.version ?? 0, shiftId: x.shiftId, station: x.station },
        key.current,
      ),
    onSuccess: ({ id }) => {
      void qc.invalidateQueries({ queryKey: ['inspections'] });
      nav(`/inspections/${id}/sampling`);
    },
  });

  const err = (name: keyof StartInspectionForm) => (formState.errors[name] ? t('common.validation.required') : undefined);
  const change = (name: keyof StartInspectionForm, value: string, clear: Array<keyof StartInspectionForm>) => {
    setValue(name, value as never, { shouldValidate: formState.isSubmitted });
    clear.forEach((c) => setValue(c, '' as never));
  };
  const blocked = !online || (elig.data && !elig.data.eligible) || !elig.data?.plan;

  if (ctx.isError) return <ApiErrorState error={ctx.error} onRetry={() => void ctx.refetch()} />;

  const plan = elig.data?.plan ?? null;
  const lineName = (n: string) => n.split(' · ');
  const helpEnd = !v.lotCode
    ? t('ui.f4.st.selElig')
    : !online
      ? t('inspections.start.offlineTitle')
      : elig.data && !elig.data.eligible
        ? t(`inspections.start.reasons.${elig.data.reason ?? 'NO_APPROVED_PLAN'}`)
        : t('inspections.start.submitHelp');

  return (
    <>
      <PageHeader
        crumbsLabel={t('shell.breadcrumbs')}
        crumbs={[{ label: t('ui.p.nav_insp'), to: '/inspections' }, { label: t('ui.p.sub_newinsp') }]}
        code="F4.1"
        eyebrow={t('ui.p.i_eyebrow')}
        title={t('ui.p.i_start_t')}
        title2={t('ui.f4.st.t2')}
        lead={t('ui.f4.st.lede')}
        meta={<MockDataPill />}
      />
      <InspectionStepper current="context" />
      {taskId && (
        <Callout tone="info" icon="cal" title={`${t('ui.f4.st.fromTask')} · ${taskId}`} style={{ marginBottom: 12 }}>
          {task.data ? `${t('ui.f4.st.fromTaskB')} ${t('inspections.start.fromTaskBody', { due: f.dateTime(task.data.dueAt) })}` : <Skeleton height={14} width={200} />}
        </Callout>
      )}
      {!online && (
        <Callout tone="warn" title={t('inspections.start.offlineTitle')} style={{ marginBottom: 12 }}>
          {t('inspections.start.offlineBody')}
        </Callout>
      )}

      <form className="dform shop" onSubmit={handleSubmit((x) => create.mutate(x))} noValidate>
        <section className="fsec">
          <div className="fsec-h">
            <span className="sn">01</span>
            <h3>{t('ui.p.i_ctx')}</h3>
            <p />
          </div>
          <div className="fsec-b">
            <div className="f s3">
              <span className="fl">{t('ui.p.f_site')}</span>
              <div className="locked">
                <Icon name="lock" />
                <b>{user?.site.name ?? '—'}</b>
              </div>
              <span className="help">{t('ui.f4.st.assign')}</span>
            </div>
            <Field className="s3" label={t('ui.p.f_shift')} required error={err('shiftId')} requiredLabel={t('common.validation.requiredMark')}>
              {({ id, describedBy, invalid }) => (
                <Select id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} {...register('shiftId')}>
                  <option value="">{t('common.select')}</option>
                  {ctx.data?.shifts.map((x) => <option key={x.id} value={x.id}>{shiftLabel(x.name)}</option>)}
                </Select>
              )}
            </Field>
            <div className={`f s6${formState.errors.lineId ? ' err' : ''}`}>
              <span className="fl" id="line-l">
                {t('ui.p.f_line')} <span className="req">*</span>
              </span>
              {ctx.isPending ? (
                <Skeleton height={58} />
              ) : (
                <div className="tiles" role="radiogroup" aria-labelledby="line-l" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))' }}>
                  {ctx.data?.lines.map((l, li) => {
                    const [a, b] = lineName(l.name);
                    const n = ctx.data?.workOrders.filter((w) => w.lineId === l.id).length ?? 0;
                    return (
                      <button key={l.id} type="button" role="radio" aria-checked={v.lineId === l.id} className={`tile art${v.lineId === l.id ? ' on' : ''}`} onClick={() => change('lineId', l.id, ['workOrder', 'lotCode', 'station'])}>
                        <Illustration kind={lineArt(l.name, li)} />
                        <span>
                          <b>{a}</b>
                          <small>{b ? `${b} · ` : ''}{t('ui.f4.st.wos', { n })}</small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              {err('lineId') && <span className="emsg" role="alert"><Icon name="alert" /> {err('lineId')}</span>}
            </div>
            <Field className="s3" label={t('ui.p.i_wo')} required error={err('workOrder')} help={`${t('ui.f4.st.filtered')} · ${workOrders.length}`}>
              {({ id, describedBy, invalid }) => (
                <Select id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} disabled={!v.lineId} {...register('workOrder')} onChange={(e) => change('workOrder', e.target.value, ['lotCode'])}>
                  <option value="">{t('common.select')}</option>
                  {workOrders.map((w) => <option key={w.id} value={w.id}>{w.id} · {w.product.name} · {f.number(w.quantity)}</option>)}
                </Select>
              )}
            </Field>
            <div className="f s3">
              <span className="fl">{t('ui.p.f_product')}</span>
              <div className="locked">
                <Icon name="lock" />
                <b>{wo ? wo.product.name : '—'}</b> <span className="id muted">{wo?.product.id ?? ''}</span>
              </div>
              <span className="help">{t('ui.f4.st.byWo')}</span>
            </div>
            <Field className="s3" label={t('ui.p.col_lot')} required error={err('lotCode')} help={t('ui.f4.st.lotsHelp')}>
              {({ id, describedBy, invalid }) => (
                <Select id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} disabled={!v.workOrder || lots.isPending} {...register('lotCode')} value={v.lotCode}>
                  <option value="">{lots.isFetching ? t('states.loading') : t('ui.f4.st.selLot')}</option>
                  {lots.data?.map((l) => <option key={l.code} value={l.code}>{l.code} · {f.number(l.quantity)} · {t(`enums.lotStatus.${l.status}`)}</option>)}
                </Select>
              )}
            </Field>
            <div className="f s3">
              <span className="fl" id="stage-l">
                {t('ui.p.i_stage')} <span className="req">*</span>
              </span>
              <div className="seg lg" role="group" aria-labelledby="stage-l" style={{ width: '100%' }}>
                {(ctx.data?.stages ?? []).map((x) => (
                  <button key={x} type="button" style={{ flex: 1 }} className={v.stage === x ? 'on' : undefined} aria-pressed={v.stage === x} onClick={() => change('stage', x, [])}>
                    {t(`enums.stage.${x}`)}
                  </button>
                ))}
              </div>
            </div>
            <Field className="s3" label={t('inspections.start.station')} required error={err('station')} help={t('inspections.start.stationHelp')}>
              {({ id, describedBy, invalid }) => (
                <Select id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} disabled={!v.lineId} {...register('station')}>
                  <option value="">{t('common.select')}</option>
                  {(ctx.data?.stations[v.lineId] ?? []).map((x) => <option key={x} value={x}>{x}</option>)}
                </Select>
              )}
            </Field>
            <div className="s3" aria-hidden />
            {v.lotCode && elig.isError && (
              <div className="s6">
                <ApiErrorState error={elig.error} onRetry={() => void elig.refetch()} compact />
              </div>
            )}
            {v.lotCode && elig.data && !elig.data.eligible && <EligibilityAlert e={elig.data} lotCode={v.lotCode} />}
            {lot && wo && (
              <div className="s6 card" style={{ boxShadow: 'none' }}>
                <div className="card-h" style={{ padding: '12px 16px' }}>
                  <h3 style={{ margin: 0, fontSize: 14 }}>
                    {t('ui.f4.st.lotRec')} · <RecordId>{lot.code}</RecordId>
                  </h3>
                  <span className="sp" />
                  <LotStatusTag status={lot.status} />
                </div>
                <div className="card-b" style={{ padding: '12px 16px' }}>
                  <dl className="kv" style={{ gridTemplateColumns: 'auto 1fr auto 1fr' }}>
                    <dt>{t('ui.f4.st.lotQty')}</dt>
                    <dd className="num">{f.number(lot.quantity)} {t('ui.p.i_units')}</dd>
                    <dt>{t('ui.f4.st.woQty')}</dt>
                    <dd className="num">{f.number(wo.quantity)}</dd>
                    <dt>{t('ui.f4.st.prodDate')}</dt>
                    <dd className="mono">{lot.producedAt ? f.dateTime(lot.producedAt) : '—'}</dd>
                    <dt>{t('ui.p.i_wo')}</dt>
                    <dd><RecordId>{wo.id}</RecordId> <ServerTag label="ERP" /></dd>
                  </dl>
                </div>
              </div>
            )}
          </div>
        </section>

        <aside className="summ card" aria-live="polite">
          <div className="summ-h">
            <span className="lbl">{t('ui.p.i_proposed')}</span>
            {!v.lotCode || elig.isPending ? (
              <div className="ref pend">{!v.lotCode ? t('inspections.start.pickLot') : <Skeleton height={18} width={160} />}</div>
            ) : plan ? (
              <>
                <div className="ref">{plan.id}</div>
                <div style={{ position: 'relative', zIndex: 1, marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <span className="b ok"><Icon name="checkc" />{t('ui.p.i_approved')}</span>
                  <span className="b neu vbadge">{t('ui.p.i_version')} {plan.version}</span>
                </div>
              </>
            ) : (
              <div className="ref pend">{t('ui.f4.st.noPlan')}</div>
            )}
          </div>
          <div className="summ-b">
            {plan && wo ? (
              <>
                <dl className="kv">
                  <dt>{t('ui.p.col_product')}</dt>
                  <dd>{wo.product.name}</dd>
                  <dt>{t('ui.p.i_stage')}</dt>
                  <dd>{t(`enums.stage.${v.stage}`)}</dd>
                  <dt>{t('ui.p.col_lot')}</dt>
                  <dd>{lot ? <RecordId>{lot.code}</RecordId> : '—'}</dd>
                  <dt>{t('ui.p.i_qty')}</dt>
                  <dd className="num">{lot ? `${f.number(lot.quantity)} ${t('ui.p.i_units')}` : '—'}</dd>
                  <dt>{t('ui.f4.st.apBy')}</dt>
                  <dd>{plan.approvedBy} · {f.date(plan.approvedAt)}</dd>
                  <dt>{t('ui.p.col_inspector')}</dt>
                  <dd>{user?.name ?? '—'}</dd>
                  <dt>{t('inspections.sampling.aql')}</dt>
                  <dd className="num">{plan.aql ? `${plan.aql} · ${t('inspections.sampling.level')} ${plan.inspectionLevel}` : '—'}</dd>
                  <dt>{t('ui.f4.st.planCopy')}</dt>
                  <dd>
                    <span style={{ color: online ? 'var(--ok)' : 'var(--warn)' }}>
                      <Icon name="db" size={14} /> {online ? t('ui.f4.st.cur') : t('ui.f4.st.cached')}
                    </span>
                  </dd>
                </dl>
                <hr className="r" style={{ margin: '4px 0' }} />
                <span className="lbl">{t('ui.p.i_chars')}</span>
                <p className="num" style={{ margin: 0, font: '600 22px var(--f-mono)' }}>{plan.characteristicsCount}</p>
              </>
            ) : v.lotCode && elig.data && !plan ? (
              <Callout tone="warn" title={t('ui.f4.st.noPlanT')}>{t('ui.f4.st.noPlanB')}</Callout>
            ) : (
              <p className="help" style={{ margin: 0 }}>{t('inspections.start.pickLot')}</p>
            )}
            {create.isError && (
              <Callout tone="bad" role="alert" title={t('inspections.start.createFailed')}>
                {isApiError(create.error) && create.error.code === 'duplicate_inspection' ? (
                  <>
                    {t('inspections.start.duplicate')}{' '}
                    <Link to={`/inspections/${String(create.error.details.inspectionId)}/execute`}>{String(create.error.details.inspectionId)}</Link>
                  </>
                ) : (
                  t('states.error.body')
                )}
              </Callout>
            )}
            <Button type="submit" variant="brand" size="lg" arrow block loading={create.isPending} disabled={!!blocked}>
              {t('ui.p.i_continue')}
            </Button>
            <span className="help" style={{ textAlign: 'center' }}>{blocked ? helpEnd : `${t('ui.f4.st.creates')} · ${t('ui.f4.st.refSrv')}`}</span>
          </div>
        </aside>
      </form>
    </>
  );
}

function EligibilityAlert({ e, lotCode }: { e: Eligibility; lotCode: string }) {
  const { t } = useI18n();
  const tone = e.reason === 'LOT_HELD' || e.reason === 'LOT_CLOSED' ? 'bad' : 'warn';
  return (
    <div className="s6">
      <Callout
        tone={tone}
        role="alert"
        title={t('ui.f4.st.cannot')}
        action={
          e.reason === 'IN_PROGRESS' && e.relatedInspectionId ? (
            <ButtonLink size="sm" variant="secondary" to={`/inspections/${e.relatedInspectionId}/execute`}>{t('inspections.schedule.resume')} {e.relatedInspectionId}</ButtonLink>
          ) : e.reason === 'ALREADY_INSPECTED' && e.relatedInspectionId ? (
            <ButtonLink size="sm" variant="secondary" to={`/inspections/${e.relatedInspectionId}`}>{t('inspections.start.viewInspection')}</ButtonLink>
          ) : e.reason === 'LOT_HELD' ? (
            <ButtonLink size="sm" variant="secondary" to={`/lots/${lotCode}`}>{t('inspections.start.openHold')}</ButtonLink>
          ) : undefined
        }
      >
        {t(`inspections.start.reasons.${e.reason ?? 'NO_APPROVED_PLAN'}`)}
      </Callout>
    </div>
  );
}
