import { Link } from 'react-router';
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
  const [cls, icon] = LOOK[state] ?? ['ok', 'cloudok'];
  return (
    <Link
      to="/inspections/sync"
      className={`sync ${cls}`}
      style={{ textDecoration: 'none' }}
      aria-label={`${t(`shell.net.${state}`)}${unsynced ? ` · ${t('shell.net.unsynced', { n: unsynced })}` : ''}`}
    >
      <Icon name={icon} className={state === 'syncing' ? 'spin' : undefined} />
      <span>{t(`shell.net.${state}`)}</span>
      {unsynced > 0 && (
        <span className="q">
          <span>{unsynced}</span>
        </span>
      )}
    </Link>
  );
}
