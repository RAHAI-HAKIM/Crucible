import { Link } from 'react-router';
import { OFFLINE_QUEUE_ENABLED } from '@/lib/api/config';
import { useAuth } from '@/features/auth';
import { Icon, type IconName } from '@/design-system';
import { useI18n } from '@/i18n';
import { useConnectivityState } from '@/lib/offline';

const LOOK: Record<string, [string, IconName]> = {
  online: ['ok', 'cloudok'],
  offline: ['off', 'wifioff'],
  queued: ['off', 'cloud'],
  syncing: ['busy', 'sync'],
  failed: ['fail', 'cloudx'],
};

/** Global online / offline / queued / syncing / failed indicator with unsynchronised count (§5.7), as the reference .sync chip. */
export function ConnectivityChip() {
  const { t } = useI18n();
  const { state, unsynced } = useConnectivityState();
  const { can } = useAuth();
  const [cls, icon] = LOOK[state] ?? ['ok', 'cloudok'];
  const label = `${t(`shell.net.${state}`)}${unsynced ? ` · ${t('shell.net.unsynced', { n: unsynced })}` : ''}`;
  const body = (
    <>
      <Icon name={icon} className={state === 'syncing' ? 'spin' : undefined} />
      <span>{t(`shell.net.${state}`)}</span>
      {unsynced > 0 && (
        <span className="q">
          <span>{unsynced}</span>
        </span>
      )}
    </>
  );
  // The Sync Center replays and discards queued inspection results and defect reports, so it opens only for
  // users who can produce them (inspection.execute; same roles as defect.report). Others see the status only.
  // With the offline queue off (decision 52) the chip is a status only, unless items queued earlier wait on this device.
  if (!can('inspection.execute') || (!OFFLINE_QUEUE_ENABLED && unsynced === 0))
    return (
      <span className={`sync ${cls}`} role="status" aria-label={label}>
        {body}
      </span>
    );
  return (
    <Link to="/inspections/sync" className={`sync ${cls}`} style={{ textDecoration: 'none' }} aria-label={label}>
      {body}
    </Link>
  );
}
