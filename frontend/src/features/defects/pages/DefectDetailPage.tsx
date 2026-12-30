import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useParams } from 'react-router';
import {
  AttachmentTile, Icon, Breadcrumbs, Button, ButtonLink, Callout, ConfirmDialog, EmptyTile, Field, KeyValue, Modal, NumberStepper, PageHeader, Panel, RadioCards, Section,
  Select, Tabs, Tag, Textarea, TileGrid, useToast,
} from '@/design-system';
import {
  ApiErrorState, AuditTimeline, DefectStatusTag, HoldBanner, Measure, MockDataPill, OutcomeTag, PageSkeleton, PermissionDenied, RecordId,
  RecurrenceTag, SeverityBadge, SourceTag, ToleranceScale, TriageTag,
} from '@/components';
import { LotNcrs } from '@/features/ncr/components/LotNcrs';
import { useI18n } from '@/i18n';
import { isApiError } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { useNetwork } from '@/lib/offline';
import type { InspectionOutcome, Severity } from '@/types/domain';
import { PhotoUploader } from '../components/PhotoUploader';
import {
  useAddEvidence, useDefect, useDefectCatalogue, useInitiateNcr, useRejectDefect, useTriageDefect,
} from '../hooks/useDefectQueries';
import { usePhotoUploads } from '../hooks/usePhotoUploads';
import { ncrSchema, triageSchema, type NcrForm, type TriageForm } from '../schemas/defectSchemas';
import type { Attachment, DefectDetail, Recurrence } from '../types';
import { useShiftLabel } from '../shiftLabel';

type Tab = 'overview' | 'evidence' | 'triage' | 'ncr' | 'related' | 'history';
const RECURRENCE: Recurrence[] = ['NOT_ASSESSED', 'NONE', 'POSSIBLE', 'CONFIRMED'];

/** F5.3 — Defect record: what was reported, what quality decided, and what followed. */
export function DefectDetailPage() {
  const { ref = '' } = useParams();
  const q = useDefect(ref);
  if (q.isPending) return <PageSkeleton rows={8} />;
  if (q.isError) return <ApiErrorState error={q.error} onRetry={() => void q.refetch()} backTo="/defects" />;
  return <DefectRecord d={q.data} refetch={() => void q.refetch()} refetching={q.isFetching} />;
}

function ConflictNotice({ error, onReload }: { error: unknown; onReload: () => void }) {
  const { t } = useI18n();
  if (!isApiError(error)) return null;
  if (error.kind === 'conflict')
    return (
      <Callout tone="warn" role="alert" title={t('states.conflict.title')} action={<Button size="sm" icon={<Icon name="refresh" size={14} />} onClick={onReload}>{t('common.actions.reload')}</Button>}>
        {t('states.conflict.body')}
      </Callout>
    );
  if (error.kind === 'forbidden') return <Callout tone="bad" role="alert">{t('states.denied.body')}</Callout>;
  if (error.kind === 'validation') return <Callout tone="bad" role="alert">{t('defects.detail.validationFailed')}</Callout>;
  return <Callout tone="bad" role="alert" title={t('states.error.title')}>{t('states.error.body')}</Callout>;
}

