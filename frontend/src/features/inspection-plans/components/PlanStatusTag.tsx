import { Icon, Tag, type IconName, type Tone } from '@/design-system';
import { useI18n } from '@/i18n';
import type { PlanStatus } from '../types';

const LOOK: Record<PlanStatus, [Tone, IconName]> = {
  DRAFT: ['info', 'pen'],
  SUBMITTED: ['warn', 'clock'],
  APPROVED: ['ok', 'checkc'],
  RETIRED: ['neutral', 'history'],
};

/** Status of a plan version: icon and word, never colour alone. */
export function PlanStatusTag({ status }: { status: PlanStatus }) {
  const { t } = useI18n();
  const [tone, icon] = LOOK[status];
  return <Tag tone={tone} icon={<Icon name={icon} size={13} />}>{t(`enums.planStatus.${status}`)}</Tag>;
}
