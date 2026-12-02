import { Icon, Tag, type IconName, type Tone } from '@/design-system';
import { useI18n } from '@/i18n';
import type { DefectStatus, Recurrence, TriageState } from '@/features/defects/types';
import type { TaskPriority, TaskStatus } from '@/features/inspections/types';
import type { DetectionSource, InspectionOutcome, LotStatus, Severity } from '@/types/domain';

/* Status vocabulary of the design reference: .sev (severity), .b (badge), .st (prefixed lifecycle status).
   Always icon + word, never colour alone (WCAG 1.4.1). Warning level = #8BCBFF, critical = #8B1725. */

const SEV: Record<Severity, [string, IconName]> = { CRITICAL: ['c', 'octa'], MAJOR: ['M', 'tri'], MINOR: ['m', 'minorc'] };
/** Severity: icon + word. `badge` renders it as a bordered badge (detail headers). */
export function SeverityBadge({ severity, size, badge }: { severity: Severity; size?: 'md' | 'lg'; badge?: boolean }) {
  const { t } = useI18n();
  const [cls, icon] = SEV[severity];
  if (badge || size === 'lg') {
    const tone: Tone = severity === 'CRITICAL' ? 'bad' : severity === 'MAJOR' ? 'warn' : 'neutral';
    return (
      <Tag tone={tone} icon={<Icon name={icon} />} size={size}>
        {t(`enums.severity.${severity}`)}
      </Tag>
    );
  }
  return (
    <span className={`sev ${cls}`}>
      <Icon name={icon} />
      {t(`enums.severity.${severity}`)}
    </span>
  );
}

const DST: Record<DefectStatus, [Tone, IconName]> = {
  NEW: ['info', 'plus'],
  CLASSIFIED: ['neutral', 'layers'],
  IN_PROGRESS: ['warn', 'clock'],
  PENDING_VERIFICATION: ['warn', 'eye'],
  VERIFIED: ['ok', 'check'],
  CLOSED: ['ok', 'check'],
  REJECTED: ['neutral', 'x'],
  REOPENED: ['warn', 'history'],
};
export function DefectStatusTag({ status }: { status: DefectStatus }) {
  const { t } = useI18n();
  const [tone, icon] = DST[status];
  return (
    <Tag tone={tone} icon={<Icon name={icon} />} prefix="DEF">
      {t(`enums.defectStatus.${status}`)}
    </Tag>
  );
}

const TRI: Record<TriageState, [Tone, IconName]> = { AWAITING: ['info', 'clock'], DONE: ['ok', 'layers'], REJECTED: ['neutral', 'x'] };
export function TriageTag({ triage }: { triage: TriageState }) {
  const { t } = useI18n();
  const [tone, icon] = TRI[triage];
  return (
    <Tag tone={tone} icon={<Icon name={icon} />}>
      {t(`enums.triage.${triage}`)}
    </Tag>
  );
}

const LOT: Record<LotStatus, [Tone, IconName]> = {
  AWAITING: ['info', 'clock'],
  IN_INSPECTION: ['warn', 'insp'],
  ACCEPTED: ['ok', 'checkc'],
  HELD: ['bad', 'hold'],
  CLOSED: ['neutral', 'lock'],
  IN_PRODUCTION: ['neutral', 'factory'],
  RELEASED: ['ok', 'unlock'],
};
export function LotStatusTag({ status }: { status: LotStatus }) {
  const { t } = useI18n();
  const [tone, icon] = LOT[status];
  return (
    <Tag tone={tone} icon={<Icon name={icon} />} prefix="LOT">
      {t(`enums.lotStatus.${status}`)}
    </Tag>
  );
}

/** Hatched HOLD block (.b.hold). */
export function HoldTag() {
  const { t } = useI18n();
  return (
    <Tag hold icon={<Icon name="hold" />}>
      {t('common.hold')}
    </Tag>
  );
}

const OUT: Record<InspectionOutcome, [Tone, IconName]> = { ACCEPTED: ['ok', 'checkc'], REJECTED: ['bad', 'xc'], PENDING: ['warn', 'clock'] };
export function OutcomeTag({ outcome, prefix }: { outcome: InspectionOutcome; prefix?: boolean }) {
  const { t } = useI18n();
  const [tone, icon] = OUT[outcome];
  return (
    <Tag tone={tone} icon={<Icon name={icon} />} prefix={prefix ? 'INS' : undefined}>
      {t(`enums.outcome.${outcome}`)}
    </Tag>
  );
}

const TASK: Record<TaskStatus, [Tone, IconName]> = {
  PENDING: ['neutral', 'clock'],
  ASSIGNED: ['info', 'user'],
  IN_PROGRESS: ['warn', 'play'],
  OVERDUE: ['bad', 'alert'],
  COMPLETED: ['ok', 'checkc'],
};
export function TaskStatusTag({ status }: { status: TaskStatus }) {
  const { t } = useI18n();
  const [tone, icon] = TASK[status];
  return (
    <Tag tone={tone} icon={<Icon name={icon} />} prefix="TSK">
      {t(`enums.taskStatus.${status}`)}
    </Tag>
  );
}

export function PriorityTag({ priority }: { priority: TaskPriority }) {
  const { t } = useI18n();
  return (
    <Tag tone={priority === 'HIGH' ? 'bad' : 'neutral'} icon={priority === 'HIGH' ? <Icon name="up" /> : undefined}>
      {t(`enums.priority.${priority}`)}
    </Tag>
  );
}

export function SourceTag({ source }: { source: DetectionSource }) {
  const { t } = useI18n();
  return (
    <Tag tone={source === 'INSPECTION' ? 'info' : 'neutral'} icon={<Icon name={source === 'INSPECTION' ? 'insp' : 'factory'} />}>
      {t(`enums.source.${source}`)}
    </Tag>
  );
}

export function RecurrenceTag({ recurrence }: { recurrence: Recurrence }) {
  const { t } = useI18n();
  if (recurrence === 'NOT_ASSESSED' || recurrence === 'NONE') return <span>{t(`enums.recurrence.${recurrence}`)}</span>;
  return (
    <Tag tone={recurrence === 'CONFIRMED' ? 'bad' : 'warn'} icon={<Icon name="history" />}>
      {t(`enums.recurrence.${recurrence}`)}
    </Tag>
  );
}
