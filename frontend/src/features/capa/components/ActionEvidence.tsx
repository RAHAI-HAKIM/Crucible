import { useState } from 'react';
import { AttachmentTile, Button, Callout, Icon, Modal, TileGrid, useToast } from '@/design-system';
import { PhotoUploader } from '@/features/defects/components/PhotoUploader';
import { usePhotoUploads } from '@/features/defects/hooks/usePhotoUploads';
import type { Attachment } from '@/features/defects/types';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import { useCapaMutation } from '../hooks/useCapa';
import { capaService } from '../services/capaService';
import type { CapaAction, EvidencePolicy } from '../types';
import { CapaSaveError } from './CapaErrors';

/** The evidence already saved with an action. */
export function EvidenceTiles({ evidence }: { evidence: Attachment[] }) {
  const { t } = useI18n();
  const f = useFormat();
  const [open, setOpen] = useState<Attachment | null>(null);
  if (evidence.length === 0) return <small className="muted">{t('capa.actions.noEvidence')}</small>;
  return (
    <>
      <TileGrid>
        {evidence.map((x) => (
          <AttachmentTile key={x.id} src={x.url} name={x.name} sizeLabel={f.fileSize(x.size)} status="uploaded" onOpen={() => setOpen(x)} openLabel={t('common.actions.open')} />
        ))}
      </TileGrid>
      <Modal open={!!open} onClose={() => setOpen(null)} title={<bdi>{open?.name}</bdi>} description={open ? `${open.uploadedBy} · ${f.dateTime(open.uploadedAt)}` : undefined} closeLabel={t('common.actions.close')} wide>
        {open && <img src={open.url} alt={open.name} style={{ width: '100%', maxHeight: '70vh', objectFit: 'contain', display: 'block' }} />}
      </Modal>
    </>
  );
}

/** Uploads images, then links them to the action. The limits come from the server. */
export function EvidenceDialog({ action, policy, onClose }: { action: CapaAction; policy: EvidencePolicy; onClose: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  // the version read when the window opened: a later change by someone else is refused, not overwritten
  const [base] = useState(action);
  const photos = usePhotoUploads(policy);
  const room = Math.max(0, policy.maxPhotos - action.evidence.length);
  const attach = useCapaMutation((ids: string[]) => capaService.addEvidence(base, ids));
  const waiting = photos.items.some((p) => p.status !== 'uploaded');
  return (
    <Modal
      open
      wide
      onClose={onClose}
      busy={attach.isPending}
      icon={<Icon name="upload" />}
      title={t('capa.actions.evidenceTitle')}
      description={<bdi>{action.description}</bdi>}
      closeLabel={t('common.actions.close')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={attach.isPending}>{t('common.actions.cancel')}</Button>
          <Button
            variant="primary"
            loading={attach.isPending}
            disabled={photos.attachmentIds.length === 0 || waiting}
            onClick={() => attach.mutate(photos.attachmentIds, { onSuccess: () => { toast.show('ok', t('capa.actions.evidenceAdded')); onClose(); } })}
          >
            {t('capa.actions.addEvidence')}
          </Button>
        </>
      }
    >
      <PhotoUploader items={photos.items} max={room} maxMb={policy.maxPhotoMb} onAdd={photos.add} onRemove={photos.remove} onRetry={photos.retry} disabled={attach.isPending} />
      {photos.items.some((p) => p.status === 'local') && <Callout tone="warn" role="status">{t('capa.actions.evidenceLocal')}</Callout>}
      {attach.isError && <CapaSaveError error={attach.error} />}
    </Modal>
  );
}
