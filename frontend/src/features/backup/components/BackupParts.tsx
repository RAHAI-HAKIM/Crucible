import { Icon, Tag } from '@/design-system';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { durationSeconds, safeLabel, shownStatus, shownTest } from '../rules';
import type { BackupLocation, BackupRun, RestoreTest } from '../types';

const STATUS = {
  scheduled: { tone: 'neutral', icon: 'clock' }, running: { tone: 'info', icon: 'refresh' }, completed: { tone: 'ok', icon: 'check' },
  failed: { tone: 'bad', icon: 'x' }, unknown: { tone: 'warn', icon: 'help' },
} as const;

export function RunStatusTag({ run }: { run: Pick<BackupRun, 'status' | 'finishedAt'> }) {
  const { t } = useI18n();
  const s = shownStatus(run);
  return <Tag tone={STATUS[s].tone} icon={<Icon name={STATUS[s].icon} size={13} />}>{t(`backup.status.${s}`)}</Tag>;
}

export function RestoreTestText({ test }: { test: RestoreTest | null | undefined }) {
  const { t } = useI18n();
  const f = useFormat();
  return <>{t(`backup.test.${shownTest(test)}`, { at: f.date(test?.at) })}</>;
}

/** A name for people. Long names wrap; a name that may hold a secret is not shown. */
export function LocationText({ location }: { location: BackupLocation | null }) {
  const { t } = useI18n();
  if (!location?.label) return <>{t('backup.notProvided')}</>;
  const label = safeLabel(location.label);
  return label === null ? <>{t('backup.locationHidden')}</> : <bdi style={{ overflowWrap: 'anywhere' }}>{label}</bdi>;
}

/** A sentence with a reference in it. The reference stays in one piece and in reading order in Arabic. `text` receives a marker. */
export function WithRef({ text, value }: { text: (marker: string) => string; value: string }) {
  const [before, ...after] = text('\uFFFC').split('\uFFFC');
  return <>{before}<bdi style={{ display: 'inline-block', overflowWrap: 'anywhere' }}>{value}</bdi>{after.join('')}</>;
}

export function DurationText({ run }: { run: Pick<BackupRun, 'startedAt' | 'finishedAt'> }) {
  const { t } = useI18n();
  const s = durationSeconds(run);
  if (s === null) return <>—</>;
  const minutes = Math.floor(s / 60);
  return <span style={{ whiteSpace: 'nowrap' }}>{s >= 3600 ? t('backup.durationLong', { h: Math.floor(s / 3600), m: minutes % 60 }) : t('backup.durationShort', { m: minutes, s: s % 60 })}</span>;
}
