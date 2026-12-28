import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Icon, PageHeader } from '@/design-system';
import { PageSkeleton } from '@/components';
import { useUnsavedGuard } from '@/features/inspection-plans/hooks/useUnsavedGuard';
import { useI18n } from '@/i18n';
import { BackupLoadError } from '../components/BackupErrors';
import { HistorySection } from '../components/HistorySection';
import { OverviewSection } from '../components/OverviewSection';
import { RestoreSection } from '../components/RestoreSection';
import { RetentionSection } from '../components/RetentionSection';
import { ScheduleSection } from '../components/ScheduleSection';
import { useBackupSettings } from '../hooks/useBackup';
import { backupKeys } from '../services/backupService';

/** F18: shows what the server says about backups and changes its settings. The server decides who may read or change them. */
export function BackupSettingsPage() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const q = useBackupSettings();
  const [scheduleDirty, setScheduleDirty] = useState(false);
  const [retentionDirty, setRetentionDirty] = useState(false);
  const guard = useUnsavedGuard(scheduleDirty || retentionDirty);
  const s = q.data;
  // an earlier answer stays on screen, but it no longer proves the present state
  const stale = q.isError;

  return (
    <>
      <PageHeader
        eyebrow={t('backup.eyebrow')}
        title={t('backup.title')}
        lead={t('backup.lead')}
        actions={s && <Button icon={<Icon name="refresh" />} loading={q.isFetching} onClick={() => void qc.invalidateQueries({ queryKey: backupKeys.all })}>{t('backup.refresh')}</Button>}
      />
      {q.isError && <BackupLoadError error={q.error} onRetry={() => void q.refetch()} />}
      {q.isPending && <PageSkeleton />}
      {s && (
        <>
          <OverviewSection settings={s} stale={stale} />
          <ScheduleSection schedule={s.schedule} canEdit={s.allowedActions.canEditSchedule} canDisable={s.allowedActions.canDisableSchedule} onDirty={setScheduleDirty} />
          <HistorySection location={s.location} />
          <RestoreSection restore={s.restore} canRestore={s.allowedActions.canRestore} stale={stale} />
          <RetentionSection retention={s.retention} canEdit={s.allowedActions.canEditRetention} onDirty={setRetentionDirty} />
        </>
      )}
      {guard.dialog}
    </>
  );
}