function DefectRecord({ d, refetch, refetching }: { d: DefectDetail; refetch: () => void; refetching: boolean }) {
  const { t } = useI18n();
  const shiftLabel = useShiftLabel();
  const f = useFormat();
  const [tab, setTab] = useState<Tab>('overview');
  const [rejectOpen, setRejectOpen] = useState(false);
  const [ncrOpen, setNcrOpen] = useState(false);
  const reject = useRejectDefect(d.ref);
  const toast = useToast();
  const a = d.allowedActions;

  const items: Array<{ value: Tab; label: string; count?: number; countTone?: 'bad' }> = [
    { value: 'overview', label: t('defects.detail.tabs.overview') },
    { value: 'evidence', label: t('defects.detail.tabs.evidence'), count: d.evidence.length },
    { value: 'triage', label: t('defects.detail.tabs.triage'), count: d.triage === 'AWAITING' ? 1 : undefined },
    { value: 'ncr', label: t('defects.detail.tabs.ncr') },
    { value: 'related', label: t('defects.detail.tabs.related'), count: d.related.defects.length + d.related.inspections.length },
    { value: 'history', label: t('defects.detail.tabs.history'), count: d.history.length },
  ];

  return (
    <div className="grid">
      <Breadcrumbs label={t('shell.breadcrumbs')} items={[{ label: t('nav.defects'), to: '/defects' }, { label: d.ref }]} />
      <PageHeader
        code={d.ref}
        eyebrow={`${t('defects.eyebrow')} · ${d.code}`}
        title={d.title}
        meta={
          <div className="tagrow">
            <SeverityBadge severity={d.severity} size="lg" />
            <DefectStatusTag status={d.status} />
            <TriageTag triage={d.triage} />
            <SourceTag source={d.source} />
            {(d.recurrence === 'POSSIBLE' || d.recurrence === 'CONFIRMED') && <RecurrenceTag recurrence={d.recurrence} />}
            <MockDataPill />
          </div>
        }
        actions={
          <>
            {a.canTriage && d.triage === 'AWAITING' && <Button variant="primary" icon={<Icon name="layers" size={16} />} onClick={() => setTab('triage')}>{t('defects.detail.classify')}</Button>}
            {a.canReject && <Button variant="dangerOutline" icon={<Icon name="xc" size={16} />} onClick={() => setRejectOpen(true)}>{t('defects.detail.reject')}</Button>}
            {a.canInitiateNcr && <Button variant="brand" icon={<Icon name="file" size={16} />} onClick={() => setNcrOpen(true)}>{t('defects.detail.initiateNcr')}</Button>}
          </>
        }
      />
      {d.lot?.held && (
        <HoldBanner
          word={t('common.onHold')}
          sub={t('defects.detail.lotHeldSub')}
          lotCode={d.lot.code}
          detail={<ButtonLink size="sm" variant="secondary" to={`/lots/${d.lot.code}`} arrow>{t('defects.detail.openLot')}</ButtonLink>}
        />
      )}
      {d.rejection && (
        <Callout tone="info" title={t('defects.detail.rejectedTitle', { by: d.rejection.by, at: f.dateTimeFull(d.rejection.at) })}>{d.rejection.reason}</Callout>
      )}

      <div className="grid sampg" style={{ gridTemplateColumns: 'minmax(0,1fr) 340px', alignItems: 'start' }}>
        <div className="grid" style={{ minInlineSize: 0 }}>
          <Tabs label={t('defects.detail.tabsLabel')} value={tab} onChange={setTab} items={items} />
          <div role="tabpanel" aria-label={items.find((i) => i.value === tab)?.label}>
            {tab === 'overview' && <Overview d={d} />}
            {tab === 'evidence' && <Evidence d={d} />}
            {tab === 'triage' && <Triage d={d} onReload={refetch} onReject={() => setRejectOpen(true)} />}
            {tab === 'ncr' && <Ncr d={d} onInitiate={() => setNcrOpen(true)} />}
            {tab === 'related' && <Related d={d} />}
            {tab === 'history' && (
              <Section no="06" title={t('defects.detail.tabs.history')} aside={<span className="muted">{t('defects.detail.appendOnly')}</span>}>
                <AuditTimeline events={d.history} />
              </Section>
            )}
          </div>
        </div>
        <aside className="grid" style={{ position: 'sticky', top: 84 }} aria-label={t('defects.detail.factsLabel')}>
          <Panel>
            <KeyValue
              ruled
              items={[
                { label: t('defects.report.f.code'), value: <RecordId>{d.code}</RecordId> },
                { label: t('defects.report.f.quantity'), value: f.number(d.quantity) },
                { label: t('defects.filters.category'), value: d.category?.name ?? t('defects.unclassified') },
                { label: t('defects.cols.lot'), value: d.lot ? <RecordId to={`/lots/${d.lot.code}`} touch>{d.lot.code}</RecordId> : '—' },
                { label: t('defects.report.f.product'), value: d.product.name },
                { label: t('common.filters.line'), value: `${d.line.name} · ${d.station}` },
                { label: t('common.filters.shift'), value: shiftLabel(d.shift.name) },
                { label: t('defects.detail.detected'), value: f.dateTimeFull(d.detectedAt) },
                { label: t('defects.detail.reporter'), value: d.reportedBy.name },
                ...(d.ncrRef ? [{ label: t('defects.detail.ncr'), value: <RecordId to={`/ncr/${d.ncrRef}`} touch>{d.ncrRef}</RecordId> }] : []),
                { label: t('defects.detail.version'), value: <span className="ltr-id">v{d.version}</span> },
              ]}
            />
          </Panel>
          <Button variant="ghost" size="sm" icon={<Icon name="refresh" size={14} />} loading={refetching} onClick={refetch}>{t('common.actions.reload')}</Button>
        </aside>
      </div>

      <ConfirmDialog
        open={rejectOpen}
        onClose={() => { setRejectOpen(false); reject.reset(); }}
        onConfirm={(reason) =>
          reject.mutate(
            { reason, expectedVersion: d.version },
            { onSuccess: () => { setRejectOpen(false); toast.show('ok', t('defects.detail.rejectedToast', { ref: d.ref })); } },
          )
        }
        busy={reject.isPending}
        title={t('defects.detail.rejectTitle', { ref: d.ref })}
        description={t('defects.detail.rejectBody')}
        tone="bad"
        icon={<Icon name="xc" size={20} />}
        confirmLabel={t('defects.detail.reject')}
        cancelLabel={t('common.actions.cancel')}
        closeLabel={t('common.actions.close')}
        confirmVariant="danger"
        reason={{ label: t('defects.detail.rejectReason'), help: t('defects.detail.rejectReasonHelp'), requiredMessage: t('common.validation.required') }}
        error={reject.isError ? <ConflictNotice error={reject.error} onReload={refetch} /> : undefined}
      />
      <NcrDialog d={d} open={ncrOpen} onClose={() => setNcrOpen(false)} onReload={refetch} />
    </div>
  );
}

