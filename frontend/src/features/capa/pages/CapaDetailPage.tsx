import { useState } from 'react';
import { useParams } from 'react-router';
import { Button, Callout, FactStrip, Icon, PageHeader, Section, Tag } from '@/design-system';
import { ApiErrorState, AuditTimeline, PageSkeleton } from '@/components';
import { useUnsavedGuard } from '@/features/inspection-plans/hooks/useUnsavedGuard';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { ActionCard } from '../components/ActionCard';
import { ActionDialog } from '../components/ActionDialog';
import { CapaStatusTag } from '../components/CapaStatusTag';
import { ClosureSection } from '../components/ClosureSection';
import { Containment, LinkedNcrs } from '../components/LinkedNcrs';
import { ProblemDialog } from '../components/ProblemDialog';
import { RootCauseForm, RootCauseSummary } from '../components/RootCauseSection';
import { VerificationSection } from '../components/VerificationSection';
import { useCapa } from '../hooks/useCapa';
import { capaRights, isClosed } from '../rules';
import type { CapaDetail } from '../types';

/** F7: one CAPA, under the 8D headings. */
export function CapaDetailPage() {
  const { ref = '' } = useParams();
  const capa = useCapa(ref);
  if (capa.isPending) return <PageSkeleton rows={8} />;
  // after a failed refresh the last loaded record stays, with any text being typed
  if (!capa.data) return <ApiErrorState error={capa.error} onRetry={() => void capa.refetch()} backTo="/capa" />;
  return <Detail key={ref} capa={capa.data} />;
}

function Detail({ capa }: { capa: CapaDetail }) {
  const { t } = useI18n();
  const f = useFormat();
  const [unsaved, setUnsaved] = useState(false);
  const [dialog, setDialog] = useState<'problem' | 'add' | { edit: string } | null>(null);
  const guard = useUnsavedGuard(unsaved);
  const rights = capaRights(capa);
  const closed = isClosed(capa);
  const done = capa.actions.filter((a) => a.completedAt !== null).length;
  const edited = dialog !== null && typeof dialog === 'object' ? capa.actions.find((a) => a.id === dialog.edit) : undefined;
  const ncrRefs = capa.ncrs.map((n) => n.reference).join(', ');

  return (
    <>
      <PageHeader
        crumbs={[{ label: `${t('capa.title')} ${t('capa.title2')}`, to: '/capa' }, { label: <bdi className="id">{capa.ref}</bdi> }]}
        crumbsLabel={t('shell.breadcrumbs')}
        eyebrow={t('capa.eyebrow')}
        title={<bdi className="id">{capa.ref}</bdi>}
        meta={
          <>
            <CapaStatusTag status={capa.status} closed={closed} />
            <span className="muted">{t('capa.detail.openedBy', { by: capa.openedBy.name, at: f.date(capa.openedAt) })}</span>
          </>
        }
      />
      <FactStrip
        label={t('capa.detail.factsLabel')}
        facts={[
          { label: t('capa.cols.ncrs'), value: <bdi className="id">{ncrRefs}</bdi>, lead: true },
          { label: t('plans.form.site'), value: <bdi>{capa.site.name}</bdi> },
          { label: t('capa.cols.actions'), value: t('capa.actionsDone', { done, total: capa.actions.length }) },
        ]}
      />
      <div style={{ marginTop: 16 }}>
        {closed && <div style={{ marginBottom: 16 }}><Callout tone="info" icon="lock">{t('capa.detail.closed')}</Callout></div>}
        <Section
          id="problem"
          title={t('capa.sections.problem')}
          aside={rights.canEdit && <Button size="sm" style={{ flex: 'none' }} icon={<Icon name="pen" />} aria-label={t('capa.detail.editProblem')} onClick={() => setDialog('problem')}>{t('capa.detail.editShort')}</Button>}
        >
          <div className="grid" style={{ gap: 14 }}>
            <p style={{ margin: 0, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}><bdi>{capa.problem}</bdi></p>
            <div className="grid" style={{ gap: 6 }}>
              <span className="lbl">{t('capa.sections.team')}</span>
              {capa.team.length === 0 ? <span>{t('capa.form.teamEmpty')}</span> : <span className="row" style={{ gap: 6 }}>{capa.team.map((p) => <Tag key={p.id} icon={<Icon name="user" size={13} />}><bdi>{p.name}</bdi></Tag>)}</span>}
            </div>
          </div>
        </Section>
        <Section id="ncrs" title={t('capa.detail.fromNcr')}><LinkedNcrs ncrs={capa.ncrs} /></Section>
        <Section id="containment" title={t('capa.sections.containment')}><Containment ncrs={capa.ncrs} /></Section>
        {rights.canEdit || unsaved ? <RootCauseForm capa={capa} locked={!rights.canEdit} onDirtyChange={setUnsaved} /> : <RootCauseSummary capa={capa} />}
        <Section
          id="actions"
          title={t('capa.sections.actions')}
          aside={rights.canAddAction && <Button size="sm" variant="primary" style={{ flex: 'none' }} icon={<Icon name="plus" />} aria-label={t('capa.actions.add')} onClick={() => setDialog('add')}>{t('plans.chars.addShort')}</Button>}
        >
          <div className="grid" style={{ gap: 12 }}>
            <p className="help" style={{ margin: 0 }}>{t('capa.actions.notProof')}</p>
            {capa.actions.length === 0 && <p style={{ margin: 0 }}>{t('capa.actions.none')}</p>}
            {capa.actions.map((a) => <ActionCard key={a.id} action={a} policy={capa.evidencePolicy} closed={closed} onEdit={() => setDialog({ edit: a.id })} />)}
            {!closed && !rights.canAddAction && <p className="help" style={{ margin: 0 }}><Icon name="lock" size={13} /> {t('capa.who.manage')}</p>}
          </div>
        </Section>
        <VerificationSection capa={capa} />
        <ClosureSection capa={capa} />
        <Section id="history" title={t('capa.detail.history')}><AuditTimeline events={capa.history} /></Section>
      </div>
      {dialog === 'problem' && <ProblemDialog capa={capa} onClose={() => setDialog(null)} />}
      {(dialog === 'add' || edited) && <ActionDialog capaRef={capa.ref} siteId={capa.site.id} action={edited} onClose={() => setDialog(null)} />}
      {guard.dialog}
    </>
  );
}
