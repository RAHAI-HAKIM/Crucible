import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { OFFLINE_QUEUE_ENABLED } from '@/lib/api/config';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Breadcrumbs, Button, ButtonLink, Callout, Icon, StateBlock, Tag, useToast } from '@/design-system';
import { ApiErrorState, MockDataPill, RecordId, ServerTag, ToleranceScale } from '@/components';
import { useI18n } from '@/i18n';
import { IS_MOCK, isApiError } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { useNetwork } from '@/lib/offline';
import { InspectionContextBar, InspectionStepper } from '../components/InspectionChrome';
import { MeasurementKeypad } from '../components/MeasurementKeypad';
import { CorrectionDialog, NotMeasuredDialog, type CorrectionValue } from '../components/ResultDialogs';
import { UnitGrid } from '../components/UnitGrid';
import { useInspection, useMockFill, useQueuedResults, useResults, useSaveResult } from '../hooks/useInspectionQueries';
import type { Characteristic, ResultEntry, SaveResultPayload } from '../types';

const pad2 = (n: number) => String(n).padStart(2, '0');

/** F4.3 — Per-unit execution: one characteristic at a time, large controls, immediate feedback. */
export function InspectionExecutionPage() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const { t, locale } = useI18n();
  const f = useFormat();
  const toast = useToast();
  const { online } = useNetwork();
  const ins = useInspection(id);
  const res = useResults(id);
  const queued = useQueuedResults(id);
  const mockFill = useMockFill(id);

  const chars = res.data?.characteristics ?? [];
  const unit = Number(params.get('unit') ?? ins.data?.resumeAt.unit ?? 1);
  const charId = params.get('c') ?? ins.data?.resumeAt.characteristicId ?? chars[0]?.id;
  const ci = Math.max(0, chars.findIndex((c) => c.id === charId));
  const c: Characteristic | undefined = chars[ci];
  const u = res.data?.units[unit - 1];
  const entry: ResultEntry | undefined = u?.results[ci];
  const q = c ? queued.get(`${unit}:${c.id}`) : undefined;

  const [draft, setDraft] = useState('');
  const [modal, setModal] = useState<null | 'missing' | 'correct'>(null);
  useEffect(() => setDraft(''), [unit, charId]);

  /* After a save advances to another characteristic, the focused control (for example the measurement input) can unmount,
     which leaves focus on <body> and the P/F and arrow shortcuts with no target. Put focus back on the execution panel,
     but only when nothing else holds it, so typing, dialogs and pointer focus are left alone. */
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const active = document.activeElement;
      if (panel.current && (!active || active === document.body)) panel.current.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(id);
  }, [unit, charId]);

  const goto = useCallback(
    (nextUnit: number, nextChar?: string) => {
      const n = res.data?.units.length ?? 1;
      const uu = Math.min(Math.max(1, nextUnit), n);
      setParams({ unit: String(uu), c: nextChar ?? chars[0]?.id ?? '' }, { replace: true });
    },
    [res.data, chars, setParams],
  );
  const nextChar = () => (ci < chars.length - 1 ? goto(unit, chars[ci + 1]!.id) : goto(unit + 1, chars[0]?.id));

  const save = useSaveResult(id, (p) => `${id} · ${t('inspections.units.unit')} ${pad2(p.unit)} · ${chars.find((x) => x.id === p.characteristicId)?.code ?? ''}`);

  // Locale-aware parsing: accepts "," or "." as the decimal separator.
  const parse = (raw: string): number | null => {
    const n = Number(raw.replace(',', '.').trim());
    return raw.trim() === '' || Number.isNaN(n) ? null : n;
  };
  const decimalsOf = (raw: string) => (raw.replace(',', '.').split('.')[1] ?? '').length;
  const value = parse(draft);
  const precisionError = c?.type === 'VARIABLE' && c.decimals != null && draft && decimalsOf(draft) > c.decimals;
  /* Presentation check against the plan's limits for immediate feedback (§5.2 step 9).
     The server re-evaluates and returns the authoritative result on save. */
  const provisionalOut = c?.type === 'VARIABLE' && value != null && ((c.lsl != null && value < c.lsl) || (c.usl != null && value > c.usl));

  const submit = async (p: Omit<SaveResultPayload, 'unit' | 'characteristicId' | 'expectedVersion'>, advance: boolean) => {
    if (!c || !entry) return;
    try {
      const out = await save.mutateAsync({ unit, characteristicId: c.id, expectedVersion: entry.version, ...p });
      if (out.kind === 'queued') toast.show('warn', t('inspections.exec.queuedToast'), t('inspections.exec.queuedToastBody'));
      setModal(null);
      setDraft('');
      if (advance) nextChar();
    } catch {
      /* shown inline via save.error */
    }
  };

  const recordVariable = () => {
    if (value == null || precisionError) return;
    void submit({ value }, true);
  };
  const recordAttribute = (a: 'PASS' | 'FAIL') => void submit({ attribute: a }, a === 'PASS');
  const correct = (v: CorrectionValue) => void submit({ value: v.value, attribute: v.attribute, correctionReason: v.reason }, false);

  const recorded = !!entry?.result;
  const displayResult = entry?.result ?? (q ? 'QUEUED' : null);

  const onKeys = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement).tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    const rtl = locale === 'ar';
    if (e.key === 'ArrowRight' && !typing) goto(unit + (rtl ? -1 : 1));
    else if (e.key === 'ArrowLeft' && !typing) goto(unit + (rtl ? 1 : -1));
    else if (e.key === 'ArrowDown' && !typing && ci < chars.length - 1) goto(unit, chars[ci + 1]!.id);
    else if (e.key === 'ArrowUp' && !typing && ci > 0) goto(unit, chars[ci - 1]!.id);
    else if (!typing && !recorded && c?.type === 'ATTRIBUTE' && (e.key === 'p' || e.key === 'P')) recordAttribute('PASS');
    else if (!typing && !recorded && c?.type === 'ATTRIBUTE' && (e.key === 'f' || e.key === 'F')) recordAttribute('FAIL');
    else return;
    e.preventDefault();
  };

  const unitCells = useMemo(
    () => (res.data?.units ?? []).map((x) => ({ unit: x.unit, state: x.state, queued: chars.some((cc) => queued.has(`${x.unit}:${cc.id}`)) })),
    [res.data, chars, queued],
  );

  if (ins.isPending || res.isPending) return <ExecSkeleton />;
  if (ins.isError || res.isError) return <ApiErrorState error={ins.error ?? res.error} onRetry={() => { void ins.refetch(); void res.refetch(); }} backTo="/inspections" />;
  const i = ins.data;
  if (i.status === 'COMPLETED')
    return (
      <StateBlock
        code="✓"
        title={t('inspections.exec.signedTitle')}
        description={t('inspections.exec.signedBody', { id: i.id })}
        actions={<ButtonLink variant="primary" to={`/inspections/${i.id}`}>{t('inspections.exec.openRecord')}</ButtonLink>}
      />
    );
  if (!i.allowedActions.canExecute)
    return (
      <StateBlock
        tone="bad"
        icon={<Icon name="lock" size={26} />}
        title={i.lot.status === 'HELD' ? t('inspections.exec.pausedHoldTitle') : t('states.denied.title')}
        description={i.lot.status === 'HELD' ? t('inspections.exec.pausedHoldBody') : t('states.denied.body')}
        actions={<ButtonLink to={i.lot.status === 'HELD' ? `/lots/${i.lot.code}` : `/inspections/${i.id}`} variant="primary">{i.lot.status === 'HELD' ? t('inspections.start.openHold') : t('inspections.exec.openRecord')}</ButtonLink>}
      />
    );
  if (!c || !u || !entry) return <ApiErrorState error={new Error('missing')} />;

  const p = i.progress;
  const failLink = `/defects/new?inspection=${i.id}&unit=${unit}&characteristic=${c.id}`;
  const dec = c.decimals ?? 2;

  const fail = entry.result === 'FAIL';
  const pass = entry.result === 'PASS';
  const miss = entry.result === 'NOT_MEASURED';
  const shownValue = recorded ? entry.value : value;
  const dlt =
    c.type === 'VARIABLE' && shownValue != null
      ? c.usl != null && shownValue > c.usl
        ? `+${f.measure(shownValue - c.usl, dec)} ${c.unit ?? ''} ${t('ui.p.x_above')}`
        : c.lsl != null && shownValue < c.lsl
          ? `−${f.measure(c.lsl - shownValue, dec)} ${c.unit ?? ''} ${t('ui.p.x_below')}`
          : t('ui.p.x_within')
      : '';
  const vClass = recorded ? (fail ? 'fail' : pass ? 'pass' : '') : provisionalOut ? 'fail' : value != null ? 'pass' : '';
  const statusBadge = miss ? (
    <span className="b warn"><Icon name="help" />{t('enums.result.NOT_MEASURED')}</span>
  ) : displayResult === 'QUEUED' ? (
    <Tag queued icon={<Icon name="sync" />}>{t('common.queued')}</Tag>
  ) : displayResult ? (
    <span className={`b ${fail ? 'bad' : 'ok'}`}><Icon name={fail ? 'xc' : 'checkc'} />{fail ? t('ui.p.x_fail') : t('ui.p.x_pass')}</span>
  ) : (
    <span className="b neu"><Icon name="clock" />{t('ui.f4.ex.unmeasured')}</span>
  );

  return (
    <div ref={panel} tabIndex={-1} style={{ outline: 'none' }} onKeyDown={onKeys}>
      <Breadcrumbs items={[{ label: t('ui.p.nav_insp'), to: '/inspections' }, { label: i.id, to: `/inspections/${i.id}` }, { label: t('inspections.steps.execute') }]} label={t('shell.breadcrumbs')} />
      <div className="row" style={{ margin: '12px 0 14px', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <h1 className="t" style={{ fontSize: 'clamp(26px,2.4vw,34px)' }}>
          {t('inspections.steps.execute')} · <RecordId>{i.id}</RecordId>
        </h1>
        <span className="sp" style={{ flex: 1 }} />
        <MockDataPill />
        <span className="muted" style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Icon name="save" size={14} /> {online ? t('inspections.exec.savedServer', { time: f.time(i.updatedAt) }) : <b style={{ color: 'var(--warn)' }}>{t(OFFLINE_QUEUE_ENABLED ? 'inspections.exec.offlineSaving' : 'inspections.exec.offlineSavingNoQueue')}</b>}
        </span>
      </div>
      <InspectionStepper current="execute" inspectionId={id} />
      <InspectionContextBar inspection={i} />
      {!online && (
        <Callout tone="warn" icon="wifioff" title={t('ui.p.net_offline')} style={{ marginBottom: 14 }} action={OFFLINE_QUEUE_ENABLED ? <ButtonLink size="sm" variant="secondary" to="/inspections/sync">{t('ui.p.o_queue')}</ButtonLink> : undefined}>
          {t(OFFLINE_QUEUE_ENABLED ? 'ui.p.o_banner' : 'ui.p.o_bannerNoQueue')}
        </Callout>
      )}
      {save.isError && (
        <Callout
          tone={isApiError(save.error) && save.error.kind === 'conflict' ? 'warn' : 'bad'}
          role="alert"
          style={{ marginBottom: 14 }}
          title={isApiError(save.error) && save.error.kind === 'conflict' ? t('states.conflict.title') : t('inspections.exec.saveFailed')}
          action={<Button size="sm" variant="secondary" onClick={() => { save.reset(); void res.refetch(); void ins.refetch(); }}>{t('common.actions.reload')}</Button>}
        >
          {isApiError(save.error) && save.error.kind === 'conflict' ? t('inspections.exec.conflictBody') : isApiError(save.error) && save.error.kind === 'validation' ? t('inspections.exec.precision', { n: dec }) : isApiError(save.error) && save.error.kind === 'network' ? t('inspections.exec.saveFailedNetwork') : t('inspections.exec.saveFailedBody')}
        </Callout>
      )}

      <div className="exec shop">
        {/* ---- left: unit and progress ---- */}
        <aside className="ctxcol grid">
          <div className="card pad" style={{ display: 'grid', gap: 14 }}>
            <span className="lbl">{t('ui.p.x_unit')}</span>
            <div className="unitbig" aria-label={t('inspections.exec.unitOf', { n: unit, total: p.unitsTotal })}>
              {pad2(unit)}
              <span>/ {p.unitsTotal}</span>
            </div>
            <div className="prog" role="progressbar" aria-valuemin={0} aria-valuemax={p.unitsTotal} aria-valuenow={p.unitsComplete} aria-label={t('inspections.exec.progress', { n: p.unitsComplete, total: p.unitsTotal })}>
              <i style={{ width: `${(p.passedUnits / p.unitsTotal) * 100}%`, background: 'var(--ok)' }} />
              <i style={{ width: `${(p.failedUnits / p.unitsTotal) * 100}%`, background: 'var(--bad-fill)' }} />
            </div>
            <div className="row" style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'space-between', border: '1px dashed var(--line2)', borderRadius: 8, padding: '8px 10px' }}>
              <span style={{ fontSize: 12.5 }}>{u.serial ? <span className="mono">{u.serial}</span> : <span className="muted">{t('ui.f4.ex.notId')}</span>}</span>
              <ButtonLink size="sm" variant="ghost" to={`/inspections/${id}/sampling`} icon={<Icon name="scan" />}>{u.serial ? t('ui.f4.ex.change') : t('ui.f4.ex.scanEnter')}</ButtonLink>
            </div>
            <div className="counts">
              <div><small><Icon name="checkc" />{t('ui.p.x_passed')}</small><b style={{ color: 'var(--ok)' }}>{p.passedUnits}</b></div>
              <div><small><Icon name="xc" />{t('ui.p.x_failed')}</small><b style={{ color: 'var(--bad)' }}>{p.failedUnits}</b></div>
              <div><small>{t('ui.p.x_remain')}</small><b>{p.remainingUnits}</b></div>
            </div>
          </div>
          <div className="card pad" style={{ display: 'grid', gap: 10 }}>
            <span className="lbl">{t('ui.p.s_t')}</span>
            <dl className="kv">
              <dt>n</dt>
              <dd className="mono">{i.sampling.sampleSize}</dd>
              <dt>Ac / Re</dt>
              <dd className="mono">{i.sampling.acceptanceNumber} / {i.sampling.rejectionNumber}</dd>
              <dt>{t('inspections.sampling.aql')}</dt>
              <dd className="mono">{i.sampling.aql ? `${i.sampling.aql} · ${i.sampling.inspectionLevel}` : '—'}</dd>
            </dl>
            <ServerTag label={`${i.sampling.standard} · ${t('common.server.short')}`} />
            {p.failedUnits >= i.sampling.rejectionNumber && (
              <div className="al bad" style={{ padding: '8px 10px' }}>
                <Icon name="alert" />
                <div className="t" style={{ fontSize: 12 }}>{p.failedUnits} ≥ Re {i.sampling.rejectionNumber}</div>
              </div>
            )}
          </div>
          {IS_MOCK && p.remainingUnits > 0 && (
            <div className="card pad" style={{ display: 'grid', gap: 10, borderStyle: 'dashed' }}>
              <span className="lbl">{t('inspections.exec.mockShortcut')}</span>
              <p className="help" style={{ margin: 0 }}>{t('inspections.exec.mockShortcutBody')}</p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Button size="sm" variant="secondary" loading={mockFill.isPending} onClick={() => mockFill.mutate(undefined)}>{t('inspections.exec.mockFillPass')}</Button>
                <Button size="sm" variant="secondary" loading={mockFill.isPending} onClick={() => mockFill.mutate(unit === 1 ? 2 : unit)}>{t('inspections.exec.mockFillFail')}</Button>
              </div>
            </div>
          )}
        </aside>

        {/* ---- centre: focus card ---- */}
        <section aria-labelledby="char-name">
          <div className={`focus ${vClass}`}>
            <div className="focus-h" style={{ flexWrap: 'wrap', rowGap: 6 }}>
              <span className="cn" style={{ whiteSpace: 'nowrap' }} dir="ltr">{c.code} · {pad2(ci + 1)}/{chars.length}</span>
              <span className={`b ${c.type === 'VARIABLE' ? 'info' : 'neu'}`}><Icon name={c.type === 'VARIABLE' ? 'ruler' : 'checkc'} />{c.type === 'VARIABLE' ? t('ui.p.x_variable') : t('ui.p.x_attribute')}</span>
              {c.photoOnFail && <span className="b warn"><Icon name="camera" />{t('ui.p.x_photoreq')}</span>}
              <span className="sp" style={{ flex: 1 }} />
              <span className="mono muted" style={{ fontSize: 12 }}>{t('ui.p.x_unit')} {pad2(unit)}{u.serial ? ` · ${u.serial}` : ''}</span>
            </div>
            <div className="focus-b">
              <span className="lbl">{t('ui.p.x_char')}</span>
              <div className="ch-name" id="char-name">{c.name}</div>
              <div className="row" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 12.5, alignItems: 'center' }}>
                {statusBadge}
                {entry.recordedAt && <span className="muted"><Icon name="save" size={13} /> {t('inspections.exec.recordedBy', { who: entry.recordedBy ?? '—', time: f.time(entry.recordedAt) })}</span>}
                {entry.corrections.length > 0 && <span className="b info"><Icon name="pen" />{t('inspections.exec.corrected', { n: entry.corrections.length })}</span>}
              </div>

              {miss ? (
                <div className="al warn" style={{ marginTop: 18 }}>
                  <Icon name="help" />
                  <div className="t"><b>{t('enums.result.NOT_MEASURED')}</b><p>{entry.notMeasuredReason}</p></div>
                  {/* Option B (decision 3): measure it now through the existing correction dialog */}
                  <Button size="sm" variant="secondary" onClick={() => setModal('correct')} disabled={!online}>{t('inspections.exec.measureNowBtn')}</Button>
                </div>
              ) : c.type === 'VARIABLE' ? (
                <>
                  <div className="meas">
                    <div className={`meas-in ${vClass}`}>
                      <label className="visually-hidden" htmlFor="meas">{t('inspections.exec.valueLabel', { name: c.name, unit: c.unit ?? '' })}</label>
                      <input
                        id="meas"
                        inputMode="decimal"
                        autoComplete="off"
                        value={recorded ? f.measure(entry.value, dec) : q ? String(q.payload.value ?? '') : draft}
                        placeholder={f.measure(0, dec)}
                        readOnly={recorded || !!q}
                        onChange={(e) => setDraft(e.target.value.replace(/[^\d.,-]/g, ''))}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); recordVariable(); } }}
                        aria-invalid={provisionalOut || !!precisionError || undefined}
                        aria-describedby="measv measp"
                        autoFocus
                      />
                      <span className="u">{c.unit}</span>
                    </div>
                    <div className={`verdict ${vClass}`} id="measv" role="status" aria-live="polite">
                      {recorded ? (
                        <>{fail ? <Icon name="xc" /> : <Icon name="checkc" />}{t(`enums.result.${entry.result!}`)}<small style={fail ? { color: '#fff' } : undefined}>{dlt}</small></>
                      ) : q ? (
                        <><Icon name="sync" />{t('common.queued')}<small>{t('inspections.exec.serverConfirms')}</small></>
                      ) : value != null ? (
                        <>{provisionalOut ? <Icon name="xc" /> : <Icon name="checkc" />}{provisionalOut ? t('ui.p.x_fail') : t('ui.p.x_pass')}<small style={provisionalOut ? { color: '#fff' } : undefined}>{dlt} · {t('inspections.exec.provisional')}</small></>
                      ) : (
                        <small>{t('ui.p.x_awaiting')}</small>
                      )}
                    </div>
                  </div>
                  <div className="row" id="measp" style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12.5, color: 'var(--muted)', marginTop: 10 }}>
                    <span>LSL <b className="mono" style={{ color: 'var(--ink)' }}>{f.measure(c.lsl, dec)}</b></span>
                    <span>{t('ui.p.x_nominal')} <b className="mono" style={{ color: 'var(--ink)' }}>{f.measure(c.nominal, dec)}</b></span>
                    <span>USL <b className="mono" style={{ color: 'var(--ink)' }}>{f.measure(c.usl, dec)}</b></span>
                    <span>{t('ui.f4.ex.unitW')} <b style={{ color: 'var(--ink)' }}>{c.unit}</b></span>
                    <span>{t('ui.f4.ex.res')} <b className="mono" style={{ color: 'var(--ink)' }}>{f.measure(10 ** -dec, dec)}</b></span>
                  </div>
                  {precisionError && <p className="emsg"><Icon name="alert" />{t('inspections.exec.precision', { n: dec })}</p>}
                  {recorded && (
                    <div className="al info" style={{ padding: '10px 12px', marginTop: 12 }}>
                      <Icon name="lock" />
                      <div className="t" style={{ fontSize: 12.5 }}><b>{t('ui.f4.ex.valRec')}</b> · {t('ui.f4.ex.valRecB')}</div>
                      <Button size="sm" variant="secondary" onClick={() => setModal('correct')} disabled={!online}>{t('inspections.exec.correctBtn')}</Button>
                    </div>
                  )}
                  {c.lsl != null && c.usl != null && <ToleranceScale lsl={c.lsl} usl={c.usl} nominal={c.nominal ?? undefined} value={shownValue ?? null} decimals={dec} unit={c.unit ?? ''} />}
                </>
              ) : (
                <>
                  {c.criterion && <p className="ink2" style={{ margin: '12px 0 0', maxWidth: '60ch' }}>{c.criterion}</p>}
                  <div className="pf" role="radiogroup" aria-label={c.name}>
                    {(['PASS', 'FAIL'] as const).map((k) => {
                      const on = (entry.attribute ?? (q?.payload.attribute as string | undefined)) === k;
                      return (
                        <button
                          key={k}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          className={`pfb ${k === 'PASS' ? 'p' : 'f'}${on ? ' on' : ''}`}
                          disabled={!!q || save.isPending}
                          onClick={() => (recorded ? setModal('correct') : recordAttribute(k))}
                        >
                          <Icon name={k === 'PASS' ? 'pass' : 'fail'} />
                          {k === 'PASS' ? t('ui.p.x_pass') : t('ui.p.x_fail')}
                          <small>{k === 'PASS' ? t('ui.f4.ex.keyP') : t('ui.f4.ex.keyF')}</small>
                        </button>
                      );
                    })}
                  </div>
                  {recorded && <p className="help" style={{ margin: 0 }}><Icon name="lock" size={13} /> {t('ui.f4.ex.recAttr')}</p>}
                </>
              )}

              {fail && (
                <div className="failbox" role="alert">
                  <Icon name="octa" className="pulse" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <b>{t('ui.p.x_oos')}</b>
                    <dl className="kv" style={{ marginTop: 8, fontSize: 13 }}>
                      <dt>{t('ui.f4.ex.reason')}</dt>
                      <dd>{c.type === 'VARIABLE' ? (c.usl != null && (entry.value ?? 0) > c.usl ? t('ui.f4.ex.aboveL') : t('ui.f4.ex.belowL')) : t('ui.f4.ex.attrFail')}</dd>
                      {c.type === 'VARIABLE' && (
                        <>
                          <dt>{t('ui.f4.ex.actual')}</dt>
                          <dd className="mono">{f.measure(entry.value, dec)} {c.unit} · {dlt}</dd>
                        </>
                      )}
                    </dl>
                    {c.photoOnFail && <p style={{ margin: '6px 0 0' }}>{t('inspections.exec.photoRequired')}</p>}
                  </div>
                  {entry.defectRef ? (
                    <div className="ok-l"><Icon name="checkc" />{t('ui.p.x_logged')} · <RecordId to={`/defects/${entry.defectRef}`}>{entry.defectRef}</RecordId></div>
                  ) : (
                    <div className="grid" style={{ gap: 6, justifyItems: 'end' }}>
                      <ButtonLink variant="danger" size="lg" to={failLink} icon={<Icon name="defect" />} arrow>{t('ui.p.x_logdef')}</ButtonLink>
                      <small className="muted">{t('ui.f4.ex.returns')} {t('ui.p.x_unit')} {pad2(unit)} · {c.code}</small>
                    </div>
                  )}
                </div>
              )}

              <div className="row" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
                {!recorded && !q && (
                  <Button size="sm" variant="ghost" icon={<Icon name="help" />} onClick={() => setModal('missing')}>{t('ui.f4.ex.cannot')}</Button>
                )}
                {entry.corrections.length > 0 && (
                  <ButtonLink size="sm" variant="ghost" icon={<Icon name="history" />} to={`/inspections/${id}/results`}>{t('ui.f4.ex.corrHist')}</ButtonLink>
                )}
              </div>
            </div>
          </div>
          <div className="navbar">
            <Button variant="secondary" size="lg" icon={<Icon name="back" className="flip" />} onClick={() => goto(unit - 1)} disabled={unit <= 1}>{t('ui.p.x_prevu')}</Button>
            {!recorded && !q && c.type === 'VARIABLE' && (
              <Button variant="ghost" size="lg" icon={<Icon name="save" />} loading={save.isPending} disabled={value == null || !!precisionError} onClick={recordVariable}>{t('ui.p.x_save')}</Button>
            )}
            <span className="sp" style={{ flex: 1 }} />
            <Button variant="primary" size="lg" arrow onClick={nextChar} disabled={ci >= chars.length - 1 && unit >= p.unitsTotal}>{ci < chars.length - 1 ? t('ui.p.x_nextc') : t('ui.p.x_nextu')}</Button>
            <Button variant="brand" size="lg" icon={<Icon name="list" />} onClick={() => nav(`/inspections/${id}/review`)}>{t('ui.p.x_review')}</Button>
          </div>
          <div className="row kbdrow" aria-hidden style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 10, fontSize: 12, color: 'var(--muted)', alignItems: 'center' }}>
            <Icon name="kbd" />
            <span><kbd>{locale === 'ar' ? '→' : '←'}</kbd> <kbd>{locale === 'ar' ? '←' : '→'}</kbd> {t('ui.f4.ex.unit')}</span>
            <span><kbd>↑</kbd> <kbd>↓</kbd> {t('ui.f4.ex.characteristic')}</span>
            <span><kbd>Enter</kbd> {t('ui.f4.ex.next')}</span>
            <span><kbd>P</kbd> <kbd>F</kbd> {t('ui.f4.ex.pf')}</span>
          </div>
        </section>

        {/* ---- right: characteristics + keypad + units ---- */}
        <aside className="sidecol grid">
          <div className="card pad" style={{ display: 'grid', gap: 10 }}>
            <div className="row" style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span className="lbl">{t('ui.p.x_chars')} {pad2(unit)}</span>
              <span className="mono muted" style={{ fontSize: 12 }}>{u.results.filter((r) => r.result && r.result !== 'NOT_MEASURED').length}/{chars.length} {t('ui.f4.ex.recorded')}</span>
            </div>
            <div className="chlist">
              {chars.map((cc, k) => {
                const r = u.results[k]!;
                const qq = queued.get(`${unit}:${cc.id}`);
                return (
                  <button key={cc.id} type="button" className={`chi${k === ci ? ' on' : ''}`} aria-current={k === ci ? 'true' : undefined} onClick={() => goto(unit, cc.id)}>
                    <span className={`cx ${r.result === 'PASS' ? 'ok' : r.result === 'FAIL' ? 'bad' : ''}`} style={r.result === 'NOT_MEASURED' ? { background: 'var(--warn-soft)', color: 'var(--warn)' } : undefined}>
                      {r.result === 'PASS' ? <Icon name="check" /> : r.result === 'FAIL' ? <Icon name="x" /> : r.result === 'NOT_MEASURED' ? '?' : pad2(k + 1)}
                    </span>
                    <span>
                      <b>{cc.name}</b>
                      <small dir="ltr">{cc.type === 'VARIABLE' ? `${f.measure(cc.lsl, cc.decimals)}–${f.measure(cc.usl, cc.decimals)} ${cc.unit ?? ''}` : t('ui.p.x_attribute')}</small>
                    </span>
                    <span className="mv" style={{ color: r.result === 'FAIL' ? 'var(--bad)' : r.result === 'NOT_MEASURED' ? 'var(--warn)' : 'var(--ink2)' }}>
                      {qq ? t('common.queued') : r.result === 'NOT_MEASURED' ? 'n/m' : cc.type === 'VARIABLE' && r.value != null ? f.measure(r.value, cc.decimals) : r.result ? t(`enums.result.${r.result}`) : t('ui.f4.ex.toMeasure')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="card pad keypad-card">
            {c.type === 'VARIABLE' && !recorded && !q && (
              <MeasurementKeypad
                decimalSeparator={locale === 'fr' ? ',' : '.'}
                okLabel={`OK · ${t('ui.p.x_nextc')}`}
                onOk={recordVariable}
                onKey={(k) => setDraft((d) => (k === 'back' ? d.slice(0, -1) : k === '.' && d.includes('.') ? d : d + k))}
              />
            )}
            <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
              <span className="lbl">{t('ui.p.x_units')}</span>
              <UnitGrid units={unitCells} current={unit} onSelect={(n) => goto(n)} />
              <Link to={`/inspections/${id}/results`} className="btn g sm" style={{ justifySelf: 'start' }}>
                <Icon name="grid" /> {t('inspections.exec.matrix')}
              </Link>
            </div>
          </div>
        </aside>
      </div>

      <NotMeasuredDialog open={modal === 'missing'} onClose={() => setModal(null)} pending={save.isPending} onConfirm={(reason) => void submit({ notMeasuredReason: reason }, true)} />
      <CorrectionDialog open={modal === 'correct'} onClose={() => setModal(null)} pending={save.isPending} characteristic={c} entry={entry} parse={parse} onConfirm={correct} />
    </div>
  );
}

function ExecSkeleton() {
  const { t } = useI18n();
  return (
    <div role="status" aria-label={t('states.loading')} className="exec" style={{ paddingBlock: 40 }}>
      {[260, 520, 360].map((h, i) => <div key={i} className="sk" style={{ height: h }} />)}
    </div>
  );
}
