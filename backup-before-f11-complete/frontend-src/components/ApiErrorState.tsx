import type { ReactNode } from 'react';
import { OFFLINE_QUEUE_ENABLED } from '@/lib/api/config';
import { Button, ButtonLink, Icon, StateBlock } from '@/design-system';
import { useI18n } from '@/i18n';
import { isApiError } from '@/lib/api';

/** Maps any API error to a recoverable, explained state (no dead ends). */
export function ApiErrorState({ error, onRetry, compact, backTo }: { error: unknown; onRetry?: () => void; compact?: boolean; backTo?: string }) {
  const { t } = useI18n();
  const kind = isApiError(error) ? error.kind : 'server';
  const requestId = isApiError(error) ? error.requestId : undefined;
  const retry = onRetry && (
    <Button variant="primary" icon={<Icon name="refresh" />} onClick={onRetry}>
      {t('common.actions.retry')}
    </Button>
  );
  if (kind === 'forbidden') return <PermissionDenied compact={compact} />;
  if (kind === 'not_found')
    return (
      <StateBlock
        code="404"
        title={t('states.notFound.title')}
        description={t('states.notFound.body')}
        actions={backTo && <ButtonLink to={backTo}>{t('common.actions.back')}</ButtonLink>}
        compact={compact}
      />
    );
  if (kind === 'network')
    return (
      <StateBlock
        tone="warn"
        icon={<Icon name="wifioff" size={26} />}
        title={t('states.offline.title')}
        description={t(OFFLINE_QUEUE_ENABLED ? 'states.offline.body' : 'states.offline.bodyNoQueue')}
        actions={retry}
        compact={compact}
        role="status"
      />
    );
  if (kind === 'conflict')
    return <StateBlock tone="warn" code="409" title={t('states.conflict.title')} description={t('states.conflict.body')} actions={retry} compact={compact} role="alert" />;
  return (
    <StateBlock
      tone="bad"
      code={isApiError(error) && error.status ? String(error.status) : '!'}
      title={t('states.error.title')}
      description={t('states.error.body')}
      actions={retry}
      meta={requestId ? `${t('states.error.requestId')} ${requestId}` : undefined}
      compact={compact}
      role="alert"
    />
  );
}

export function PermissionDenied({ compact, extra }: { compact?: boolean; extra?: ReactNode }) {
  const { t } = useI18n();
  return (
    <StateBlock
      tone="bad"
      icon={<Icon name="shieldx" size={26} />}
      code="403"
      title={t('states.denied.title')}
      description={t('states.denied.body')}
      actions={
        <>
          <ButtonLink to="/dashboard" variant="primary">
            {t('states.denied.home')}
          </ButtonLink>
          {extra}
        </>
      }
      compact={compact}
      role="alert"
    />
  );
}
