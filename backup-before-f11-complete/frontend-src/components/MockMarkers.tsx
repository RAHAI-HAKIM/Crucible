import { Icon } from '@/design-system';
import { IS_MOCK } from '@/lib/api';
import { useI18n } from '@/i18n';

/** Shown wherever data comes from the in-browser mock backend (.mockpill). Hidden in live mode. */
export function MockDataPill() {
  const { t } = useI18n();
  if (!IS_MOCK) return null;
  return (
    <span className="mockpill" title={t('common.mock.tooltip')}>
      <Icon name="mock" />
      {t('common.mock.label')}
    </span>
  );
}

/** Marks a value as calculated by the backend, never by this client (.srv). */
export function ServerTag({ endpoint, label }: { endpoint?: string; label?: string }) {
  const { t } = useI18n();
  return (
    <span className="srv" title={endpoint}>
      <Icon name="server" />
      {label ?? t('ui.p.backend')}
    </span>
  );
}
