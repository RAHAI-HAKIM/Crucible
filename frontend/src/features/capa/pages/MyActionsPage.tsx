import { useState } from 'react';
import { PageHeader, Pagination, SegmentedControl, StateBlock } from '@/design-system';
import { PageSkeleton } from '@/components';
import { useI18n } from '@/i18n';
import { ActionCard } from '../components/ActionCard';
import { CapaLoadError } from '../components/CapaErrors';
import { useMyActions } from '../hooks/useCapa';
import type { MyActionState } from '../types';

/** F7: the actions of the signed-in user. The server chooses and orders them. */
export function MyActionsPage() {
  const { t } = useI18n();
  const [state, setState] = useState<MyActionState>('open');
  const [page, setPage] = useState(1);
  const q = useMyActions(state, page);
  const title = `${t('capa.mine.title')} ${t('capa.mine.title2')}`;
  return (
    <>
      <PageHeader eyebrow={t('capa.eyebrow')} title={title} lead={t('capa.mine.lead')} />
      {q.isPending ? (
        <PageSkeleton />
      ) : q.isError ? (
        <CapaLoadError error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <div className="grid" style={{ gap: 14 }}>
          <div>
            <SegmentedControl
              label={t('capa.mine.filter')}
              value={state}
              onChange={(s) => { setState(s); setPage(1); }}
              options={(['open', 'completed'] as const).map((s) => ({ value: s, label: t(`capa.mine.states.${s}`) }))}
            />
          </div>
          {q.data.results.length === 0 ? (
            <StateBlock title={t(state === 'open' ? 'capa.mine.empty' : 'capa.mine.emptyFiltered')} description={state === 'open' ? t('capa.mine.emptyHelp') : undefined} />
          ) : (
            q.data.results.map((a) => <ActionCard key={a.id} action={a} policy={q.data.evidencePolicy} capaRef={a.capaRef} />)
          )}
          {q.data.count > q.data.results.length && (
            <Pagination
              page={q.data.page}
              pageSize={q.data.pageSize}
              count={q.data.count}
              onPageChange={setPage}
              summary={t('common.pagination.summary', { from: (q.data.page - 1) * q.data.pageSize + 1, to: Math.min(q.data.count, q.data.page * q.data.pageSize), total: q.data.count })}
              prevLabel={t('common.pagination.prev')}
              nextLabel={t('common.pagination.next')}
            />
          )}
        </div>
      )}
    </>
  );
}
