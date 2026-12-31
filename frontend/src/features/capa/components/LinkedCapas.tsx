import { Link } from 'react-router';
import { ButtonLink, Icon, Skeleton } from '@/design-system';
import { useI18n } from '@/i18n';
import { BACKEND_READY } from '@/lib/readiness';
import { useCapas } from '../hooks/useCapa';
import { CapaLoadError } from './CapaErrors';
import { CapaStatusTag } from './CapaStatusTag';

const ALL = { q: '', status: 'all', owner: 'all', overdue: false, ncr: '', lot: '', page: 1 };

/** F7 on the lot and NCR pages: the CAPAs that treat this record, and a way to open one from an NCR. Nothing until the server has CAPA. */
export function LinkedCapas(props: { ncr: string } | { lot: string }) {
  return BACKEND_READY.capa ? <CapaRows {...props} /> : null;
}

export function CapaRows(of: { ncr: string } | { lot: string }) {
  const { t } = useI18n();
  const q = useCapas({ ...ALL, ...of });
  if (q.isPending) return <Skeleton height={44} />;
  if (q.isError) return <CapaLoadError error={q.error} onRetry={() => void q.refetch()} />;
  return (
    <div className="grid" style={{ gap: 10 }}>
      {q.data.results.length === 0 ? (
        <p style={{ margin: 0 }}>{t('ncr' in of ? 'traceability.noCapasNcr' : 'traceability.noCapas')}</p>
      ) : (
        <ul className="grid" style={{ gap: 8, margin: 0, padding: 0, listStyle: 'none' }}>
          {q.data.results.map((c) => (
            <li key={c.ref} className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
              <span style={{ minWidth: 0, flex: '1 1 180px' }}>
                <Link to={`/capa/${encodeURIComponent(c.ref)}`} className="id id-t" dir="ltr">{c.ref}</Link>
                <small className="muted" style={{ display: 'block', overflowWrap: 'anywhere' }}><bdi>{c.problem.split('\n')[0]}</bdi></small>
              </span>
              <CapaStatusTag status={c.status} />
            </li>
          ))}
        </ul>
      )}
      {'ncr' in of && q.data.allowedActions.canOpen && (
        <div className="row"><ButtonLink to={`/capa/new?ncr=${encodeURIComponent(of.ncr)}`} icon={<Icon name="plus" />}>{t('capa.open')}</ButtonLink></div>
      )}
    </div>
  );
}
