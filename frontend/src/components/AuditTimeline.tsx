import type { ReactNode } from 'react';
import { Icon, Timeline, type TimelineEvent } from '@/design-system';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import type { AuditEvent } from '@/features/inspections/types';
import type { DefectHistoryChange } from '@/features/defects/types';

const ICON: Record<string, { icon: ReactNode; tone: TimelineEvent['tone'] }> = {
  INSPECTION_CREATED: { icon: <Icon name="plus" size={15} />, tone: 'neutral' },
  SAMPLING_CALCULATED: { icon: <Icon name="server" size={15} />, tone: 'info' },
  RESULT_RECORDED: { icon: <Icon name="scan" size={15} />, tone: 'neutral' },
  RESULT_CORRECTED: { icon: <Icon name="pen" size={15} />, tone: 'warn' },
  DEFECT_LOGGED: { icon: <Icon name="defect" size={15} />, tone: 'warn' },
  DEFECT_REPORTED: { icon: <Icon name="defect" size={15} />, tone: 'info' },
  DEFECT_CLASSIFIED: { icon: <Icon name="layers" size={15} />, tone: 'ok' },
  DEFECT_REJECTED: { icon: <Icon name="xc" size={15} />, tone: 'neutral' },
  RECURRENCE_FLAGGED: { icon: <Icon name="layers" size={15} />, tone: 'warn' },
  NCR_INITIATED: { icon: <Icon name="insp" size={15} />, tone: 'info' },
  EVIDENCE_ADDED: { icon: <Icon name="upload" size={15} />, tone: 'neutral' },
  SIGNED: { icon: <Icon name="sign" size={15} />, tone: 'ok' },
  LOT_HELD: { icon: <Icon name="hold" size={15} />, tone: 'bad' },
  LOT_RELEASED: { icon: <Icon name="unlock" size={15} />, tone: 'ok' },
  LOT_ACCEPTED: { icon: <Icon name="checkc" size={15} />, tone: 'ok' },
  INSPECTION_STARTED: { icon: <Icon name="scan" size={15} />, tone: 'info' },
  LOT_PRODUCED: { icon: <Icon name="plus" size={15} />, tone: 'neutral' },
  MOCK_FILL: { icon: <Icon name="mock" size={15} />, tone: 'neutral' },
};

type TimelineInput = Pick<AuditEvent, 'id' | 'at' | 'actor' | 'action' | 'detail' | 'before' | 'after' | 'reason'> & { changes?: DefectHistoryChange[] };

const FIELD_LABEL = {
  severity: 'defects.report.f.severity',
  category: 'defects.filters.category',
  processArea: 'defects.detail.processArea',
  recurrence: 'defects.detail.recurrence',
} as const;

/** Severity and category are always stored with a before value; '—' then means none. */
const BEFORE_ALWAYS_KNOWN = new Set<DefectHistoryChange['field']>(['severity', 'category']);

/**
 * Append-only history. Action codes come from the backend and are translated here. Structured changes (C1) are
 * shown with translated labels; the stored codes are not changed, only how they are displayed.
 */
export function AuditTimeline({ events }: { events: TimelineInput[] }) {
  const { t, tDynamic, dir } = useI18n();
  const f = useFormat();
  const arrow = dir === 'rtl' ? '←' : '→';
  const value = (c: DefectHistoryChange, side: 'before' | 'after'): string => {
    const code = c[side];
    if (!code) return '—';
    if (c.field === 'severity') return tDynamic(`enums.severity.${code}`, code);
    if (c.field === 'recurrence') return tDynamic(`enums.recurrence.${code}`, code);
    return (side === 'before' ? c.beforeLabel : c.afterLabel) ?? code;
  };
  const changeLines = (changes: DefectHistoryChange[]) => (
    <span className="tl-changes" style={{ display: 'block' }}>
      {changes.map((c) => {
        const showBefore = (c.before != null || BEFORE_ALWAYS_KNOWN.has(c.field)) && c.before !== c.after;
        return (
          <small key={c.field} data-change={c.field} style={{ display: 'block', fontSize: 12 }}>
            {t(FIELD_LABEL[c.field])}:{' '}
            {showBefore && (
              <>
                <del style={{ color: 'var(--muted)' }}><bdi>{value(c, 'before')}</bdi></del> {arrow}{' '}
              </>
            )}
            <ins style={{ textDecoration: 'none', fontWeight: 600 }}><bdi>{value(c, 'after')}</bdi></ins>
          </small>
        );
      })}
    </span>
  );
  const detail = (e: TimelineInput) =>
    e.action === 'EVIDENCE_ADDED' && e.detail && /^\d+$/.test(e.detail) ? t('defects.detail.evidenceAdded', { n: Number(e.detail) }) : e.detail;
  return (
    <Timeline
      label={t('components.audit.label')}
      events={events.map((e) => {
        const structured = e.changes && e.changes.length > 0;
        const d = detail(e);
        return {
          id: e.id,
          icon: ICON[e.action]?.icon ?? <Icon name="server" size={15} />,
          tone: ICON[e.action]?.tone ?? 'neutral',
          title: tDynamic(`audit.${e.action}`, e.action),
          meta: (
            <>
              {e.actor}
              {d && (
                <>
                  {' · '}
                  {d === e.detail ? (
                    <bdi dir="ltr" style={{ fontFamily: 'var(--font-mono)' }}>
                      {d}
                    </bdi>
                  ) : (
                    d
                  )}
                </>
              )}
            </>
          ),
          time: f.dateTime(e.at),
          // the raw stored text is shown only for events without structured changes
          before: structured ? undefined : e.before,
          after: structured ? undefined : e.after,
          details: structured ? changeLines(e.changes!) : undefined,
          reason: e.reason ? `${t('components.audit.reason')}${t('common.colon')}${e.reason}` : undefined,
        };
      })}
    />
  );
}
