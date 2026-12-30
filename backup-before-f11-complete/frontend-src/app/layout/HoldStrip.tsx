import { useQuery } from '@tanstack/react-query';
import { Fragment } from 'react';
import { Link, useLocation } from 'react-router';
import { Icon } from '@/design-system';
import { useAuth } from '@/features/auth';
import { lotKeys, lotService } from '@/features/lots/services/lotService';
import { useI18n } from '@/i18n';

/** Persistent held-lot warning on every screen (blueprint §5.4), as the reference .holdstrip. */
export function HoldStrip() {
  const { t } = useI18n();
  const { can } = useAuth();
  const { pathname } = useLocation();
  const q = useQuery({ queryKey: lotKeys.held, queryFn: lotService.held, enabled: can('lot.view'), refetchInterval: 60_000 });
  const lots = q.data ?? [];
  if (!lots.length || pathname.startsWith('/lots/')) return null;
  return (
    <div className="holdstrip" role="status">
      <Icon name="hold" />
      <span>
        <b>{lots.length}</b> {t('ui.lotsWord')} {t('ui.holdStrip')} ·{' '}
        {lots.map((l, i) => (
          <Fragment key={l.code}>
            {i > 0 && ', '}
            <Link to={`/lots/${l.code}`} className="id" style={{ color: 'inherit' }}>
              {l.code}
            </Link>
          </Fragment>
        ))}
      </span>
      <span className="sp" />
      <Link to={`/lots/${lots[0]!.code}`} className="hs-btn">
        {t('ui.view')}
      </Link>
    </div>
  );
}