function Overview({ d }: { d: DefectDetail }) {
  const { t } = useI18n();
  const f = useFormat();
  const ic = d.inspectionContext;
  const cls = d.classification;
  const rows: Array<{ k: string; before: string; after: string | null }> = [
    { k: t('defects.report.f.severity'), before: t(`enums.severity.${d.reported.severity}`), after: cls ? t(`enums.severity.${cls.severity}`) : null },
    { k: t('defects.report.f.category'), before: d.reported.categorySuggested?.name ?? '—', after: cls ? cls.category.name : null },
    { k: t('defects.detail.processArea'), before: `${d.reported.line.name} · ${d.reported.station}`, after: cls ? cls.processArea.name : null },
    { k: t('defects.report.f.quantity'), before: f.number(d.reported.quantity), after: cls ? f.number(d.quantity) : null },
  ];
  return (
    <div className="grid">
      <Section no="01" title={t('defects.detail.description')}>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, maxWidth: '70ch' }}>{d.description || <span className="muted">{t('defects.detail.noDescription')}</span>}</p>
        {d.location && <p className="muted">{t('defects.detail.location', { zone: d.location.label })}</p>}
      </Section>
      {ic && (
        <Section no="02" title={t('defects.detail.fromInspection')} aside={<RecordId to={`/inspections/${ic.inspectionId}`} touch>{ic.inspectionId}</RecordId>}>
          <div className="grid" style={{ gap: 'var(--sp-3)' }}>
            <KeyValue
              items={[
                { label: t('defects.report.f.unit'), value: String(ic.unit).padStart(2, '0') },
                { label: t('defects.report.f.characteristic'), value: `${ic.characteristic.code} · ${ic.characteristic.name}` },
                {
                  label: t('defects.report.f.result'),
                  value: ic.value != null ? <Measure>{`${f.measure(ic.value, ic.characteristic.decimals)} ${ic.characteristic.unit ?? ''}`}</Measure> : t(`enums.result.${ic.attribute ?? 'FAIL'}`),
                },
              ]}
            />
            {ic.characteristic.lsl != null && ic.characteristic.usl != null && (
              <ToleranceScale lsl={ic.characteristic.lsl} usl={ic.characteristic.usl} nominal={ic.characteristic.nominal} value={ic.value} decimals={ic.characteristic.decimals} unit={ic.characteristic.unit} />
            )}
          </div>
        </Section>
      )}
      <Section no={ic ? '03' : '02'} title={t('defects.detail.reportedVsClassified')}>
        <div className="tbl-w">
          <table className="tb">
            <caption className="visually-hidden">{t('defects.detail.reportedVsClassified')}</caption>
            <thead>
              <tr><th scope="col">{t('defects.detail.field')}</th><th scope="col">{t('defects.detail.reported')}</th><th scope="col">{t('defects.detail.classified')}</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const changed = r.after != null && r.after !== r.before;
                return (
                  <tr key={r.k} className={changed ? 'on' : undefined}>
                    <th scope="row">{r.k}</th>
                    <td>{r.before}</td>
                    <td>{r.after ?? <span className="muted">{t('defects.detail.awaitingTriage')}</span>}{changed && <span className="visually-hidden"> ({t('defects.detail.changed')})</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {cls && <p className="muted">{t('defects.detail.classifiedBy', { by: cls.by, at: f.dateTimeFull(cls.at) })}{cls.note ? ` — “${cls.note}”` : ''}</p>}
      </Section>
    </div>
  );
}

