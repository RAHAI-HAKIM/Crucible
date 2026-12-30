import { Link } from 'react-router';
import { ButtonLink, Icon, Skeleton } from '@/design-system';
import { ApiErrorState } from '@/components';
import { useI18n } from '@/i18n';
import { useLotNcrs, useNcrRights } from '../hooks/useNcr';
import { NcrStatusTag } from './NcrTags';

/** The NCRs of one lot, with a way to open another. Shown on the lot and defect pages. */
export function LotNcrs({ lot, defect, canOpen = true }: { lot: string; defect?: string; canOpen?: boolean }) {
  const { t } = useI18n();
  const rights = useNcrRights();
  if (!rights.view) return null;
  const to = `/ncr/new?${new URLSearchParams({ lot, ...(defect && { defect }) }).toString()}`;
  return (
    <div className="grid" style={{ gap: 10 }}>
      <NcrRows lot={lot} />
      {canOpen && rights.open && <ButtonLink to={to} icon={<Icon name="plus" />}>{t('ncr.open')}</ButtonLink>}
    </div>
  );
}

export function NcrRows({ lot }: { lot: string }) {
  const { t } = useI18n();
  const q = useLotNcrs(lot);
  if (q.isPending) return <Skeleton height={44} />;
  if (q.isError) return <ApiErrorState error={q.error} onRetry={() => void q.refetch()} compact />;
  if (q.data.results.length === 0) return <p className="help" style={{ margin: 0 }}>{t('ncr.lotNone')}</p>;
  return (
    <ul className="grid" style={{ gap: 8, margin: 0, padding: 0, listStyle: 'none' }}>
      {q.data.results.map((n) => (
        <li key={n.reference} className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
          <span style={{ minWidth: 0, flex: '1 1 180px' }}>
            <Link to={`/ncr/${encodeURIComponent(n.reference)}`} className="id id-t" dir="ltr">{n.reference}</Link>
            <small className="muted" style={{ display: 'block', overflowWrap: 'anywhere' }}><bdi>{n.title}</bdi></small>
          </span>
          <NcrStatusTag status={n.status} />
        </li>
      ))}
    </ul>
  );
}
