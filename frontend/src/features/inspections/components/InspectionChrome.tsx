import { FactStrip, Stepper, type StepItem } from '@/design-system';
import { RecordId } from '@/components';
import { useI18n } from '@/i18n';
import { useAuth } from '@/features/auth';
import { useShiftLabel } from '@/features/defects/shiftLabel';
import type { Inspection } from '../types';

export type InspectionStep = 'context' | 'sampling' | 'execute' | 'review' | 'sign';
const ORDER: InspectionStep[] = ['context', 'sampling', 'execute', 'review', 'sign'];

/** Context → Sampling → Execute → Review → Sign. */
export function InspectionStepper({ current, inspectionId }: { current: InspectionStep; inspectionId?: string }) {
  const { t } = useI18n();
  const { can } = useAuth();
  const idx = ORDER.indexOf(current);
  // read-only viewers (auditor, decision 22) get no step link into execution
  const to: Partial<Record<InspectionStep, string>> = inspectionId
    ? { sampling: `/inspections/${inspectionId}/sampling`, execute: can('inspection.execute') ? `/inspections/${inspectionId}/execute` : undefined, review: `/inspections/${inspectionId}/review` }
    : {};
  const steps: StepItem[] = ORDER.map((s, i) => ({ label: t(`inspections.steps.${s}`), state: i < idx ? 'done' : i === idx ? 'current' : 'todo', to: i < idx || i === idx + 1 ? to[s] : undefined }));
  return <Stepper steps={steps} label={t('inspections.steps.label')} />;
}

/** Current lot, product, line, plan version, shift and inspection — visible at all times (§6.3). */
export function InspectionContextBar({ inspection }: { inspection: Inspection }) {
  const { t } = useI18n();
  const shiftLabel = useShiftLabel();
  return (
    <FactStrip
      label={t('inspections.context.label')}
      facts={[
        { label: t('inspections.context.lot'), value: <RecordId to={`/lots/${inspection.lot.code}`}>{inspection.lot.code}</RecordId>, lead: true },
        { label: t('inspections.context.product'), value: <>{inspection.product.name} · <RecordId>{inspection.product.id}</RecordId></> },
        { label: t('inspections.context.lineStation'), value: <>{inspection.line.name} · <RecordId>{inspection.station}</RecordId></> },
        { label: t('inspections.context.plan'), value: <RecordId>{`${inspection.plan.id} · v${inspection.plan.version}`}</RecordId> },
        { label: t('inspections.context.shift'), value: shiftLabel(inspection.shift.name) },
        { label: t('inspections.context.inspection'), value: <RecordId to={`/inspections/${inspection.id}`}>{inspection.id}</RecordId> },
      ]}
    />
  );
}
