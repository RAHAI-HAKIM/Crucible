import { Callout, Icon, StateBlock } from '@/design-system';
import { ApiErrorState } from '@/components';
import { useI18n } from '@/i18n';
import { isApiError } from '@/lib/api';
import { isApiMissing, isClosedMeanwhile, isVersionConflict } from '../services/capaErrors';

/** A list that did not load. Without a CAPA API on the server, it says so instead of showing an empty list. */
export function CapaLoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useI18n();
  if (!isApiMissing(error)) return <ApiErrorState error={error} onRetry={onRetry} />;
  return <StateBlock tone="warn" role="status" icon={<Icon name="clock" size={26} />} title={t('capa.unavailable.title')} description={t('capa.unavailable.body')} />;
}

/** Why a write was refused, when it is not about one field. */
export function CapaSaveError({ error }: { error: unknown }) {
  const { t } = useI18n();
  if (isClosedMeanwhile(error)) return <Callout tone="warn" role="alert">{t('capa.errors.closed')}</Callout>;
  if (isVersionConflict(error)) return <Callout tone="warn" role="alert" title={t('states.conflict.title')}>{t('plans.conflict.readAgain')}</Callout>;
  // a service refuses with 400 `permission_denied`, a view with 403
  const denied = isApiError(error) && (error.kind === 'forbidden' || error.code === 'permission_denied');
  const kind = isApiError(error) ? error.kind : undefined;
  return (
    <Callout tone="bad" role="alert">
      {t(denied ? 'capa.errors.denied' : kind === 'not_found' ? 'capa.errors.gone' : kind === 'validation' ? 'capa.errors.refused' : 'capa.errors.saveFailed')}
    </Callout>
  );
}