function Evidence({ d }: { d: DefectDetail }) {
  const { t } = useI18n();
  const f = useFormat();
  const toast = useToast();
  const cat = useDefectCatalogue();
  const [open, setOpen] = useState<Attachment | null>(null);
  const [adding, setAdding] = useState(false);
  const photos = usePhotoUploads(cat.data?.policy);
  const add = useAddEvidence(d.ref);
  const max = cat.data?.policy.maxPhotos ?? 5;
  const room = Math.max(0, max - d.evidence.length);

  return (
    <Section no="02" title={t('defects.detail.tabs.evidence')} aside={<span className="muted">{t('defects.photos.count', { n: d.evidence.length, max })}</span>}>
      <div className="grid">
        <TileGrid>
          {d.evidence.map((x) => (
            <AttachmentTile
              key={x.id}
              src={x.url}
              name={x.name}
              sizeLabel={`${f.fileSize(x.size)} · ${f.dateTime(x.uploadedAt)}`}
              status="uploaded"
              onOpen={() => setOpen(x)}
              openLabel={t('defects.photos.open')}
            />
          ))}
          {d.evidence.length === 0 && <EmptyTile>{t('defects.photos.none')}</EmptyTile>}
        </TileGrid>
        {d.allowedActions.canAddEvidence && room > 0 && !adding && (
          <div><Button icon={<Icon name="image" size={16} />} onClick={() => setAdding(true)}>{t('defects.detail.addEvidence')}</Button></div>
        )}
        {adding && cat.data && (
          <Panel>
            <div className="grid" style={{ padding: 'var(--sp-4)' }}>
              <PhotoUploader items={photos.items} max={room} maxMb={cat.data.policy.maxPhotoMb} onAdd={photos.add} onRemove={photos.remove} onRetry={photos.retry} />
              {add.isError && <ConflictNotice error={add.error} onReload={() => undefined} />}
              <div className="row">
                <Button
                  variant="primary"
                  disabled={photos.attachmentIds.length === 0 || photos.busy}
                  loading={add.isPending}
                  onClick={() =>
                    add.mutate(photos.attachmentIds, {
                      onSuccess: () => {
                        toast.show('ok', t('defects.detail.evidenceAdded', { n: photos.attachmentIds.length }));
                        photos.reset();
                        setAdding(false);
                      },
                    })
                  }
                >
                  {t('defects.detail.attachN', { n: photos.attachmentIds.length })}
                </Button>
                <Button variant="ghost" onClick={() => { photos.reset(); setAdding(false); }}>{t('common.actions.cancel')}</Button>
              </div>
            </div>
          </Panel>
        )}
        <p className="help" style={{ margin: 0 }}>{t('defects.detail.evidenceKept')}</p>
      </div>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ''} description={open ? `${open.uploadedBy} · ${f.dateTimeFull(open.uploadedAt)}` : undefined} closeLabel={t('common.actions.close')} wide>
        {open && <img src={open.url} alt={t('defects.photos.alt', { name: open.name })} style={{ width: '100%', maxHeight: '70vh', objectFit: 'contain', display: 'block' }} />}
      </Modal>
    </Section>
  );
}

