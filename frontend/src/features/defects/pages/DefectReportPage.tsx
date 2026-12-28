import { zodResolver } from '@hookform/resolvers/zod';
import { OFFLINE_QUEUE_ENABLED } from '@/lib/api/config';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useBlocker, useNavigate, useSearchParams } from 'react-router';
import {
  Button, Callout, ConfirmDialog, Field, Input, Modal, NumberStepper, PageHeader, RadioCards, Icon, Select, Tag, Textarea,
} from '@/design-system';
import { ApiErrorState, IntegrationQuestion, Measure, MockDataPill, PageSkeleton, RecordId, SeverityBadge } from '@/components';
import { useAuth } from '@/features/auth';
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
import { useShiftLabel } from '../shiftLabel';
import { readLastSelection, saveLastSelection } from '../services/lastSelection';
import { defectKeys, defectService } from '../services/defectService';
import { makeDefectReportSchema, nowLocalInput, type DefectReportForm } from '../schemas/defectSchemas';
import type { CreateDefectPayload, DefectCatalogue, DefectInspectionContext, ShiftOrigin } from '../types';

type Origin = 'inherited' | 'default' | 'entered' | 'remembered' | 'timeDefault';
type FieldName = keyof DefectReportForm;

/** The longest the form waits for the shift lookup before treating the shift as unverified (approved, 3 s). */
export const SHIFT_LOOKUP_LIMIT_MS = 3000;
/** Pause after a line or time change before asking, so typing a time does not send one request per keystroke. */
const SHIFT_LOOKUP_DEBOUNCE_MS = 300;

/**
 * State of the decision 35 lookup for one (line, detection time) key. `unverified`: failed, offline or over the
 * limit; the reporter chooses. `done`: the server answered (`shiftId` null when no single shift applies).
 */
const shiftOriginOf = (o: string | undefined): { shiftOrigin?: ShiftOrigin } =>
  o === 'timeDefault' ? { shiftOrigin: 'DEFAULT' } : o === 'entered' ? { shiftOrigin: 'MANUAL' } : {};
// NF5 stage 2b-3 (Q5): no covering shift and several covering shifts have their own messages
type ShiftNotice = 'noneCovers' | 'severalCover' | 'unverified';
type ShiftLookup =
  | { status: 'idle' }
  | { status: 'pending'; key: string }
  | { status: 'done'; key: string; shiftId: string | null; covering: number }
  | { status: 'unverified'; key: string };

