import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useBlocker, useNavigate, useSearchParams } from 'react-router';
import {
  Button, Callout, ConfirmDialog, Field, Input, Modal, NumberStepper, PageHeader, RadioCards, Icon, Select, Tag, Textarea,
} from '@/design-system';
import { ApiErrorState, IntegrationQuestion, Measure, MockDataPill, PageSkeleton, RecordId, SeverityBadge } from '@/components';
import { useI18n, type MessageKey } from '@/i18n';
import { isApiError } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { useNetwork } from '@/lib/offline';
import { newIdempotencyKey } from '@/lib/utils/id';
import type { Severity } from '@/types/domain';
import { PhotoUploader } from '../components/PhotoUploader';
import { ZoneMap } from '../components/ZoneMap';
import { useCreateDefect, useDefectCatalogue, useDefectInspectionContext } from '../hooks/useDefectQueries';
import { usePhotoUploads } from '../hooks/usePhotoUploads';
import { makeDefectReportSchema, nowLocalInput, type DefectReportForm } from '../schemas/defectSchemas';
import type { CreateDefectPayload, DefectCatalogue, DefectInspectionContext } from '../types';

type Origin = 'inherited' | 'default' | 'entered';
type FieldName = keyof DefectReportForm;

const EMPTY: DefectReportForm = {
  source: 'ROUTINE_OPERATION', lotCode: '', lineId: '', station: '', shiftId: '', detectedAt: nowLocalInput(), code: '', title: '', description: '',
  suggestedCategoryId: '', severity: undefined as unknown as Severity, quantity: 1, locationZoneId: '',
};

const SEV_ICON: Record<Severity, ReactElement> = {
  CRITICAL: <Icon name="octa" size={20} />,
  MAJOR: <Icon name="tri" size={20} />,
  MINOR: <Icon name="minorc" size={20} />,
};

/**
 * F5.1 — Report a defect. Two entry points:
 *  · from a failed inspection result (?inspection=&unit=&characteristic=) — context inherited, read-only;
 *  · routine operation — the reporter enters where and when.
 * The server assigns the reference, status, and any lot hold. Nothing is decided here.
 */
export function DefectReportPage() {
  const [sp] = useSearchParams();
  const inspection = sp.get('inspection');
  const unit = sp.get('unit') ? Number(sp.get('unit')) : null;
  const characteristic = sp.get('characteristic');
  const fromInspection = !!(inspection && unit && characteristic);
  const cat = useDefectCatalogue();
  const ctx = useDefectInspectionContext(inspection, unit, characteristic);

  if (cat.isPending || (fromInspection && ctx.isPending)) return <PageSkeleton rows={8} />;
  if (cat.isError) return <ApiErrorState error={cat.error} onRetry={() => void cat.refetch()} backTo="/defects" />;
  if (fromInspection && ctx.isError) return <ApiErrorState error={ctx.error} onRetry={() => void ctx.refetch()} backTo={`/inspections/${inspection}/execute`} />;
  return <ReportForm catalogue={cat.data} context={fromInspection ? ctx.data ?? null : null} />;
}

