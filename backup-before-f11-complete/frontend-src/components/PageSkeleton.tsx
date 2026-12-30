import { Skeleton } from '@/design-system';
import { useI18n } from '@/i18n';

/** Page-level loading skeleton (blueprint §10: skeletons for pages, spinners for buttons). */
export function PageSkeleton({ rows = 6 }: { rows?: number }) {
  const { t } = useI18n();
  return (
    <div role="status" aria-label={t('states.loading')} style={{ display: 'grid', gap: 16, paddingBlock: 24 }}>
      <Skeleton height={12} width={180} />
      <Skeleton height={72} width="60%" />
      <Skeleton height={16} width="40%" />
      <div className="mindex" style={{ marginBlockStart: 12 }}>
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="mi">
            <div className="sk" style={{ height: 12, width: '60%' }} />
            <div className="sk" style={{ height: 52, width: '70%' }} />
            <span />
            <div className="sk" style={{ height: 10 }} />
          </div>
        ))}
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} height={40} />
      ))}
    </div>
  );
}
