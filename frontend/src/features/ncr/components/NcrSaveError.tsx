import { Callout } from '@/design-system';
import { useI18n } from '@/i18n';
import { refusal } from '../services/ncrErrors';

/** Why a write was refused, when it is not about one field. */
export function NcrSaveError({ error }: { error: unknown }) {
  const { t } = useI18n();
  const why = refusal(error);
  return <Callout tone={why === 'changed' || why === 'movedOn' ? 'warn' : 'bad'} role="alert">{t(why === 'offline' ? 'ncr.detail.offline' : `ncr.errors.${why}`)}</Callout>;
}
