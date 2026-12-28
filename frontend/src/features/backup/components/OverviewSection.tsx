import { Callout, KeyValue, Section } from '@/design-system';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { shownHealth, shownStatus } from '../rules';
import type { BackupSettings } from '../types';
import { LocationText, RestoreTestText } from './BackupParts';

const HEALTH = {
  ok: { tone: 'ok', key: 'backup.health.ok' }, late: { tone: 'warn', key: 'backup.health.late' }, failed: { tone: 'bad', key: 'backup.health.failed' },
  not_configured: { tone: 'bad', key: 'backup.health.notConfigured' }, unknown: { tone: 'warn', key: 'backup.health.unknown' },
} as const;

export function OverviewSection({ settings: s, stale }: { settings: BackupSettings; stale: boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  const health = shownHealth(s, stale);
  const last = s.lastCompleted && shownStatus(s.lastCompleted) === 'completed' ? s.lastCompleted : null;
  return (
    <Section id="overview" title={t('backup.sections.overview')}>
      <div className="grid" style={{ gap: 14 }}>
        <Callout tone={HEALTH[health].tone} role="status" title={t(HEALTH[health].key)}>
          {t(health === 'ok' ? 'backup.completedHelp' : 'backup.health.unknownHelp')}
        </Callout>
        <KeyValue
          items={[
            { label: t('backup.lastCompleted'), value: last ? f.dateTimeFull(last.finishedAt) : t('backup.none') },
            ...(last ? [{ label: t('backup.test.label'), value: <RestoreTestText test={last.restoreTest} /> }] : []),
            { label: t('backup.nextRun'), value: s.nextRunAt === undefined ? t('backup.notProvided') : s.nextRunAt ? f.dateTimeFull(s.nextRunAt) : t('backup.noNext') },
          ]}
        />
        {/* on its own line: a path can be long */}
        <div style={{ fontSize: 13 }}>
          <div className="muted">{t('backup.location')}</div>
          <b><LocationText location={s.location} /></b>
        </div>
        {s.location && s.location.separateHost !== true && (
          <Callout tone="warn">{t(s.location.separateHost === false ? 'backup.locationSame' : 'backup.locationUnknown')}</Callout>
        )}
      </div>
    </Section>
  );
}
