import { useState } from 'react';
import { Button, ConfirmDialog, Icon, KeyValue, Tag, useToast } from '@/design-system';
import { RecordId } from '@/components';
import { useAuth } from '@/features/auth';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { useCapaMutation } from '../hooks/useCapa';
import { actionRights, localDay } from '../rules';
import { capaService } from '../services/capaService';
import type { CapaAction, EvidencePolicy } from '../types';
import { EvidenceDialog, EvidenceTiles } from './ActionEvidence';
import { CapaSaveError } from './CapaErrors';

interface ActionCardProps {
  action: CapaAction;
  policy: EvidencePolicy | null;
  /** shown on "My actions", as a link to the record */
  capaRef?: string;
  /** the CAPA is closed */
  closed?: boolean;
  onEdit?: () => void;
}

/** One action, with what the signed-in user can do on it. */
export function ActionCard({ action: a, policy, capaRef, closed = false, onEdit }: ActionCardProps) {
  const { t } = useI18n();
  const f = useFormat();
  const { user } = useAuth();
  const [dialog, setDialog] = useState<'evidence' | 'complete' | null>(null);
  const rights = actionRights(a, user?.id, closed);
  const room = policy !== null && policy.maxPhotos > a.evidence.length;
  const others = !closed && a.completedAt === null && user !== null && a.owner.id !== user?.id;

  return (
    <article className="grid" style={{ gap: 12, padding: 16, border: '1px solid var(--line)', borderRadius: 10, background: 'var(--surface)' }}>
      <div className="row" style={{ gap: 8 }}>
        <Tag>{t(`capa.actions.types.${a.type}`)}</Tag>
        {a.completedAt ? <Tag tone="ok" icon={<Icon name="check" size={13} />}>{t('capa.actions.completed', { at: f.date(a.completedAt) })}</Tag> : <Tag tone="info">{t('capa.actions.todo')}</Tag>}
        {a.overdue && !a.completedAt && <Tag tone="bad" icon={<Icon name="clock" size={13} />}>{t('capa.actions.overdue')}</Tag>}
        {capaRef && <RecordId touch to={`/capa/${encodeURIComponent(capaRef)}`}>{capaRef}</RecordId>}
      </div>
      <p style={{ margin: 0, fontWeight: 600, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}><bdi>{a.description}</bdi></p>
      <KeyValue
        items={[
          { label: t('capa.actions.owner'), value: <bdi>{a.owner.name}</bdi> },
          { label: t('capa.actions.dueDate'), value: f.date(localDay(a.dueDate)) },
        ]}
      />
      <div className="grid" style={{ gap: 6 }}>
        <span className="lbl">{t('capa.actions.evidence')}</span>
        <EvidenceTiles evidence={a.evidence} />
      </div>
      {(rights.canEdit || rights.canComplete || (rights.canAddEvidence && room)) && (
        <div className="row">
          {rights.canComplete && <Button size="sm" variant="primary" icon={<Icon name="check" />} onClick={() => setDialog('complete')}>{t('capa.actions.complete')}</Button>}
          {rights.canAddEvidence && room && <Button size="sm" icon={<Icon name="upload" />} onClick={() => setDialog('evidence')}>{t('capa.actions.addEvidence')}</Button>}
          {rights.canEdit && onEdit && <Button size="sm" variant="ghost" icon={<Icon name="pen" />} onClick={onEdit}>{t('capa.actions.edit')}</Button>}
        </div>
      )}
      {others && <small className="muted">{t('capa.actions.ownOnly')}</small>}
      {dialog === 'evidence' && policy && <EvidenceDialog action={a} policy={policy} onClose={() => setDialog(null)} />}
      {dialog === 'complete' && <CompleteDialog action={a} onClose={() => setDialog(null)} />}
    </article>
  );
}

function CompleteDialog({ action, onClose }: { action: CapaAction; onClose: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const [base] = useState(action);
  const complete = useCapaMutation(() => capaService.completeAction(base));
  return (
    <ConfirmDialog
      open
      onClose={onClose}
      onConfirm={() => complete.mutate(undefined, { onSuccess: () => { toast.show('ok', t('capa.actions.saved')); onClose(); } })}
      busy={complete.isPending}
      icon={<Icon name="check" />}
      title={t('capa.actions.completeTitle')}
      description={t('capa.actions.completeBody')}
      confirmLabel={t('capa.actions.complete')}
      cancelLabel={t('common.actions.cancel')}
      closeLabel={t('common.actions.close')}
      error={complete.isError && <CapaSaveError error={complete.error} />}
    >
      <p style={{ margin: 0, fontWeight: 600, whiteSpace: 'pre-line' }}><bdi>{action.description}</bdi></p>
      <EvidenceTiles evidence={action.evidence} />
    </ConfirmDialog>
  );
}
