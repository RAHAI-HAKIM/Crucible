import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import {
  Button, ButtonLink, ClearFilters, DataTable, FilterBar, FilterSelect, Icon, IconButton, PageHeader, Pagination, SearchInput,
  StateBlock, useToast, type Column, type IconName, type SortState,
} from '@/design-system';
import {
  ApiErrorState, DefectStatusTag, HoldTag, MockDataPill, RecordId, RecurrenceTag, SeverityBadge, SourceTag, TriageTag,
} from '@/components';
import { useAuth } from '@/features/auth';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { useDefectCatalogue, useDefects } from '../hooks/useDefectQueries';
import { defectService } from '../services/defectService';
import { useShiftLabel } from '../shiftLabel';
import type { DefectListParams, DefectPreset, DefectSummary } from '../types';

const PRESETS: DefectPreset[] = ['all', 'mine', 'critical', 'held', 'inspection', 'routine', 'recurrence'];
const INITIAL: DefectListParams = { preset: 'all', q: '', severity: 'all', status: 'all', category: 'all', line: 'all', shift: 'all', period: 'all', ordering: '-detectedAt', page: 1 };
const STATUSES = ['NEW', 'CLASSIFIED', 'IN_PROGRESS', 'PENDING_VERIFICATION', 'VERIFIED', 'CLOSED', 'REJECTED', 'REOPENED'] as const;

/** Server expects absent params, not "all". */
const toQuery = (p: DefectListParams): DefectListParams =>
  Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v === 'all' || v === '' ? undefined : v])) as DefectListParams;

