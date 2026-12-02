import type { ReactNode } from 'react';
import { Icon, Timeline, type TimelineEvent } from '@/design-system';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import type { AuditEvent } from '@/features/inspections/types';

const ICON: Record<string, { icon: ReactNode; tone: TimelineEvent['tone'] }> = {
  INSPECTION_CREATED: { icon: <Icon name="plus" size={15} />, tone: 'neutral' },
  SAMPLING_CALCULATED: { icon: <Icon name="server" size={15} />, tone: 'info' },
  RESULT_RECORDED: { icon: <Icon name="scan" size={15} />, tone: 'neutral' },
  RESULT_CORRECTED: { icon: <Icon name="pen" size={15} />, tone: 'warn' },
  DEFECT_LOGGED: { icon: <Icon name="defect" size={15} />, tone: 'warn' },
  DEFECT_REPORTED: { icon: <Icon name="defect" size={15} />, tone: 'info' },
  DEFECT_CLASSIFIED: { icon: <Icon name="layers" size={15} />, tone: 'ok' },
  DEFECT_REJECTED: { icon: <Icon name="xc" size={15} />, tone: 'neutral' },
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

/** Append-only history. Action codes come from the backend and are translated here. */
export function AuditTimeline({ events }: { events: Array<Pick<AuditEvent, 'id' | 'at' | 'actor' | 'action' | 'detail' | 'before' | 'after' | 'reason'>> }) {
  const { t, tDynamic } = useI18n();
  const f = useFormat();
  return (
    <Timeline
      label={t('components.audit.label')}
      events={events.map((e) => ({
        id: e.id,
        icon: ICON[e.action]?.icon ?? <Icon name="server" size={15} />,
        tone: ICON[e.action]?.tone ?? 'neutral',
        title: tDynamic(`audit.${e.action}`, e.action),
        meta: (
          <>
            {e.actor}
            {e.detail && (
              <>
                {' · '}
                <bdi dir="ltr" style={{ fontFamily: 'var(--font-mono)' }}>
                  {e.detail}
                </bdi>
              </>
            )}
          </>
        ),
        time: f.dateTime(e.at),
        before: e.before,
        after: e.after,
        reason: e.reason ? `${t('components.audit.reason')}: ${e.reason}` : undefined,
      }))}
    />
  );
}