function Triage({ d, onReload, onReject }: { d: DefectDetail; onReload: () => void; onReject: () => void }) {
  const { t, tDynamic } = useI18n();
  const f = useFormat();
  const toast = useToast();
  const { online } = useNetwork();
  const cat = useDefectCatalogue();
  const triage = useTriageDefect(d.ref);
  const cls = d.classification;
  const form = useForm<TriageForm>({
    resolver: zodResolver(triageSchema),
    defaultValues: {
      categoryId: cls?.category.id ?? d.reported.categorySuggested?.id ?? '',
      severity: cls?.severity ?? d.reported.severity,
      processAreaId: cls?.processArea.id ?? d.line.id,
      recurrence: d.recurrence,
      note: cls?.note ?? '',
    },
  });
  const { register, control, handleSubmit, formState } = form;
  const err = (n: keyof TriageForm) => {
    const m = formState.errors[n]?.message;
    return m ? tDynamic(`defects.errors.${m}`, t('common.validation.required')) : undefined;
  };

  const onSubmit = handleSubmit((v) =>
    triage.mutate(
      { ...v, expectedVersion: d.version },
      { onSuccess: () => toast.show('ok', t('defects.detail.classifiedToast', { ref: d.ref })) },
    ),
  );

  if (!d.allowedActions.canTriage) {
    return (
      <Section no="03" title={t('defects.detail.tabs.triage')}>
        {cls ? (
          <KeyValue
            ruled
            items={[
              { label: t('defects.filters.category'), value: cls.category.name },
              { label: t('defects.report.f.severity'), value: <SeverityBadge severity={cls.severity} /> },
              { label: t('defects.detail.processArea'), value: cls.processArea.name },
              { label: t('defects.detail.recurrence'), value: <RecurrenceTag recurrence={d.recurrence} /> },
              { label: t('defects.detail.note'), value: cls.note || '—' },
              { label: t('defects.detail.by'), value: `${cls.by} · ${f.dateTimeFull(cls.at)}` },
            ]}
          />
        ) : d.status === 'REJECTED' ? (
          <Callout tone="info">{t('defects.detail.triageClosed')}</Callout>
        ) : (
          <PermissionDenied compact extra={<p className="muted">{t('defects.detail.triageWho')}</p>} />
        )}
      </Section>
    );
  }

  return (
    <Section no="03" title={cls ? t('defects.detail.reclassify') : t('defects.detail.classify')} aside={<Tag tone="info">{t('defects.detail.qmOnly')}</Tag>}>
      <form className="grid" onSubmit={(e) => void onSubmit(e)} noValidate>
        {cat.isError && <ApiErrorState compact error={cat.error} onRetry={() => void cat.refetch()} />}
        <div className="g2">
          <Field label={t('defects.filters.category')} required error={err('categoryId')} requiredLabel={t('common.validation.requiredMark')}>
            {(ids) => (
              <Select id={ids.id} aria-describedby={ids.describedBy} aria-invalid={ids.invalid || undefined} {...register('categoryId')}>
                <option value="">{t('common.select')}</option>
                {(cat.data?.categories ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            )}
          </Field>
          <Field label={t('defects.detail.processArea')} required error={err('processAreaId')} requiredLabel={t('common.validation.requiredMark')}>
            {(ids) => (
              <Select id={ids.id} aria-describedby={ids.describedBy} aria-invalid={ids.invalid || undefined} {...register('processAreaId')}>
                <option value="">{t('common.select')}</option>
                {(cat.data?.lines ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            )}
          </Field>
          <div className="span2">
            <Controller
              control={control}
              name="severity"
              render={({ field, fieldState }) => (
                <RadioCards<Severity>
                  label={t('defects.report.f.severity')}
                  value={field.value}
                  invalid={!!fieldState.error}
                  onChange={field.onChange}
                  options={(['CRITICAL', 'MAJOR', 'MINOR'] as const).map((x) => ({
                    value: x,
                    title: t(`enums.severity.${x}`),
                    meta: x === d.reported.severity ? t('defects.detail.asReported') : undefined,
                  }))}
                />
              )}
            />
          </div>
          <Field label={t('defects.detail.recurrence')} help={t('defects.detail.recurrenceHelp')}>
            {(ids) => (
              <Select id={ids.id} aria-describedby={ids.describedBy} {...register('recurrence')}>
                {RECURRENCE.map((r) => <option key={r} value={r}>{t(`enums.recurrence.${r}`)}</option>)}
              </Select>
            )}
          </Field>
          <Field label={t('defects.detail.note')} optionalLabel={t('defects.report.optional')} error={err('note')} className="span2">
            {(ids) => <Textarea id={ids.id} rows={3} maxLength={1000} aria-describedby={ids.describedBy} {...register('note')} />}
          </Field>
        </div>
        {triage.isError && <ConflictNotice error={triage.error} onReload={onReload} />}
        {!online && <Callout tone="warn">{t('defects.detail.triageOffline')}</Callout>}
        <div className="row">
          <Button type="submit" variant="primary" loading={triage.isPending} disabled={!online} icon={<Icon name="layers" size={16} />}>
            {cls ? t('defects.detail.saveClassification') : t('defects.detail.classify')}
          </Button>
          {d.allowedActions.canReject && <Button type="button" variant="dangerOutline" onClick={onReject}>{t('defects.detail.reject')}</Button>}
          <span className="muted ml-auto">{t('defects.detail.versionNote', { v: d.version })}</span>
        </div>
      </form>
    </Section>
  );
}

function Ncr({ d, onInitiate }: { d: DefectDetail; onInitiate: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  return (
    <Section no="04" title={t('defects.detail.tabs.ncr')}>
      {d.ncr ? (
        <div className="grid">
          <KeyValue
            ruled
            items={[
              { label: t('defects.detail.ncrRef'), value: <RecordId to={`/ncr/${d.ncr.ref}`} touch>{d.ncr.ref}</RecordId> },
              { label: t('defects.detail.ncrStatus'), value: <Tag tone="info">{d.ncr.status}</Tag> },
              { label: t('defects.detail.affected'), value: f.number(d.ncr.affectedQuantity) },
              { label: t('defects.detail.disposition'), value: d.ncr.disposition ?? <span className="muted">{t('defects.detail.dispositionPending')}</span> },
              { label: t('defects.detail.containment'), value: d.ncr.containment.length ? d.ncr.containment.join(' · ') : '—' },
            ]}
          />
        </div>
      ) : d.allowedActions.canInitiateNcr ? (
        <Callout tone="info" title={t('defects.detail.noNcr')} action={<Button variant="brand" onClick={onInitiate}>{t('defects.detail.initiateNcr')}</Button>}>
          {t('defects.detail.noNcrBody')}
        </Callout>
      ) : (
        <div className="grid" style={{ gap: 12 }}>
          {/* The defect API does not say which NCR covers a defect: the NCRs of its lot are listed instead. */}
          <p className="help" style={{ margin: 0 }}>{t(d.lot ? 'defects.detail.ncrOfLot' : 'defects.detail.ncrNoLot')}</p>
          {d.lot && <LotNcrs lot={d.lot.code} defect={d.ref} />}
        </div>
      )}
    </Section>
  );
}

function NcrDialog({ d, open, onClose, onReload }: { d: DefectDetail; open: boolean; onClose: () => void; onReload: () => void }) {
  const { t, tDynamic } = useI18n();
  const toast = useToast();
  const m = useInitiateNcr(d.ref);
  const form = useForm<NcrForm>({ resolver: zodResolver(ncrSchema), defaultValues: { affectedQuantity: d.quantity, containment: '' } });
  const { register, control, handleSubmit, formState, reset } = form;
  const err = (n: keyof NcrForm) => {
    const x = formState.errors[n]?.message;
    return x ? tDynamic(`defects.errors.${x}`, t('common.validation.required')) : undefined;
  };
  const close = () => {
    reset();
    m.reset();
    onClose();
  };
  const submit = handleSubmit((v) =>
    m.mutate({ ...v, expectedVersion: d.version }, {
      onSuccess: (res) => {
        toast.show('ok', t('defects.detail.ncrCreated', { ref: res.ncrRef ?? '' }));
        close();
      },
    }),
  );
  return (
    <Modal
      open={open}
      onClose={close}
      busy={m.isPending}
      title={t('defects.detail.initiateNcrTitle', { ref: d.ref })}
      description={t('defects.detail.initiateNcrBody')}
      icon={<Icon name="file" size={20} />}
      tone="brand"
      closeLabel={t('common.actions.close')}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={m.isPending}>{t('common.actions.cancel')}</Button>
          <Button variant="brand" loading={m.isPending} onClick={() => void submit()}>{t('defects.detail.initiateNcr')}</Button>
        </>
      }
    >
      <form className="grid" onSubmit={(e) => void submit(e)} noValidate>
        <Field label={t('defects.detail.affected')} required error={err('affectedQuantity')} requiredLabel={t('common.validation.requiredMark')} help={t('defects.detail.affectedHelp')}>
          {(ids) => (
            <Controller
              control={control}
              name="affectedQuantity"
              render={({ field }) => (
                <NumberStepper id={ids.id} describedBy={ids.describedBy} invalid={ids.invalid} value={field.value} onChange={field.onChange} min={1} decreaseLabel={t('defects.report.qtyDec')} increaseLabel={t('defects.report.qtyInc')} />
              )}
            />
          )}
        </Field>
        <Field label={t('defects.detail.containment')} required error={err('containment')} requiredLabel={t('common.validation.requiredMark')} help={t('defects.detail.containmentHelp')}>
          {(ids) => <Textarea id={ids.id} rows={3} aria-describedby={ids.describedBy} aria-invalid={ids.invalid || undefined} {...register('containment')} />}
        </Field>
        {m.isError && <ConflictNotice error={m.error} onReload={onReload} />}
      </form>
    </Modal>
  );
}

function Related({ d }: { d: DefectDetail }) {
  const { t } = useI18n();
  const f = useFormat();
  return (
    <div className="grid">
      <Section no="05" title={t('defects.detail.relatedInspections')}>
        {d.related.inspections.length ? (
          <div className="grid" style={{ gap: 0 }}>
            {d.related.inspections.map((i) => (
              <div key={i.id} className="rel-row">
                <RecordId to={`/inspections/${i.id}`} touch>{i.id}</RecordId>
                <OutcomeTag outcome={i.outcome as InspectionOutcome} />
                <span className="muted ml-auto">{f.dateTime(i.at)}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">{t('defects.detail.noRelatedInspections')}</p>
        )}
      </Section>
      <Section no="05·B" title={t('defects.detail.relatedDefects', { lot: d.lot?.code ?? '—' })}>
        {d.related.defects.length ? (
          <div className="grid" style={{ gap: 0 }}>
            {d.related.defects.map((x) => (
              <div key={x.ref} className="rel-row">
                <RecordId to={`/defects/${x.ref}`} touch>{x.ref}</RecordId>
                <span>{x.title}</span>
                <SeverityBadge severity={x.severity} />
                <DefectStatusTag status={x.status} />
                <span className="muted ml-auto">{f.dateTime(x.detectedAt)}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">{t('defects.detail.noRelatedDefects')}</p>
        )}
      </Section>
    </div>
  );
}
