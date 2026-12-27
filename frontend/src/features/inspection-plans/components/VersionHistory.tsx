import { Icon, Section, Timeline, type TimelineEvent } from '@/design-system';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import type { PlanVersion } from '../types';

/** Creation, submission and every review of every version, newest first. Nothing here can be edited. */
export function VersionHistory({ versions }: { versions: PlanVersion[] }) {
  const { t } = useI18n();
  const f = useFormat();
  const events = versions
    .flatMap((v): (TimelineEvent & { at: string })[] => {
      const title = (what: string) => `${t('plans.version.label', { n: v.number })} · ${what}`;
      return [
        ...v.reviews.map((r) => {
          const ok = r.outcome === 'APPROVED';
          return {
            id: `${v.id}-${r.id}`, at: r.reviewedAt, time: f.dateTime(r.reviewedAt),
            icon: <Icon name={ok ? 'checkc' : 'back'} className={ok ? undefined : 'flip'} />, tone: ok ? ('ok' as const) : ('warn' as const),
            title: title(t(`enums.planReview.${r.outcome}`)),
            meta: <><bdi>{r.reviewer.name}</bdi>{ok && r.selfReview && ` · ${t('plans.review.self')}`}</>,
            reason: r.comment && <bdi>{r.comment}</bdi>,
          };
        }),
        ...(v.submittedAt ? [{ id: `${v.id}-submitted`, at: v.submittedAt, time: f.dateTime(v.submittedAt), icon: <Icon name="sign" />, title: title(t('plans.history.submitted')) }] : []),
        { id: `${v.id}-created`, at: v.createdAt, time: f.dateTime(v.createdAt), icon: <Icon name="plus" />, title: title(t('plans.history.created')), meta: <bdi>{v.author.name}</bdi> },
      ];
    })
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return (
    <Section title={t('plans.version.history')}>
      <Timeline events={events} label={t('plans.version.history')} />
    </Section>
  );
}
