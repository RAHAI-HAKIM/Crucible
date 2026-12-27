import { Callout } from '@/design-system';
import { useI18n } from '@/i18n';
import { isApiError } from '@/lib/api';
import { isStatusChanged, isVersionConflict } from '../services/planErrors';

/** Why a write was refused, when it is not about one field. */
export function PlanSaveError({ error, right = 'edit' }: { error: unknown; right?: 'edit' | 'approve' }) {
  const { t } = useI18n();
  if (isStatusChanged(error)) return <Callout tone="warn" role="alert">{t('plans.errors.statusChanged')}</Callout>;
  if (isVersionConflict(error)) return <Callout tone="warn" role="alert" title={t('states.conflict.title')}>{t('plans.conflict.readAgain')}</Callout>;
  // a service refuses with 400 `permission_denied`, a view with 403
  const denied = isApiError(error) && (error.kind === 'forbidden' || error.code === 'permission_denied');
  const kind = isApiError(error) ? error.kind : undefined;
  return (
    <Callout tone="bad" role="alert">
      {t(denied ? `plans.who.${right}` : kind === 'not_found' ? 'plans.errors.gone' : kind === 'validation' ? 'plans.errors.refused' : 'plans.errors.saveFailed')}
    </Callout>
  );
}