/** F5.0 — Defect inbox: everything reported, newest first, with triage presets. */
export function DefectInboxPage() {
  const { t } = useI18n();
  const shiftLabel = useShiftLabel();
  const f = useFormat();
  const nav = useNavigate();
  const toast = useToast();
  const { can } = useAuth();
  const [sp] = useSearchParams();
  // Drilldowns (dashboard Pareto, lot pages) arrive with ?category= / ?lot= / ?preset=
  const [p, setP] = useState<DefectListParams>(() => ({
    ...INITIAL,
    q: sp.get('q') ?? '',
    category: sp.get('category') ?? 'all',
    lot: sp.get('lot') ?? undefined,
    preset: (PRESETS as string[]).includes(sp.get('preset') ?? '') ? (sp.get('preset') as DefectPreset) : 'all',
  }));
  const [selected, setSelected] = useState<DefectSummary | null>(null);
  const [exporting, setExporting] = useState(false);
  const q = useDefects(toQuery(p));
  const cat = useDefectCatalogue();
  const set = (patch: Partial<DefectListParams>) => setP((x) => ({ ...x, page: 1, ...patch }));
  const sort: SortState = { key: (p.ordering ?? '-detectedAt').replace('-', ''), dir: p.ordering?.startsWith('-') ? 'desc' : 'asc' };
  const all = t('common.filters.all');
  const filtered = p.severity !== 'all' || p.status !== 'all' || p.category !== 'all' || p.line !== 'all' || p.shift !== 'all' || p.period !== 'all' || !!p.q;
  const sum = q.data?.summary;

  const open = (r: DefectSummary) => {
    if (window.matchMedia('(max-width: 1180px)').matches) nav(`/defects/${r.ref}`);
    else setSelected((x) => (x?.ref === r.ref ? null : r));
  };

  const doExport = async () => {
    setExporting(true);
    try {
      const res = await defectService.exportCsv(toQuery({ ...p, page: undefined }));
      const url = URL.createObjectURL(new Blob([res.content], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      a.click();
      URL.revokeObjectURL(url);
      toast.show('ok', t('defects.inbox.exported'), res.filename);
    } catch {
      toast.show('bad', t('defects.inbox.exportFailed'), t('states.error.body'));
    } finally {
      setExporting(false);
    }
  };

  const columns: Column<DefectSummary>[] = [
    { id: 'ref', header: t('defects.cols.ref'), sortKey: 'ref', primary: true, cell: (r) => <b className="id">{r.ref}</b> },
    { id: 'title', header: t('defects.cols.defect'), two: true, cell: (r) => <><b>{r.title}</b><small className="id">{r.code}</small></> },
    { id: 'sev', header: t('defects.cols.severity'), sortKey: 'severity', cell: (r) => <SeverityBadge severity={r.severity} /> },
    { id: 'status', header: t('defects.cols.status'), sortKey: 'status', cell: (r) => <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}><DefectStatusTag status={r.status} />{r.recurrence === 'POSSIBLE' || r.recurrence === 'CONFIRMED' ? <RecurrenceTag recurrence={r.recurrence} /> : null}</span> },
    { id: 'lot', header: t('defects.cols.lot'), sortKey: 'lot', cell: (r) => (r.lot ? <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}><span className="id">{r.lot.code}</span>{r.lot.held && <HoldTag />}</span> : <span className="muted">—</span>) },
    { id: 'det', header: t('defects.detail.detected'), sortKey: 'detectedAt', two: true, cell: (r) => <><b className="mono" style={{ fontWeight: 500, fontSize: 12.5 }}>{f.dateTime(r.detectedAt)}</b><small>{f.relative(r.detectedAt)}</small></> },
    { id: 'qty', header: t('defects.cols.qty'), sortKey: 'quantity', align: 'num', hideOnMobile: true, cell: (r) => f.number(r.quantity) },
    { id: 'where', header: t('defects.cols.where'), hideOnMobile: true, two: true, cell: (r) => <><b style={{ fontWeight: 500 }}>{r.line.name}</b><small><span className="id">{r.station}</span> · {shiftLabel(r.shift.name)}</small></> },
    { id: 'cat', header: t('ui.p.df_filt_cat'), hideOnMobile: true, cell: (r) => (r.category ? <span style={{ fontSize: 12.5 }}>{r.category.name}</span> : <span className="muted" style={{ fontSize: 12 }}>{t('defects.unclassified')}</span>) },
    { id: 'src', header: t('defects.cols.source'), hideOnMobile: true, cell: (r) => <SourceTag source={r.source} /> },
  ];

  const presetCount = (k: DefectPreset) =>
    !sum ? undefined : k === 'mine' ? sum.awaitingTriage : k === 'critical' ? sum.criticalOpen : k === 'held' ? sum.onHeldLots : k === 'recurrence' ? sum.possibleRecurrence : undefined;

  const sumCell = (k: DefectPreset, label: string, icon: IconName, color: string | undefined, help: string, value: number | undefined) => (
    <div
      className={p.preset === k ? 'hl' : undefined}
      role="button"
      tabIndex={0}
      aria-pressed={p.preset === k}
      style={{ cursor: 'pointer' }}
      onClick={() => set({ preset: p.preset === k ? 'all' : k })}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); set({ preset: p.preset === k ? 'all' : k }); } }}
    >
      <span className="lbl"><Icon name={icon} size={12} /> {label}</span>
      <b style={color && p.preset !== k ? { color: `var(--${color})` } : undefined}>{value != null ? f.number(value) : '…'}</b>
      <small className="muted" style={{ display: 'block', fontSize: 12, marginTop: 4 }}>{help}</small>
    </div>
  );

  return (
    <>
      <PageHeader
        crumbsLabel={t('shell.breadcrumbs')}
        crumbs={[{ label: t('ui.p.nav_def'), to: '/defects' }, { label: t('ui.p.df_inbox') }]}
        code="F5.0"
        eyebrow={t('ui.p.df_eyebrow')}
        title={t('ui.p.df_inbox')}
        title2={t('ui.f5.in.t2')}
        lead={t('ui.f5.in.lede')}
        actions={
          <>
            {can('defect.export') && <Button variant="secondary" icon={<Icon name="download" />} onClick={() => void doExport()} loading={exporting}>{t('defects.inbox.export')}</Button>}
            {can('defect.report') && <ButtonLink variant="brand" to="/defects/new" icon={<Icon name="plus" />}>{t('ui.p.df_new')}</ButtonLink>}
          </>
        }
      />
      <div className="samp dsum" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))', marginBottom: 14 }} role="group" aria-label={t('defects.inbox.summaryLabel')}>
        {sumCell('mine', t('ui.f5.in.await'), 'clock', 'info', t('ui.f5.in.awaitH'), sum?.awaitingTriage)}
        {sumCell('critical', t('ui.f5.in.crit'), 'octa', 'bad', t('ui.f5.in.critH'), sum?.criticalOpen)}
        {sumCell('held', t('ui.f5.in.held'), 'hold', 'bad', t('ui.f5.in.heldH'), sum?.onHeldLots)}
        {sumCell('recurrence', t('ui.f5.in.rec'), 'history', 'warn', t('ui.f5.in.recH'), sum?.possibleRecurrence)}
      </div>
      <div className="seg" role="tablist" aria-label={t('ui.f5.in.saved')} style={{ marginBottom: 12, flexWrap: 'wrap', height: 'auto' }}>
        {PRESETS.map((k) => {
          const c = presetCount(k);
          return (
            <button key={k} type="button" role="tab" aria-selected={p.preset === k} className={p.preset === k ? 'on' : undefined} onClick={() => set({ preset: k })}>
              {t(`defects.presets.${k}`)}
              {c != null && c > 0 ? ` · ${c}` : ''}
            </button>
          );
        })}
      </div>
      <FilterBar end={<><ClearFiltersMaybe show={filtered || p.preset !== 'all'} onClick={() => { setP(INITIAL); setSelected(null); }} label={t('common.filters.clear')} /><span className="mono muted" style={{ fontSize: 12 }}>{q.data ? `${q.data.results.length} / ${q.data.count}` : '…'}</span><MockDataPill /></>}>
        <SearchInput value={p.q ?? ''} onChange={(v) => set({ q: v })} placeholder={t('defects.inbox.search')} label={t('common.search')} />
        <FilterSelect label={t('ui.p.df_filt_sev')} value={p.severity ?? 'all'} onChange={(v) => set({ severity: v })} options={[{ value: 'all', label: all }, ...(['CRITICAL', 'MAJOR', 'MINOR'] as const).map((x) => ({ value: x, label: t(`enums.severity.${x}`) }))]} />
        <FilterSelect label={t('ui.p.df_filt_status')} value={p.status ?? 'all'} onChange={(v) => set({ status: v })} options={[{ value: 'all', label: all }, ...STATUSES.map((x) => ({ value: x, label: t(`enums.defectStatus.${x}`) }))]} />
        <FilterSelect label={t('ui.p.df_filt_cat')} value={p.category ?? 'all'} onChange={(v) => set({ category: v })} options={[{ value: 'all', label: all }, ...(cat.data?.categories ?? []).map((c) => ({ value: c.id, label: c.name }))]} />
        <FilterSelect label={t('common.filters.line')} value={p.line ?? 'all'} onChange={(v) => set({ line: v })} options={[{ value: 'all', label: all }, ...(cat.data?.lines ?? []).map((c) => ({ value: c.id, label: c.name }))]} />
        <FilterSelect label={t('common.filters.shift')} value={p.shift ?? 'all'} onChange={(v) => set({ shift: v })} options={[{ value: 'all', label: all }, ...(cat.data?.shifts ?? []).map((c) => ({ value: c.id, label: shiftLabel(c.name) }))]} />
        <FilterSelect label={t('defects.filters.period')} value={p.period ?? 'all'} onChange={(v) => set({ period: v })} options={[{ value: 'all', label: all }, ...(['24h', '7d', '30d'] as const).map((x) => ({ value: x, label: t(`defects.filters.periods.${x}`) }))]} />
      </FilterBar>
      {q.isError && !q.data ? (
        <ApiErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <div className="grid dsplit" style={{ gridTemplateColumns: selected ? 'minmax(0,1fr) 320px' : 'minmax(0,1fr)', alignItems: 'start', gap: 16 }}>
          <div className="card">
            <DataTable
              caption={t('ui.p.df_inbox')}
              columns={columns.filter((c) => !(selected ? ['cat', 'where', 'src', 'qty'] : ['cat', 'src']).includes(c.id))}
              rows={q.data?.results}
              rowKey={(r) => r.ref}
              loading={q.isPending}
              sort={sort}
              onSortChange={(x) => set({ ordering: `${x.dir === 'desc' ? '-' : ''}${x.key}` })}
              onRowClick={open}
              selectedKey={selected?.ref ?? null}
              rowFlag={(r) => (r.severity === 'CRITICAL' && r.status !== 'REJECTED' && r.status !== 'CLOSED' ? 'bad' : undefined)}
              empty={
                <StateBlock
                  title={filtered || p.preset !== 'all' ? t('ui.p.df_empty_t') : t('defects.inbox.empty')}
                  description={filtered || p.preset !== 'all' ? t('common.filters.emptyHelp') : t('defects.inbox.emptyHelp')}
                  actions={filtered || p.preset !== 'all' ? <ClearFilters onClick={() => setP(INITIAL)}>{t('common.filters.clear')}</ClearFilters> : undefined}
                />
              }
              footer={
                q.data && q.data.count > 0 ? (
                  <Pagination
                    page={q.data.page}
                    pageSize={q.data.pageSize}
                    count={q.data.count}
                    onPageChange={(page) => setP((x) => ({ ...x, page }))}
                    summary={t('common.pagination.summary', { from: (q.data.page - 1) * q.data.pageSize + 1, to: Math.min(q.data.count, q.data.page * q.data.pageSize), total: q.data.count })}
                    prevLabel={t('common.pagination.prev')}
                    nextLabel={t('common.pagination.next')}
                  />
                ) : undefined
              }
            />
          </div>
          {selected && (
            <aside className="card dprev" aria-label={t('ui.f5.in.prev')} style={{ position: 'sticky', top: 84 }}>
              <div className="card-h">
                <b className="id">{selected.ref}</b>
                <span className="sp" />
                <IconButton label={t('ui.f5.in.close')} onClick={() => setSelected(null)}><Icon name="x" /></IconButton>
              </div>
              <div className="card-b grid" style={{ gap: 12 }}>
                <div className="row" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <SeverityBadge severity={selected.severity} badge />
                  <TriageTag triage={selected.triage} />
                  <DefectStatusTag status={selected.status} />
                </div>
                <div>
                  <b style={{ fontSize: 16, display: 'block' }}>{selected.title}</b>
                  <span className="id muted" style={{ fontSize: 12 }}>{selected.code}</span>
                </div>
                {selected.lot?.held && (
                  <div className="al bad">
                    <Icon name="hold" />
                    <div className="t"><b><span className="id">{selected.lot.code}</span> · {t('ui.f5.in.onhold')}</b><p>{t('ui.f5.in.qmRel')}</p></div>
                  </div>
                )}
                <dl className="kv">
                  <dt>{t('ui.p.df_filt_cat')}</dt><dd>{selected.category?.name ?? t('defects.unclassified')}</dd>
                  <dt>{t('defects.cols.qty')}</dt><dd className="num">{f.number(selected.quantity)}</dd>
                  <dt>{t('defects.cols.lot')}</dt><dd>{selected.lot ? <RecordId to={`/lots/${selected.lot.code}`}>{selected.lot.code}</RecordId> : '—'}</dd>
                  <dt>{t('defects.cols.where')}</dt><dd>{selected.line.name} · <span className="id">{selected.station}</span></dd>
                  <dt>{t('common.filters.shift')}</dt><dd>{shiftLabel(selected.shift.name)}</dd>
                  <dt>{t('defects.cols.source')}</dt><dd><SourceTag source={selected.source} /></dd>
                  {selected.inspectionRef && <><dt>{t('ui.p.col_insp')}</dt><dd><RecordId to={`/inspections/${selected.inspectionRef}`}>{selected.inspectionRef}</RecordId></dd></>}
                  <dt>{t('defects.detail.detected')}</dt><dd>{f.dateTime(selected.detectedAt)} <small className="muted">· {f.relative(selected.detectedAt)}</small></dd>
                  <dt>{t('defects.detail.reporter')}</dt><dd>{selected.reportedBy.name}</dd>
                  <dt>{t('ui.f5.in.rec')}</dt><dd><RecurrenceTag recurrence={selected.recurrence} /></dd>
                  {selected.ncrRef && <><dt>{t('defects.detail.ncr')}</dt><dd><RecordId to={`/ncr/${selected.ncrRef}`}>{selected.ncrRef}</RecordId></dd></>}
                </dl>
                <div><span className="lbl">{t('ui.f5.in.ev')} · {selected.photoCount}/5</span>{selected.photoCount === 0 && <p className="muted" style={{ fontSize: 12.5, margin: '6px 0 0' }}>{t('ui.f5.in.noPhoto')}</p>}</div>
                <div className="grid" style={{ gap: 8 }}>
                  <ButtonLink variant="primary" block to={`/defects/${selected.ref}`} icon={<Icon name="eye" />}>{t('ui.f5.in.open')}</ButtonLink>
                  {can('defect.triage') && selected.status === 'NEW' && <ButtonLink variant="secondary" block to={`/defects/${selected.ref}?tab=triage`} icon={<Icon name="layers" />}>{t('ui.f5.in.triage')}</ButtonLink>}
                  {!can('defect.triage') && selected.status === 'NEW' && <p className="help" style={{ margin: 0 }}><Icon name="lock" size={13} /> {t('ui.f5.in.qmTri')}</p>}
                </div>
              </div>
            </aside>
          )}
        </div>
      )}
      {can('defect.report') && (
        <Link to="/defects/new" className="fab" aria-label={t('ui.p.df_new')}><Icon name="plus" /></Link>
      )}
    </>
  );
}

function ClearFiltersMaybe({ show, onClick, label }: { show: boolean; onClick: () => void; label: string }) {
  return show ? <Button size="sm" variant="ghost" icon={<Icon name="refresh" />} onClick={onClick}>{label}</Button> : null;
}
