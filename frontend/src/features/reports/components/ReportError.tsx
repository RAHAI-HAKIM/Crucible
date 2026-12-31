import { Callout } from '@/design-system';
import { useI18n, type MessageKey } from '@/i18n';
import { isApiError } from '@/lib/api';

/** Why no file came. `missing` explains a 404: it is not the same for a period and for one lot. */
export function ReportError({ error, missing }: { error: unknown; missing: MessageKey }) {
  const { t } = useI18n();
  const kind = isApiError(error) ? error.kind : undefined;
  return (
    <Callout tone={kind === 'not_found' ? 'warn' : 'bad'} role="alert">
      {t(kind === 'not_found' ? missing : kind === 'forbidden' ? 'states.denied.body' : kind === 'validation' ? 'reports.refused' : 'reports.generateFailed')}
    </Callout>
  );
}