// detectedAt is filled when the form opens (NF5 stage 1): a module-level "now" would be the time the bundle loaded.
const EMPTY: DefectReportForm = {
  source: 'ROUTINE_OPERATION', lotCode: '', lineId: '', station: '', shiftId: '', detectedAt: '', code: '', title: '', description: '',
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
  const shiftLabel = useShiftLabel();
  const f = useFormat();
  const nav = useNavigate();
  const { online } = useNetwork();
  const [key] = useState(newIdempotencyKey);
  const [review, setReview] = useState(false);
  const [done, setDone] = useState(false);
  const photos = usePhotoUploads(catalogue.policy);
  const schema = useMemo(() => makeDefectReportSchema(catalogue.policy), [catalogue.policy]);

  const { user } = useAuth();
  // C3: last valid line, station and shift of this user's routine reports (empty when nothing valid is stored)
  const [remembered] = useState(() => (context ? {} : readLastSelection(user?.id, user?.site.id, catalogue)));
  const proposed = context?.proposedCode ? catalogue.codes.find((c) => c.code === context.proposedCode) : undefined;
  // computed once, when the form opens: the detection time is "now" at that moment
  const [initial] = useState<DefectReportForm>(() => context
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
    // A remembered shift is never selected by itself (NF5 stage 1): the time-based default takes precedence, and
    // when there is none the remembered shift is only shown as a hint.
    : { ...EMPTY, detectedAt: nowLocalInput(), lineId: remembered.lineId ?? '', station: remembered.station ?? '', shiftId: '' });

  const [origin, setOrigin] = useState<Partial<Record<FieldName, Origin>>>(() =>
    context
      ? { lotCode: 'inherited', lineId: 'inherited', station: 'inherited', shiftId: 'inherited', detectedAt: 'inherited', quantity: 'default', ...(proposed ? { code: 'default', title: 'default', suggestedCategoryId: 'default', severity: 'default' } : {}) }
      : {
          detectedAt: 'default',
          quantity: 'default',
          ...(remembered.lineId ? { lineId: 'remembered' as const } : {}),
          ...(remembered.station ? { station: 'remembered' as const } : {}),
        },
  );

  const form = useForm<DefectReportForm>({ resolver: zodResolver(schema), defaultValues: initial, mode: 'onTouched' });
  const { register, control, handleSubmit, setValue, setError, formState } = form;
  const v = useWatch({ control });
  const create = useCreateDefect((p) => `${p.code} · ${p.title}${p.lotCode ? ` · ${p.lotCode}` : ''}`);
  const dirty = formState.isDirty || photos.items.length > 0;

  // Decision 35: on a routine report, the shift defaults to the one the server finds active at the detection time on
  // the chosen line (the F4 shift-at-time rule; nothing is computed here). The line fixes the site, so the answer is
  // always for the line's own site; no line is ever inferred. NF5 stage 1:
  //  · one lookup per (line, detection time) key; an answer for an older key is ignored (no stale overwrite);
  //  · a lookup that fails, is offline or takes over SHIFT_LOOKUP_LIMIT_MS leaves the shift for the reporter;
  //  · a shift the reporter chose is never replaced; a disagreeing answer is only shown as a notice;
  //  · a time default that no longer applies is cleared, with a notice;
  //  · nothing changes while the review is open (its payload is frozen).
  const originRef = useRef(origin);
  originRef.current = origin;
  const [lookup, setLookup] = useState<ShiftLookup>({ status: 'idle' });
  const [shiftNotice, setShiftNotice] = useState<ShiftNotice | null>(null);
  const lookupKeyRef = useRef<string | null>(null);
  const reviewRef = useRef(false);
  reviewRef.current = review;
  // the lookup state as last rendered: an answer is reused only when it is the one on screen for this exact key
  const lookupRef = useRef(lookup);
  lookupRef.current = lookup;
  const prevKeyRef = useRef<string | null>(null);
  // a Review tap made while the shift was being checked; cancelled when the line or the time changes
  const [reviewWanted, setReviewWanted] = useState(false);
  useEffect(() => {
    if (context || review) return;
    const at = v.detectedAt ? new Date(v.detectedAt) : null;
    const valid = !!v.lineId && !!at && !Number.isNaN(at.getTime());
    const key = valid ? `${v.lineId}|${at.toISOString()}` : null;
    lookupKeyRef.current = key;
    // the reporter changed the line or the time: a Review asked for the earlier values must not open by itself
    if (prevKeyRef.current !== key) setReviewWanted(false);
    prevKeyRef.current = key;
    const clearDefault = (notice: ShiftNotice | null) => {
      if (originRef.current.shiftId !== 'timeDefault') return;
      setValue('shiftId', '');
      setOrigin((o) => ({ ...o, shiftId: undefined }));
      setShiftNotice(notice);
    };
    if (!key || !at) {
      setLookup({ status: 'idle' });
      clearDefault(null);
      return;
    }
    // Already answered for this very key and shown as such (leaving the review, a connection change): keep it.
    // Any other state (pending or unverified for this or another key) is asked again, so the state on screen always
    // belongs to the current key and always ends within the limit.
    const shown = lookupRef.current;
    if (shown.status === 'done' && shown.key === key) return;
    if (!online) {
      setLookup({ status: 'unverified', key });
      clearDefault('unverified');
      return;
    }
    setLookup({ status: 'pending', key });
    const current = () => lookupKeyRef.current === key && !reviewRef.current;
    let live = true;
    const limit = window.setTimeout(() => {
      if (!live || !current()) return;
      live = false;
      setLookup({ status: 'unverified', key });
      clearDefault('unverified');
    }, SHIFT_LOOKUP_LIMIT_MS);
    const ask = window.setTimeout(() => {
      defectService
        .shiftAt(v.lineId as string, at.toISOString())
        .then((r) => {
          if (!live || !current()) return; // stale, timed out, or the review opened meanwhile
          live = false;
          window.clearTimeout(limit);
          // an answer that is not for this line's site, or whose shift is not among its candidates, is not trusted
          const lineSite = catalogue.lines.find((l) => l.id === v.lineId)?.siteId;
          const candidates = Array.isArray(r.candidates) ? r.candidates : [];
          if (r.siteId !== lineSite || (r.shiftId && !candidates.includes(r.shiftId))) {
            setLookup({ status: 'unverified', key });
            clearDefault('unverified');
            return;
          }
          const shiftId = r.shiftId && catalogue.shifts.some((x) => x.id === r.shiftId && x.siteId === lineSite) ? r.shiftId : null;
          setLookup({ status: 'done', key, shiftId, covering: candidates.length });
          if (originRef.current.shiftId === 'entered') return; // the reporter's choice stands
          if (shiftId) {
            setValue('shiftId', shiftId, { shouldValidate: formState.isSubmitted });
            setOrigin((x) => ({ ...x, shiftId: 'timeDefault' }));
            setShiftNotice(null);
          } else clearDefault(candidates.length > 1 ? 'severalCover' : 'noneCovers');
        })
        .catch(() => {
          if (!live || !current()) return;
          live = false;
          window.clearTimeout(limit);
          setLookup({ status: 'unverified', key });
          clearDefault('unverified');
        });
    }, SHIFT_LOOKUP_DEBOUNCE_MS);
    return () => {
      live = false;
      window.clearTimeout(ask);
      window.clearTimeout(limit);
    };
  }, [context, v.lineId, v.detectedAt, review, online]); // the rest is read through refs

  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !done && currentLocation.pathname !== nextLocation.pathname);

  const entered = (n: FieldName) => setOrigin((o) => ({ ...o, [n]: 'entered' }));
  const err = (n: FieldName) => {
    const m = formState.errors[n]?.message;
    // NF5 stage 2b-5 (Q8): a code without its own message is "not accepted", never "Required"
    return m ? tDynamic(`defects.errors.${m}`, t('defects.errors.invalid'), { mb: catalogue.policy.maxPhotoMb }) : undefined;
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
  // NF5 stage 2b (decision 36): the shifts offered are those of the chosen line's site. A multi-site user chooses
  // the line first (the shift is disabled until then); a single-site user sees the site's shifts before a line, as
  // before. A shift already selected that is not offered (another site, or no line yet) stays selected and visible
  // as a disabled option labelled with its site: it is never replaced, and Review is refused while it is of
  // another site than the line's.
  const multiSite = catalogue.sites.length > 1;
  const lineSiteId = catalogue.lines.find((l) => l.id === v.lineId)?.siteId;
  const siteShifts = lineSiteId ? catalogue.shifts.filter((x) => x.siteId === lineSiteId) : multiSite ? [] : catalogue.shifts;
  const siteName = (id?: string) => catalogue.sites.find((x) => x.id === id)?.name ?? '';
  const selectedShift = catalogue.shifts.find((x) => x.id === v.shiftId);
  const shownOnlyShift = selectedShift && !siteShifts.some((x) => x.id === selectedShift.id) ? selectedShift : undefined;
  const isCrossSite = (d: Partial<Pick<DefectReportForm, 'lineId' | 'shiftId'>>) => {
    if (context) return false;
    const ln = catalogue.lines.find((l) => l.id === d.lineId);
    const sh = catalogue.shifts.find((x) => x.id === d.shiftId);
    return !!ln && !!sh && sh.siteId !== ln.siteId;
  };
  const crossSite = isCrossSite(v);
  // Any cross-site shift blocks Review, so it is always explained. A time default of the previous line's site is
  // replaced or cleared by the lookup for the new line (decision 35): while that lookup runs, the message says so.
  const crossSitePending = crossSite && origin.shiftId === 'timeDefault' && lookup.status === 'pending';
  const crossSiteError = crossSite && selectedShift
    ? t(crossSitePending ? 'defects.errors.shiftOtherSitePending' : 'defects.errors.shiftOtherSite', { site: siteName(selectedShift.siteId) })
    : undefined;
  const lineName = catalogue.lines.find((l) => l.id === v.lineId)?.name ?? '—';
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
    // NF5 stage 2b-4 (Q6, decision 36): how the shift was set, routine reports only. DEFAULT: the time default,
    // untouched. MANUAL: chosen by the reporter (also re-choosing the default or choosing the remembered hint).
    // Otherwise omitted; never sent on an inspection-linked report.
    ...(context ? {} : shiftOriginOf(originRef.current.shiftId)),
  });

  // The review shows, and submits, one payload frozen when it opens (NF5 stage 1).
  const [frozen, setFrozen] = useState<CreateDefectPayload | null>(null);
  const validateAndFreeze = handleSubmit(() => {
    setFrozen(toPayload(form.getValues()));
    setReview(true);
  });
  // A shift of another site than the line's is refused before anything is frozen: no review, no POST, no queue entry.
  const submit = async () => {
    if (isCrossSite(form.getValues())) {
      form.setFocus('shiftId');
      return;
    }
    await validateAndFreeze();
  };
  const lookupPending = !context && lookup.status === 'pending';
  // Review asked while the shift is being checked: wait for the answer (at most SHIFT_LOOKUP_LIMIT_MS), then validate.
  const requestReview = () => {
    setRefusal(null);
    if (lookupPending) setReviewWanted(true);
    else void submit();
  };
  useEffect(() => {
    if (reviewWanted && !lookupPending) {
      setReviewWanted(false);
      void submit();
    }
  }, [reviewWanted, lookupPending]); // submit is recreated each render; it reads the current form values
  const closeReview = () => {
    setReview(false);
    setFrozen(null);
  };
  const changeShift = () => {
    closeReview();
    // after the dialog has closed and returned focus, move it to the shift field; every value is kept
    window.setTimeout(() => form.setFocus('shiftId'), 0);
  };

  // NF5 stage 2b-5: server refusals that no visible field can show (Q7 inspection mismatch, Q8 submitRefused)
  const [refusal, setRefusal] = useState<'mismatch' | 'submitRefused' | null>(null);
  const qc = useQueryClient();
  const confirm = () => {
    const payload = frozen;
    if (!payload) return;
    create.mutate(
      { payload, key },
      {
        onSuccess: (o) => {
          if (!context && user) saveLastSelection(user.id, { siteId: user.site.id, lineId: payload.lineId, station: payload.station, shiftId: payload.shiftId });
          setDone(true);
          closeReview();
          // navigate on next tick so the blocker sees `done`
          queueMicrotask(() =>
            o.kind === 'created'
              ? nav(`/defects/submitted/${o.result.reference}`, { state: { result: o.result, lotCode: payload.lotCode, photos: payload.attachmentIds.length } })
              : nav(`/defects/submitted/${o.key}?queued=1`),
          );
        },
        onError: (e) => {
          if (isApiError(e) && e.kind === 'validation') {
            closeReview();
            let next: 'mismatch' | 'submitRefused' | null = null;
            Object.entries(e.fieldErrors).forEach(([field, codes]) => {
              const raw = codes[0] ?? 'invalid';
              // the inspection's line, station, shift or lot changed after the form opened: nothing is substituted,
              // the reporter reopens the inspection or refreshes the page (Q7)
              if (raw === 'mismatch') { next = 'mismatch'; return; }
              // specific messages for the refusals the form can explain (Q8)
              const code =
                field === 'shiftId' && raw === 'invalid_choice' ? 'shiftNotForLine' // e.g. a stale catalogue
                : field === 'lineId' && raw === 'invalid_choice' ? 'lineNotAvailable'
                : field === 'station' && raw === 'invalid_choice' ? 'stationNotForLine'
                : field === 'lotCode' && raw === 'not_found' ? 'lotNotFound'
                : raw;
              // the line is no longer available to this user (inactive site or line): refresh the lists
              if (code === 'lineNotAvailable') void qc.invalidateQueries({ queryKey: defectKeys.catalogue });
              const shown = field in EMPTY && !(context && ['lineId', 'station', 'shiftId'].includes(field));
              if (shown) setError(field as FieldName, { message: code });
              else if (!next) next = 'submitRefused';
            });
            setRefusal(next);
          }
        },
      },
    );
  };

  useEffect(() => {
    if (blocker.state === 'blocked' && (done || !dirty)) blocker.proceed();
  }, [blocker, done, dirty]);

  // Every review row is read from the frozen payload, the exact body that "Submit" sends.
  const rp = frozen;
  const reviewRows: Array<{ label: string; value: ReactNode; n?: FieldName }> = rp
    ? [
        { label: t('defects.report.f.source'), value: t(`enums.source.${rp.source}`) },
        ...(context ? [{ label: t('defects.report.f.inspection'), value: `${context.inspectionId} · ${t('defects.report.unitN', { n: context.unit })} · ${context.characteristic.code}` }] : []),
        { label: t('defects.report.f.lot'), value: rp.lotCode || '—', n: 'lotCode' },
        { label: t('common.filters.line'), value: (context?.line.id === rp.lineId ? context.line.name : catalogue.lines.find((l) => l.id === rp.lineId)?.name) ?? '—', n: 'lineId' },
        { label: t('defects.report.f.station'), value: rp.station || '—', n: 'station' },
        { label: t('common.filters.shift'), value: <span data-review-shift={rp.shiftId}>{shiftLabel(context?.shift.id === rp.shiftId ? context.shift.name : catalogue.shifts.find((l) => l.id === rp.shiftId)?.name) || '—'}</span>, n: 'shiftId' },
        { label: t('defects.report.f.detectedAt'), value: f.dateTimeFull(rp.detectedAt), n: 'detectedAt' },
        { label: t('defects.report.f.code'), value: rp.code || '—', n: 'code' },
        { label: t('defects.report.f.title'), value: rp.title || '—', n: 'title' },
        { label: t('defects.report.f.category'), value: catalogue.categories.find((l) => l.id === rp.suggestedCategoryId)?.name ?? '—', n: 'suggestedCategoryId' },
        { label: t('defects.report.f.severity'), value: rp.severity ? <SeverityBadge severity={rp.severity} /> : '—', n: 'severity' },
        { label: t('defects.report.f.quantity'), value: f.number(rp.quantity), n: 'quantity' },
        { label: t('defects.report.f.zone'), value: catalogue.partZones.find((z) => z.id === rp.locationZoneId)?.name ?? '—', n: 'locationZoneId' },
        { label: t('defects.report.f.photos'), value: t('defects.report.photosSummary', { up: rp.attachmentIds.length, local: localPhotos }) },
      ]
    : [];

  // Shift help (NF5 stage 1): lookup progress, why there is no default, a disagreement with the reporter's choice,
  // and the remembered shift as a hint only.
  const nameOf = (id?: string) => shiftLabel(catalogue.shifts.find((x) => x.id === id)?.name);
  const shiftHelpLines: string[] = [];
  if (!context) {
    if (lookupPending) shiftHelpLines.push(t('defects.report.shiftChecking'));
    else if (lookup.status === 'done' && lookup.shiftId && origin.shiftId === 'entered' && v.shiftId && v.shiftId !== lookup.shiftId)
      shiftHelpLines.push(t('defects.report.shiftDisagree', { shift: nameOf(lookup.shiftId) }));
    else if (!v.shiftId && shiftNotice) shiftHelpLines.push(t(shiftNotice === 'noneCovers' ? 'defects.report.shiftNoneCovers' : shiftNotice === 'severalCover' ? 'defects.report.shiftSeveralCover' : 'defects.report.shiftUnverified'));
    else if (!v.shiftId && lookup.status === 'unverified') shiftHelpLines.push(t('defects.report.shiftUnverified'));
    else if (!v.shiftId && lookup.status === 'done' && !lookup.shiftId) shiftHelpLines.push(t(lookup.covering > 1 ? 'defects.report.shiftSeveralCover' : 'defects.report.shiftNoneCovers'));
    if (remembered.shiftId && remembered.shiftId !== v.shiftId && siteShifts.some((x) => x.id === remembered.shiftId)) shiftHelpLines.push(t('defects.report.shiftLastUsed', { shift: nameOf(remembered.shiftId) }));
  }
  const shiftHelp = shiftHelpLines.length ? <span data-shift-help="">{shiftHelpLines.join(' ')}</span> : undefined;

  const submitBlocked = photos.busy ? 'defects.report.blockUploading' : photos.hasFailed ? 'defects.report.blockFailed' : null;

  return (
    <>
      <PageHeader
        crumbsLabel={t('shell.breadcrumbs')}
        crumbs={[
          { label: t('ui.p.nav_def'), to: '/defects' },
          ...(context ? [{ label: context.inspectionId, to: `/inspections/${context.inspectionId}/execute` }] : []),
          { label: t('defects.report.crumb') },
        ]}
        code="F5.1"
        eyebrow={context ? t('defects.report.eyebrowInspection') : t('defects.report.eyebrowRoutine')}
        title={`${t('defects.report.title')} ${t('defects.report.title2')}`}
        lead={context ? t('defects.report.leadInspection') : t('defects.report.leadRoutine')}
        meta={<MockDataPill />}
      />
      {!online && (
        <Callout tone="warn" role="status" title={t('defects.report.offlineTitle')}>
          {t(OFFLINE_QUEUE_ENABLED ? 'defects.report.offlineBody' : 'defects.report.offlineBodyNoQueue')}
        </Callout>
      )}
      <form className="dform" onSubmit={(e) => { e.preventDefault(); requestReview(); }} noValidate aria-label={t('defects.report.title')}>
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
                  <div><span className="lbl">{t('common.filters.shift')}</span><span className="v">{shiftLabel(context.shift.name)}</span></div>
                  <div><span className="lbl">{t('defects.report.f.detectedAt')}</span><span className="v">{f.dateTime(context.detectedAt)}</span></div>
                </div>
                <p className="muted">{t('defects.report.inheritedHelp')}</p>
              </div>
            ) : (
              <div className="g2">
                <Field label={<>{t('common.filters.line')} {origin.lineId === 'remembered' && originTag('lineId')}</>} required error={err('lineId')} requiredLabel={t('common.validation.requiredMark')}>
                  {(ids) => (
                    <Select
                      id={ids.id}
                      aria-describedby={ids.describedBy}
                      aria-invalid={ids.invalid || undefined}
                      {...register('lineId', { onChange: () => { entered('lineId'); entered('station'); setValue('station', ''); } })}
                    >
                      <option value="">{t('common.select')}</option>
                      {multiSite
                        ? catalogue.sites.map((site) => {
                            const ls = catalogue.lines.filter((l) => l.siteId === site.id);
                            return ls.length ? <optgroup key={site.id} label={site.name}>{ls.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup> : null;
                          })
                        : catalogue.lines.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                    </Select>
                  )}
                </Field>
                <Field label={<>{t('defects.report.f.station')} {origin.station === 'remembered' && originTag('station')}</>} required error={err('station')} requiredLabel={t('common.validation.requiredMark')} help={!v.lineId ? t('defects.report.stationHelp') : undefined}>
                  {(ids) => (
                    <Select id={ids.id} aria-describedby={ids.describedBy} aria-invalid={ids.invalid || undefined} disabled={!v.lineId} {...register('station', { onChange: () => entered('station') })}>
                      <option value="">{t('common.select')}</option>
                      {stations.map((x) => <option key={x} value={x}>{x}</option>)}
                    </Select>
                  )}
                </Field>
                <Field
                  label={<>{t('common.filters.shift')} {origin.shiftId === 'timeDefault' && originTag('shiftId')}</>}
                  required
                  error={crossSiteError ?? err('shiftId')}
                  requiredLabel={t('common.validation.requiredMark')}
                  help={multiSite && !v.lineId ? t('defects.report.shiftNeedsLine') : shiftHelp}
                >
                  {(ids) => (
                    <Select
                      id={ids.id}
                      aria-describedby={ids.describedBy}
                      aria-invalid={ids.invalid || !!crossSiteError || undefined}
                      aria-busy={lookupPending || undefined}
                      disabled={multiSite && !v.lineId}
                      value={v.shiftId ?? ''}
                      {...register('shiftId', { onChange: () => { entered('shiftId'); setShiftNotice(null); } })}
                    >
                      <option value="">{t('common.select')}</option>
                      {siteShifts.map((l) => <option key={l.id} value={l.id}>{shiftLabel(l.name)}</option>)}
                      {shownOnlyShift && (
                        <option key={`shown-${shownOnlyShift.id}`} value={shownOnlyShift.id} disabled data-other-site="">
                          {t('defects.report.shiftOtherSiteOption', { shift: shiftLabel(shownOnlyShift.name), site: siteName(shownOnlyShift.siteId) })}
                        </option>
                      )}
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
            {localPhotos > 0 && <IntegrationQuestion kind="contract">{t(OFFLINE_QUEUE_ENABLED ? 'defects.report.localPhotos' : 'defects.report.localPhotosNoQueue')}</IntegrationQuestion>}
          </FSec>
        </div>

        {/* sticky summary */}
        <aside className="summ card" aria-label={t('defects.report.summary')}>
          <div className="summ-h">
            <span className="lbl" style={{ display: 'block' }}>{t('defects.report.summary')}</span>
            <div className="ref">{v.code || '—'}</div>
            <div style={{ position: 'relative', zIndex: 1, marginTop: 6, color: 'var(--ink2)', fontSize: 13.5 }}>{v.title || t('defects.report.noTitle')}</div>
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
            {refusal === 'mismatch' && (
              <Callout tone="bad" role="alert" title={t('defects.report.inspectionMismatchTitle')}>{t('defects.report.inspectionMismatchBody')}</Callout>
            )}
            {refusal === 'submitRefused' && <Callout tone="bad" role="alert">{t('defects.report.submitRefused')}</Callout>}
            {Object.keys(formState.errors).length > 0 && formState.isSubmitted && (
              <Callout tone="bad" role="alert">{t('defects.report.fixErrors', { n: Object.keys(formState.errors).length })}</Callout>
            )}
            <Button type="submit" variant="brand" size="lg" block arrow disabled={!!submitBlocked} loading={reviewWanted} icon={online ? <Icon name="check" size={18} /> : <Icon name="wifioff" size={18} />}>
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
        onClose={() => !create.isPending && closeReview()}
        title={t('defects.report.reviewTitle')}
        description={online ? t('defects.report.reviewBody') : t(OFFLINE_QUEUE_ENABLED ? 'defects.report.reviewBodyOffline' : 'defects.report.reviewBodyOfflineNoQueue')}
        closeLabel={t('common.actions.close')}
        busy={create.isPending}
        wide
        tone={v.severity === 'CRITICAL' ? 'bad' : 'neutral'}
        footer={
          <>
            <Button variant="ghost" onClick={closeReview} disabled={create.isPending}>{t('defects.report.backToEdit')}</Button>
            {!context && <Button variant="ghost" onClick={changeShift} disabled={create.isPending}>{t('defects.report.changeShift')}</Button>}
            <Button variant="brand" onClick={confirm} loading={create.isPending} disabled={!frozen} arrow>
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
        {!online && localPhotos > 0 && <Callout tone="warn">{t(OFFLINE_QUEUE_ENABLED ? 'defects.report.localPhotos' : 'defects.report.localPhotosNoQueue')}</Callout>}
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
