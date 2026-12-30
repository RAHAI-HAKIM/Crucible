import { ButtonLink, StateBlock } from '@/design-system';
import { useI18n } from '@/i18n';

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <div style={{ paddingBlock: 48 }}>
      <StateBlock
        code="404"
        title={t('states.notFound.title')}
        description={t('states.notFound.route')}
        actions={
          <ButtonLink to="/dashboard" variant="primary" arrow>
            {t('states.denied.home')}
          </ButtonLink>
        }
      />
    </div>
  );
}
