import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { Callout, FactStrip, Icon, PageHeader, Section, StateBlock, Tag, TabPanel, Tabs } from '@/design-system';
import { ApiErrorState, PageSkeleton } from '@/components';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { CharacteristicsSection } from '../components/CharacteristicsSection';
import { PlanStatusTag } from '../components/PlanStatusTag';
import { RulesForm, RulesSummary } from '../components/RulesSection';
import { VersionActions } from '../components/VersionActions';
import { VersionHistory } from '../components/VersionHistory';
import { nameOf } from '../format';
import { usePlan, usePlanOptions, usePlanRights } from '../hooks/usePlans';
import { useUnsavedGuard } from '../hooks/useUnsavedGuard';
import type { PlanDetail, PlanVersion } from '../types';

/** F3: one plan. `?version=` picks the version shown; without it, the newest one. */
export function PlanDetailPage() {
  const { id = '' } = useParams();
  const plan = usePlan(id);
  if (plan.isPending) return <PageSkeleton rows={8} />;
  // after a failed refresh the last loaded plan stays, with any text being typed
  if (!plan.data) return <ApiErrorState error={plan.error} onRetry={() => void plan.refetch()} backTo="/inspection-plans" />;
  return <Detail key={id} plan={plan.data} />;
}

function Detail({ plan }: { plan: PlanDetail }) {
  const { t, locale } = useI18n();
  const [sp, setSp] = useSearchParams();
  const { canEdit } = usePlanRights();
  const options = usePlanOptions();
  const [unsaved, setUnsaved] = useState(false);
  const guard = useUnsavedGuard(unsaved);
  const versions = [...plan.versions].sort((a, b) => b.number - a.number);
  const version = versions.find((v) => String(v.number) === sp.get('version')) ?? versions[0];
  const approved = versions.find((v) => v.status === 'APPROVED');
  const show = (n: number | null) => setSp(n === null ? {} : { version: String(n) });
  const name = nameOf(plan, locale);

  // the form also stays while it holds typed text that a change of status has just locked
  const editing = (canEdit && (!version || version.status === 'DRAFT')) || unsaved;
  const rules = !editing ? (
    version && <RulesSummary version={version} options={options.data} />
  ) : options.data ? (
    <RulesForm key={version?.id ?? 'first'} planId={plan.id} version={version} options={options.data} onDirtyChange={setUnsaved} />
  ) : (
    <Section title={t('plans.version.rules')}>
      {options.isError ? <ApiErrorState compact error={options.error} onRetry={() => void options.refetch()} /> : <PageSkeleton rows={2} />}
    </Section>
  );

  return (
    <>
      <PageHeader
        crumbs={[{ label: `${t('plans.title')} ${t('plans.title2')}`, to: '/inspection-plans' }, { label: <bdi className="id">{plan.code}</bdi> }]}
        crumbsLabel={t('shell.breadcrumbs')}
        eyebrow={t('plans.eyebrow')}
        title={<bdi>{name}</bdi>}
        meta={<><bdi className="id">{plan.code}</bdi><bdi className="muted">{plan.product.name}</bdi>{!plan.active && <Tag icon={<Icon name="pause" size={13} />}>{t('plans.inactive')}</Tag>}</>}
        actions={version && <VersionActions planId={plan.id} version={version} openVersion={versions.find((v) => v.status === 'DRAFT' || v.status === 'SUBMITTED')} unsaved={unsaved} onShow={show} />}
      />
      <FactStrip
        label={plan.code}
        facts={[
          { label: t('plans.cols.product'), value: <bdi className="id">{plan.product.code}</bdi>, lead: true },
          { label: t('plans.cols.stage'), value: t(`enums.stage.${plan.stage}`) },
          { label: t('plans.form.site'), value: <bdi>{plan.site.name}</bdi> },
          { label: t('plans.cols.version'), value: approved ? t('plans.version.label', { n: approved.number }) : t('plans.noApproved') },
        ]}
      />
      <div style={{ marginTop: 16 }}>
        {!version ? (
          editing ? rules : <StateBlock title={t('plans.version.none')} />
        ) : (
          <>
            <Tabs
              label={t('plans.version.list')}
              value={String(version.number)}
              onChange={(n) => show(Number(n))}
              items={versions.map((v) => ({ value: String(v.number), label: `${t('plans.version.label', { n: v.number })} · ${t(`enums.planStatus.${v.status}`)}` }))}
            />
            <TabPanel value={String(version.number)}>
              <VersionBanner version={version} />
              {rules}
              <CharacteristicsSection key={`characteristics-${version.id}`} version={version} editOptions={canEdit && version.status === 'DRAFT' ? options.data : undefined} />
            </TabPanel>
            <VersionHistory versions={versions} />
          </>
        )}
      </div>
      {guard.dialog}
    </>
  );
}

/** What the status means for the reader; for a returned draft, what must be corrected. */
function VersionBanner({ version: v }: { version: PlanVersion }) {
  const { t } = useI18n();
  const f = useFormat();
  const last = [...v.reviews].sort((a, b) => Date.parse(b.reviewedAt) - Date.parse(a.reviewedAt))[0];
  const returned = v.status === 'DRAFT' && last?.outcome === 'REJECTED' ? last : undefined;
  const lines = [
    t('plans.version.author', { by: v.author.name }),
    v.submittedAt && t('plans.version.submitted', { at: f.dateTime(v.submittedAt) }),
    v.approvedBy && t('plans.version.approved', { by: v.approvedBy.name, at: f.dateTime(v.approvedAt) }),
  ].filter(Boolean);
  return (
    <div className="grid" style={{ gap: 12, marginBottom: 16 }}>
      <div className="row">
        <PlanStatusTag status={v.status} />
        <span className="muted" style={{ fontSize: 13 }}>{lines.join(' · ')}</span>
      </div>
      {v.status !== 'DRAFT' && <p className="muted" style={{ margin: 0, fontSize: 13 }}>{`${t('plans.version.locked')} ${t('plans.version.pinned')}`}</p>}
      {returned && (
        <Callout tone="warn" title={t('plans.review.returned', { n: v.number })}>
          <p style={{ whiteSpace: 'pre-line' }}><bdi>{returned.comment}</bdi></p>
          <small className="muted">{t('plans.review.by', { by: returned.reviewer.name, at: f.dateTime(returned.reviewedAt) })}</small>
        </Callout>
      )}
    </div>
  );
}