function ReportForm({ catalogue, context }: { catalogue: DefectCatalogue; context: DefectInspectionContext | null }) {
  const { t, tDynamic } = useI18n();
  const f = useFormat();
  const nav = useNavigate();
  const { online } = useNetwork();
  const [key] = useState(newIdempotencyKey);
  const [review, setReview] = useState(false);
  const [done, setDone] = useState(false);
  const photos = usePhotoUploads(catalogue.policy);
  const schema = useMemo(() => makeDefectReportSchema(catalogue.policy), [catalogue.policy]);

  const proposed = context?.proposedCode ? catalogue.codes.find((c) => c.code === context.proposedCode) : undefined;
  const initial: DefectReportForm = context
    ? {
        ...EMPTY,
        source: 'INSPECTION',
        lotCode: context.lotCode,
        lineId: context.line.id,
        station: context.station,
        shiftId: context.shift.id,
        detectedAt: nowLocalInput(new Date(context.detectedAt)),
        code: proposed?.code ?? '',
        title: proposed?.title ?? '',
        suggestedCategoryId: proposed?.categoryId ?? '',
        severity: proposed?.defaultSeverity ?? EMPTY.severity,
      }
    : EMPTY;

  const [origin, setOrigin] = useState<Partial<Record<FieldName, Origin>>>(() =>
    context
      ? { lotCode: 'inherited', lineId: 'inherited', station: 'inherited', shiftId: 'inherited', detectedAt: 'inherited', quantity: 'default', ...(proposed ? { code: 'default', title: 'default', suggestedCategoryId: 'default', severity: 'default' } : {}) }
      : { detectedAt: 'default', quantity: 'default' },
  );

  const form = useForm<DefectReportForm>({ resolver: zodResolver(schema), defaultValues: initial, mode: 'onTouched' });
  const { register, control, handleSubmit, setValue, setError, formState } = form;
  const v = useWatch({ control });
  const create = useCreateDefect((p) => `${p.code} · ${p.title}${p.lotCode ? ` · ${p.lotCode}` : ''}`);
  const dirty = formState.isDirty || photos.items.length > 0;

  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !done && currentLocation.pathname !== nextLocation.pathname);

  const entered = (n: FieldName) => setOrigin((o) => ({ ...o, [n]: 'entered' }));
  const err = (n: FieldName) => {
    const m = formState.errors[n]?.message;
    return m ? tDynamic(`defects.errors.${m}`, t('common.validation.required'), { mb: catalogue.policy.maxPhotoMb }) : undefined;
  };
  const originTag = (n: FieldName) => {
    const o = origin[n] ?? 'entered';
    return <span className="origin" data-origin={o}>{t(`defects.origin.${o}`)}</span>;
  };

  const selectCode = (code: string) => {
    const c = catalogue.codes.find((x) => x.code === code);
    setValue('code', code, { shouldDirty: true, shouldValidate: formState.isSubmitted });
    if (!c) return;
    // Code defaults only fill fields the reporter has not touched.
    const fill = (n: 'title' | 'suggestedCategoryId', val: string) => {
      if (origin[n] !== 'entered') {
        setValue(n, val, { shouldDirty: true });
        setOrigin((o) => ({ ...o, [n]: 'default' }));
      }
    };
    fill('title', c.title);
    fill('suggestedCategoryId', c.categoryId);
    if (origin.severity !== 'entered') {
      setValue('severity', c.defaultSeverity, { shouldDirty: true });
      setOrigin((o) => ({ ...o, severity: 'default' }));
    }
    entered('code');
  };

  const codes = context ? catalogue.codes.filter((c) => c.characteristicIds.includes(context.characteristic.id)) : [];
  const otherCodes = catalogue.codes.filter((c) => !codes.includes(c));
  const stations = v.lineId ? catalogue.stations[v.lineId] ?? [] : [];
  const lineName = catalogue.lines.find((l) => l.id === v.lineId)?.name ?? '—';
  const shiftName = catalogue.shifts.find((l) => l.id === v.shiftId)?.name ?? '—';
  const catName = catalogue.categories.find((l) => l.id === v.suggestedCategoryId)?.name;
  const zoneName = catalogue.partZones.find((z) => z.id === v.locationZoneId)?.name;
  const willHold = v.severity === 'CRITICAL' && !!v.lotCode && catalogue.policy.criticalAutoHold;
  const localPhotos = photos.items.filter((p) => p.status === 'local').length;

  const toPayload = (d: DefectReportForm): CreateDefectPayload => ({
    source: d.source,
    inspectionId: context?.inspectionId ?? null,
    unit: context?.unit ?? null,
    characteristicId: context?.characteristic.id ?? null,
    lotCode: d.lotCode.trim() || null,
    lineId: d.lineId,
    station: d.station,
    shiftId: d.shiftId,
    detectedAt: new Date(d.detectedAt).toISOString(),
    code: d.code,
    title: d.title.trim(),
    description: d.description.trim(),
    suggestedCategoryId: d.suggestedCategoryId || null,
    severity: d.severity,
    quantity: d.quantity,
    locationZoneId: d.locationZoneId || null,
    attachmentIds: photos.attachmentIds,
  });

  const submit = handleSubmit(() => setReview(true));

  const confirm = () => {
    const payload = toPayload(form.getValues());
    create.mutate(
      { payload, key },
      {
        onSuccess: (o) => {
          setDone(true);
          setReview(false);
          // navigate on next tick so the blocker sees `done`
          queueMicrotask(() =>
            o.kind === 'created'
              ? nav(`/defects/submitted/${o.result.reference}`, { state: { result: o.result, lotCode: payload.lotCode, photos: payload.attachmentIds.length } })
              : nav(`/defects/submitted/${o.key}?queued=1`),
          );
        },
        onError: (e) => {
          if (isApiError(e) && e.kind === 'validation') {
            setReview(false);
            Object.entries(e.fieldErrors).forEach(([field, codes]) => {
              if (field in EMPTY) setError(field as FieldName, { message: codes[0] ?? 'required' });
            });
          }
        },
      },
    );
  };

  useEffect(() => {
    if (blocker.state === 'blocked' && (done || !dirty)) blocker.proceed();
  }, [blocker, done, dirty]);

  const reviewRows: Array<{ label: string; value: ReactNode; n?: FieldName }> = [
    { label: t('defects.report.f.source'), value: t(`enums.source.${v.source ?? 'ROUTINE_OPERATION'}`) },
    ...(context ? [{ label: t('defects.report.f.inspection'), value: `${context.inspectionId} · ${t('defects.report.unitN', { n: context.unit })} · ${context.characteristic.code}` }] : []),
    { label: t('defects.report.f.lot'), value: v.lotCode || '—', n: 'lotCode' },
    { label: t('common.filters.line'), value: lineName, n: 'lineId' },
    { label: t('defects.report.f.station'), value: v.station || '—', n: 'station' },
    { label: t('common.filters.shift'), value: shiftName, n: 'shiftId' },
    { label: t('defects.report.f.detectedAt'), value: v.detectedAt ? f.dateTimeFull(new Date(v.detectedAt).toISOString()) : '—', n: 'detectedAt' },
    { label: t('defects.report.f.code'), value: v.code || '—', n: 'code' },
    { label: t('defects.report.f.title'), value: v.title || '—', n: 'title' },
    { label: t('defects.report.f.category'), value: catName ?? '—', n: 'suggestedCategoryId' },
    { label: t('defects.report.f.severity'), value: v.severity ? <SeverityBadge severity={v.severity} /> : '—', n: 'severity' },
    { label: t('defects.report.f.quantity'), value: f.number(v.quantity ?? 0), n: 'quantity' },
    { label: t('defects.report.f.zone'), value: zoneName ?? '—', n: 'locationZoneId' },
    { label: t('defects.report.f.photos'), value: t('defects.report.photosSummary', { up: photos.attachmentIds.length, local: localPhotos }) },
  ];

  const submitBlocked = photos.busy ? 'defects.report.blockUploading' : photos.hasFailed ? 'defects.report.blockFailed' : null;

  return (
    <>
      <PageHeader
        crumbs={[
          { label: t('ui.p.nav_def'), to: '/defects' },
          ...(context ? [{ label: context.inspectionId, to: `/inspections/${context.inspectionId}/execute` }] : []),
          { label: t('defects.report.crumb') },
        ]}
        code="F5.1"
        eyebrow={context ? t('defects.report.eyebrowInspection') : t('defects.report.eyebrowRoutine')}
        title={t('defects.report.title')}
        title2={t('defects.report.title2')}
        lead={context ? t('defects.report.leadInspection') : t('defects.report.leadRoutine')}
        meta={<MockDataPill />}
      />
      {!online && (
        <Callout tone="warn" role="status" title={t('defects.report.offlineTitle')}>
          {t('defects.report.offlineBody')}
        </Callout>
      )}
      <form className="dform" onSubmit={(e) => void submit(e)} noValidate aria-label={t('defects.report.title')}>
        <div className="grid" style={{ gap: 16 }}>
          {/* 00 — context */}
          <FSec no="00" title={t('defects.report.s.context')} aside={context ? <Tag tone="info">{t('defects.report.inherited')}</Tag> : undefined}>
            {context ? (
              <div className="grid" style={{ gap: 'var(--sp-3)' }}>
                <div className="ctxbar">
                  <div><span className="lbl">{t('defects.report.f.inspection')}</span><span className="v"><RecordId to={`/inspections/${context.inspectionId}`}>{context.inspectionId}</RecordId></span></div>
                  <div><span className="lbl">{t('defects.report.f.unit')}</span><span className="v">{String(context.unit).padStart(2, '0')}</span></div>
                  <div><span className="lbl">{t('defects.report.f.characteristic')}</span><span className="v">{context.characteristic.code} · {context.characteristic.name}</span></div>
                  <div className="ci fail">
                    <span className="lbl">{t('defects.report.f.result')}</span>
                    <span className="v">
                      {context.value != null ? <Measure>{`${f.measure(context.value, context.characteristic.decimals)} ${context.characteristic.unit ?? ''}`}</Measure> : t(`enums.result.${context.attribute ?? 'FAIL'}`)}
                    </span>
                    {context.characteristic.lsl != null && context.characteristic.usl != null && (
                      <span className="muted">{t('defects.report.limits', { lsl: f.measure(context.characteristic.lsl, context.characteristic.decimals), usl: f.measure(context.characteristic.usl, context.characteristic.decimals) })}</span>
                    )}
                  </div>
                  <div><span className="lbl">{t('defects.report.f.lot')}</span><span className="v"><RecordId to={`/lots/${context.lotCode}`}>{context.lotCode}</RecordId></span></div>
                </div>
                <div className="ctxbar">
                  <div><span className="lbl">{t('defects.report.f.product')}</span><span className="v">{context.product.name}</span></div>
                  <div><span className="lbl">{t('common.filters.line')}</span><span className="v">{context.line.name}</span></div>
                  <div><span className="lbl">{t('defects.report.f.station')}</span><span className="v">{context.station}</span></div>
                  <div><span className="lbl">{t('common.filters.shift')}</span><span className="v">{context.shift.name}</span></div>
                  <div><span className="lbl">{t('defects.report.f.detectedAt')}</span><span className="v">{f.dateTime(context.detectedAt)}</span></div>
                </div>
                <p className="muted">{t('defects.report.inheritedHelp')}</p>
              </div>
            ) : (
              <div className="g2">
                <Field label={t('common.filters.line')} required error={err('lineId')} requiredLabel={t('common.validation.requiredMark')}>
                  {(ids) => (
                    <Select
                      id={ids.id}
                      aria-describedby={ids.describedBy}
                      aria-invalid={ids.invalid || undefined}
                      {...register('lineId', { onChange: () => { entered('lineId'); setValue('station', ''); } })}
                    >
                      <option value="">{t('common.select')}</option>
                      {catalogue.lines.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                    </Select>
                  )}
                </Field>
                <Field label={t('defects.report.f.station')} required error={err('station')} requiredLabel={t('common.validation.requiredMark')} help={!v.lineId ? t('defects.report.stationHelp') : undefined}>
                  {(ids) => (
                    <Select id={ids.id} aria-describedby={ids.describedBy} aria-invalid={ids.invalid || undefined} disabled={!v.lineId} {...register('station', { onChange: () => entered('station') })}>
                      <option value="">{t('common.select')}</option>
                      {stations.map((x) => <option key={x} value={x}>{x}</option>)}
                    </Select>
                  )}
                </Field>
                <Field label={t('common.filters.shift')} required error={err('shiftId')} requiredLabel={t('common.validation.requiredMark')}>
                  {(ids) => (
                    <Select id={ids.id} aria-describedby={ids.describedBy} aria-invalid={ids.invalid || undefined} {...register('shiftId', { onChange: () => entered('shiftId') })}>
                      <option value="">{t('common.select')}</option>
                      {catalogue.shifts.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                    </Select>
                  )}
                </Field>
                <Field label={t('defects.report.f.detectedAt')} required error={err('detectedAt')} requiredLabel={t('common.validation.requiredMark')} help={catalogue.policy.futureDetectionAllowed ? undefined : t('defects.report.detectedHelp')}>
                  {(ids) => (
                    <Input
                      id={ids.id}
                      type="datetime-local"
                      mono
                      max={catalogue.policy.futureDetectionAllowed ? undefined : nowLocalInput()}
                      aria-describedby={ids.describedBy}
                      aria-invalid={ids.invalid || undefined}
                      {...register('detectedAt', { onChange: () => entered('detectedAt') })}
                    />
                  )}
                </Field>
                <Field label={t('defects.report.f.lot')} optionalLabel={t('defects.report.optional')} error={err('lotCode')} help={t('defects.report.lotHelp')} className="span2">
                  {(ids) => (
                    <Input id={ids.id} mono placeholder="LOT-24-0000" autoComplete="off" aria-describedby={ids.describedBy} aria-invalid={ids.invalid || undefined} {...register('lotCode', { onChange: () => entered('lotCode') })} />
                  )}
                </Field>
              </div>
            )}
          </FSec>

          {/* 01 — what */}
          <FSec no="01" title={t('defects.report.s.what')}>
            <div className="g2">
              <Field label={<>{t('defects.report.f.code')} {originTag('code')}</>} required error={err('code')} requiredLabel={t('common.validation.requiredMark')} help={context && proposed ? t('defects.report.codeProposed', { code: proposed.code }) : undefined}>
                {(ids) => (
                  <Select id={ids.id} aria-describedby={ids.describedBy} aria-invalid={ids.invalid || undefined} value={v.code ?? ''} onChange={(e) => selectCode(e.target.value)}>
                    <option value="">{t('common.select')}</option>
                    {codes.length > 0 && (
                      <optgroup label={t('defects.report.codesForCharacteristic')}>
                        {codes.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.title}</option>)}
                      </optgroup>
                    )}
                    <optgroup label={codes.length ? t('defects.report.codesOther') : t('defects.report.codesAll')}>
                      {otherCodes.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.title}</option>)}
                    </optgroup>
                  </Select>
                )}
              </Field>
              <Field label={<>{t('defects.report.f.category')} {originTag('suggestedCategoryId')}</>} optionalLabel={t('defects.report.optional')} help={t('defects.report.categoryHelp')}>
                {(ids) => (
                  <Select id={ids.id} aria-describedby={ids.describedBy} {...register('suggestedCategoryId', { onChange: () => entered('suggestedCategoryId') })}>
                    <option value="">{t('defects.report.categoryUnknown')}</option>
                    {catalogue.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                )}
              </Field>
              <Field label={<>{t('defects.report.f.title')} {originTag('title')}</>} required error={err('title')} requiredLabel={t('common.validation.requiredMark')} className="span2">
                {(ids) => <Input id={ids.id} maxLength={120} aria-describedby={ids.describedBy} aria-invalid={ids.invalid || undefined} {...register('title', { onChange: () => entered('title') })} />}
              </Field>
              <Field
                label={t('defects.report.f.description')}
                optionalLabel={t('defects.report.optional')}
                error={err('description')}
                help={t('defects.report.descriptionHelp', { n: (v.description ?? '').length })}
                className="span2"
              >
                {(ids) => <Textarea id={ids.id} rows={4} maxLength={1000} aria-describedby={ids.describedBy} aria-invalid={ids.invalid || undefined} {...register('description')} />}
              </Field>
            </div>
          </FSec>

          {/* 02 — severity and quantity */}
          <FSec no="02" title={t('defects.report.s.severity')} aside={originTag('severity')}>
            <div className="grid" style={{ gap: 'var(--sp-4)' }}>
              <Controller
                control={control}
                name="severity"
                render={({ field, fieldState }) => (
                  <div className="grid" style={{ gap: 'var(--sp-2)' }}>
                    <RadioCards<Severity>
                      label={t('defects.report.f.severity')}
                      value={field.value}
                      invalid={!!fieldState.error}
                      onChange={(x) => { field.onChange(x); entered('severity'); }}
                      options={(['CRITICAL', 'MAJOR', 'MINOR'] as const).map((x) => ({
                        value: x,
                        icon: SEV_ICON[x],
                        title: t(`enums.severity.${x}`),
                        description: t(`defects.report.sevHelp.${x}`),
                      }))}
                    />
                    {fieldState.error && <p role="alert" style={{ color: 'var(--c-bad)', fontSize: 'var(--fs-sm)' }}>{err('severity')}</p>}
                  </div>
                )}
              />
              {willHold && (
                <Callout tone="bad" role="status" title={t('defects.report.holdTitle', { lot: v.lotCode ?? '' })}>
                  {t('defects.report.holdBody')}
                </Callout>
              )}
              <Field label={<>{t('defects.report.f.quantity')} {originTag('quantity')}</>} required error={err('quantity')} requiredLabel={t('common.validation.requiredMark')} help={t('defects.report.quantityHelp')}>
                {(ids) => (
                  <Controller
                    control={control}
                    name="quantity"
                    render={({ field }) => (
                      <NumberStepper
                        id={ids.id}
                        describedBy={ids.describedBy}
                        invalid={ids.invalid}
                        value={field.value}
                        min={1}
                        max={99999}
                        onChange={(n) => { field.onChange(n); entered('quantity'); }}
                        decreaseLabel={t('defects.report.qtyDec')}
                        increaseLabel={t('defects.report.qtyInc')}
                      />
                    )}
                  />
                )}
              </Field>
            </div>
          </FSec>

          {/* 03 — location on part */}
          <FSec no="03" title={t('defects.report.s.location')} aside={<span className="muted">{t('defects.report.optional')}</span>}>
            <ZoneMap zones={catalogue.partZones} value={v.locationZoneId ?? ''} label={t('defects.report.f.zone')} onChange={(z) => { setValue('locationZoneId', z, { shouldDirty: true }); entered('locationZoneId'); }} />
          </FSec>

          {/* 04 — evidence */}
          <FSec no="04" title={t('defects.report.s.evidence')} aside={<span className="muted">{t('defects.report.optional')}</span>}>
            {context?.characteristic.photoOnFail && photos.items.length === 0 && (
              <Callout tone="info">{t('defects.report.photoExpected')}</Callout>
            )}
            <PhotoUploader items={photos.items} max={catalogue.policy.maxPhotos} maxMb={catalogue.policy.maxPhotoMb} onAdd={photos.add} onRemove={photos.remove} onRetry={photos.retry} />
            {localPhotos > 0 && <IntegrationQuestion kind="contract">{t('defects.report.localPhotos')}</IntegrationQuestion>}
          </FSec>
        </div>

        {/* sticky summary */}
        <aside className="summ card" aria-label={t('defects.report.summary')}>
          <div className="summ-h">
            <span className="lbl" style={{ display: 'block' }}>{t('defects.report.summary')}</span>
            <div className="ref">{v.code || '—'}</div>
            <div style={{ position: 'relative', zIndex: 1, marginTop: 6, color: '#C9C5BE', fontSize: 13.5 }}>{v.title || t('defects.report.noTitle')}</div>
          </div>
          <div className="summ-b">
            <div className="tagrow">
              {v.severity ? <SeverityBadge severity={v.severity} /> : <Tag>{t('defects.report.noSeverity')}</Tag>}
              <Tag>{t('defects.report.qtyN', { n: f.number(v.quantity ?? 0) })}</Tag>
              {willHold && <Tag hold icon={<Icon name="hold" size={12} />}>{t('common.hold')}</Tag>}
            </div>
            <div className="muted">
              {v.lotCode ? <RecordId>{v.lotCode}</RecordId> : t('defects.report.noLot')} · {lineName} · {v.station || '—'}
            </div>
            <div className="muted">{t('defects.report.photosSummary', { up: photos.attachmentIds.length, local: localPhotos })}</div>
            <div className="muted">{t('defects.report.serverAssigns')}</div>
          </div>
          <div className="summ-b">
            {submitBlocked && <Callout tone="warn" role="status">{t(submitBlocked as MessageKey)}</Callout>}
            {Object.keys(formState.errors).length > 0 && formState.isSubmitted && (
              <Callout tone="bad" role="alert">{t('defects.report.fixErrors', { n: Object.keys(formState.errors).length })}</Callout>
            )}
            <Button type="submit" variant="brand" size="lg" block arrow disabled={!!submitBlocked} icon={online ? <Icon name="check" size={18} /> : <Icon name="wifioff" size={18} />}>
              {online ? t('defects.report.reviewSubmit') : t('defects.report.reviewQueue')}
            </Button>
            <Button type="button" variant="ghost" block onClick={() => nav(context ? `/inspections/${context.inspectionId}/execute` : '/defects')}>
              {t('common.actions.cancel')}
            </Button>
          </div>
        </aside>
      </form>

      <Modal
        open={review}
        onClose={() => !create.isPending && setReview(false)}
        title={t('defects.report.reviewTitle')}
        description={online ? t('defects.report.reviewBody') : t('defects.report.reviewBodyOffline')}
        closeLabel={t('common.actions.close')}
        busy={create.isPending}
        wide
        tone={v.severity === 'CRITICAL' ? 'bad' : 'neutral'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setReview(false)} disabled={create.isPending}>{t('defects.report.backToEdit')}</Button>
            <Button variant="brand" onClick={confirm} loading={create.isPending} arrow>
              {online ? t('defects.report.submit') : t('defects.report.queue')}
            </Button>
          </>
        }
      >
        <table className="rvt">
          <caption className="visually-hidden">{t('defects.report.reviewTitle')}</caption>
          <tbody>
            {reviewRows.map((r) => (
              <tr key={r.label}>
                <th scope="row">{r.label}</th>
                <td>{r.value}</td>
                <td style={{ textAlign: 'end' }}>{r.n ? originTag(r.n) : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {willHold && <Callout tone="bad">{t('defects.report.holdBody')}</Callout>}
        {!online && localPhotos > 0 && <Callout tone="warn">{t('defects.report.localPhotos')}</Callout>}
        {create.isError && (
          <Callout tone="bad" role="alert" title={t('states.error.title')}>
            {isApiError(create.error) && create.error.kind === 'forbidden' ? t('states.denied.body') : t('defects.report.submitFailed')}
          </Callout>
        )}
      </Modal>

      <ConfirmDialog
        open={blocker.state === 'blocked' && dirty && !done}
        onClose={() => blocker.reset?.()}
        onConfirm={() => { photos.reset(); blocker.proceed?.(); }}
        title={t('defects.report.leaveTitle')}
        description={t('defects.report.leaveBody')}
        tone="warn"
        confirmLabel={t('defects.report.leave')}
        cancelLabel={t('defects.report.stay')}
        closeLabel={t('common.actions.close')}
        confirmVariant="primary"
      />
    </>
  );
}

/** Reference form section (.fsec): big number, title, short note. */
function FSec({ no, title, aside, children }: { no: string; title: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="fsec" aria-label={typeof title === 'string' ? title : undefined}>
      <div className="fsec-h">
        <span className="sn">{no}</span>
        <h3>{title}</h3>
        <p>{aside}</p>
      </div>
      <div className="fsec-b flow">{children}</div>
    </section>
  );
}
