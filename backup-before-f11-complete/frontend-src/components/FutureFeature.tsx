import { ButtonLink, PageHeader, StateBlock } from '@/design-system';
import { useI18n, type MessageKey } from '@/i18n';
import { Illustration } from './Illustration';
import s from './components.module.css';

/** Placeholder for features outside F4 / F5 / F9. Structure exists; pages are not built. */
export function FutureFeature({ code, titleKey }: { code: string; titleKey: MessageKey }) {
  const { t } = useI18n();
  return (
    <div className={s.future}>
      <PageHeader code={code} eyebrow={t('future.eyebrow')} title={t(titleKey)} title2={t('future.title2')} />
      <StateBlock
        icon={<Illustration kind="gauge" className="state-art" />}
        title={t('future.body.title')}
        description={t('future.body.text')}
        actions={
          <ButtonLink to="/dashboard" variant="primary" arrow>
            {t('future.back')}
          </ButtonLink>
        }
      />
    </div>
  );
}
