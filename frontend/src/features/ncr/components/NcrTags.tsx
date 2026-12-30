import { Icon, Tag, type IconName, type Tone } from '@/design-system';
import { useI18n } from '@/i18n';
import type { NcrStatus } from '../types';

const STATUS: Record<NcrStatus, [Tone, IconName]> = { OPEN: ['bad', 'octa'], CONTAINED: ['warn', 'layers'], DISPOSITIONED: ['info', 'file'], CLOSED: ['ok', 'lock'] };

export function NcrStatusTag({ status }: { status: NcrStatus }) {
  const { t } = useI18n();
  const [tone, icon] = STATUS[status];
  return <Tag tone={tone} icon={<Icon name={icon} size={13} />}>{t(`enums.ncrStatus.${status}`)}</Tag>;
}
