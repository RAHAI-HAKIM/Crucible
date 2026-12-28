import { Icon, Tag } from '@/design-system';
import { useI18n } from '@/i18n';

/** The server's status. The codes are only proposed, so an unknown one is shown as it is. */
export function CapaStatusTag({ status, closed }: { status: string; closed?: boolean }) {
  const { tDynamic } = useI18n();
  return <Tag tone={closed ? 'ok' : 'info'} icon={closed ? <Icon name="lock" size={13} /> : undefined}>{tDynamic(`enums.capaStatus.${status}`, status)}</Tag>;
}
