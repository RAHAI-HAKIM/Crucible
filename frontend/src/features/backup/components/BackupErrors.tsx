import { Callout, Icon, StateBlock } from '@/design-system';
import { ApiErrorState } from '@/components';
import { useI18n } from '@/i18n';
import { isApiError } from '@/lib/api';
import { isApiMissing, isNotSent } from '../services/backupErrors';

/** Without a backup API on the server, it says so. It never suggests that a backup exists. */
export function BackupLoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useI18n();
  if (!isApiMissing(error)) return <ApiErrorState error={error} onRetry={onRetry} />;
  return <StateBlock tone="warn" role="status" icon={<Icon name="clock" size={26} />} title={t('backup.unavailable.title')} description={t('backup.unavailable.body')} />;
}

/** Why a setting was not saved, when it is not about one field. */
export function BackupSaveError({ error }: { error: unknown }) {
  const { t } = useI18n();
  const api = isApiError(error) ? error : undefined;
  // a service refuses with 400 `permission_denied`, a view with 403
  const denied = api?.kind === 'forbidden' || api?.code === 'permission_denied';
  return (
    <Callout tone="bad" role="alert">
      {t(isNotSent(error) ? 'backup.errors.notSent' : denied ? 'backup.errors.denied' : api?.kind === 'validation' ? 'backup.errors.refused' : 'backup.errors.saveFailed')}
    </Callout>
  );
}

/** One part that the server does not offer, while the others work. */
export function NotProvided({ children }: { children?: string }) {
  const { t } = useI18n();
  return <p className="muted" style={{ margin: 0 }}>{children ?? t('backup.notProvided')}</p>;
}
