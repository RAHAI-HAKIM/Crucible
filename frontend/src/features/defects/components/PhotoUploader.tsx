import { useId, useRef, useState } from 'react';
import { Icon, AttachmentTile, Callout, EmptyTile, Modal, Tag, TileGrid } from '@/design-system';
import { useI18n } from '@/i18n';
import { useFormat } from '@/lib/format';
import type { PhotoItem } from '../hooks/usePhotoUploads';

export interface PhotoUploaderProps {
  items: PhotoItem[];
  max: number;
  maxMb: number;
  onAdd: (files: FileList | File[]) => number;
  onRemove: (key: string) => void;
  onRetry: (key: string) => void;
  disabled?: boolean;
}

/** Up to `max` photos (limit from backend policy). Camera capture on mobile; drag-and-drop on desktop. */
export function PhotoUploader({ items, max, maxMb, onAdd, onRemove, onRetry, disabled }: PhotoUploaderProps) {
  const { t } = useI18n();
  const f = useFormat();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [overflow, setOverflow] = useState(0);
  const [open, setOpen] = useState<PhotoItem | null>(null);
  const full = items.length >= max;
  const off = disabled || full;

  const add = (files: FileList | File[]) => setOverflow(onAdd(files));

  const statusTag = (p: PhotoItem) => {
    if (p.status === 'uploaded') return <Tag tone="ok">{t('defects.photos.uploaded')}</Tag>;
    if (p.status === 'local') return <Tag queued>{t('defects.photos.local')}</Tag>;
    if (p.status === 'failed') return <Tag tone="bad">{t(`defects.photos.error.${p.error ?? 'upload'}`, { mb: maxMb })}</Tag>;
    return <Tag tone="info">{t('defects.photos.uploading', { pct: Math.round(p.progress * 100) })}</Tag>;
  };

  return (
    <div className="grid" style={{ gap: 12 }}>
      <label
        htmlFor={id}
        className={`drop${drag ? ' over' : ''}${full ? ' full' : ''}`}
        aria-disabled={off}
        onDragOver={(e) => {
          if (off) return;
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (!off) add(e.dataTransfer.files);
        }}
      >
        <Icon name="upload" size={28} />
        <b>{full ? t('defects.photos.full', { max }) : t('defects.photos.add')}</b>
        <span className="muted">{t('defects.photos.help', { max, mb: maxMb })}</span>
        <span className="lbl">{t('defects.photos.count', { n: items.length, max })}</span>
        <input
          ref={input}
          id={id}
          type="file"
          accept="image/*"
          capture="environment"
          multiple
          disabled={off}
          className="visually-hidden"
          onChange={(e) => {
            if (e.target.files) add(e.target.files);
            e.target.value = '';
          }}
        />
      </label>
      {overflow > 0 && <Callout tone="warn" role="status">{t('defects.photos.overflow', { n: overflow, max })}</Callout>}
      <TileGrid>
        {items.map((p) => (
          <AttachmentTile
            key={p.key}
            src={p.previewUrl}
            name={p.file.name}
            sizeLabel={f.fileSize(p.file.size)}
            status={p.status}
            progress={p.progress}
            statusTag={statusTag(p)}
            onOpen={() => setOpen(p)}
            onRemove={() => onRemove(p.key)}
            onRetry={p.status === 'failed' && p.error === 'upload' ? () => onRetry(p.key) : undefined}
            removeLabel={t('defects.photos.remove')}
            retryLabel={t('defects.photos.retry')}
            openLabel={t('defects.photos.open')}
          />
        ))}
        {items.length === 0 && <EmptyTile>{t('defects.photos.none')}</EmptyTile>}
      </TileGrid>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.file.name ?? ''} closeLabel={t('common.actions.close')} wide>
        {open && <img src={open.previewUrl} alt={t('defects.photos.alt', { name: open.file.name })} style={{ width: '100%', maxHeight: '70vh', objectFit: 'contain', display: 'block' }} />}
      </Modal>
    </div>
  );
}
