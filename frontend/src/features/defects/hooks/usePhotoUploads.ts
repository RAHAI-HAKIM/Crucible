import { useCallback, useEffect, useRef, useState } from 'react';
import { isApiError } from '@/lib/api';
import { networkStore } from '@/lib/offline';
import { defectService } from '../services/defectService';

export type PhotoStatus = 'uploading' | 'uploaded' | 'failed' | 'local';

export interface PhotoItem {
  key: string;
  file: File;
  previewUrl: string;
  status: PhotoStatus;
  progress: number;
  attachmentId: string | null;
  error: 'type' | 'size' | 'upload' | null;
}

/**
 * Manages photo evidence for a defect report: local preview, upload with progress, retry,
 * cancel on remove. Limits (count, size) come from the backend catalogue policy.
 * Offline: photos are kept as "local" and are NOT uploaded or persisted across reloads
 * (INTEGRATION: IndexedDB blob storage).
 */
export function usePhotoUploads(policy: { maxPhotos: number; maxPhotoMb: number } | undefined) {
  const [items, setItems] = useState<PhotoItem[]>([]);
  const controllers = useRef(new Map<string, AbortController>());
  const urls = useRef(new Set<string>());

  useEffect(() => {
    const ctrls = controllers.current;
    const u = urls.current;
    return () => {
      ctrls.forEach((c) => c.abort());
      u.forEach((x) => URL.revokeObjectURL(x));
    };
  }, []);

  const patch = useCallback((key: string, p: Partial<PhotoItem>) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...p } : x))), []);

  const upload = useCallback(
    async (key: string, file: File) => {
      if (!networkStore.isOnline()) {
        patch(key, { status: 'local', progress: 0 });
        return;
      }
      const ctrl = new AbortController();
      controllers.current.set(key, ctrl);
      patch(key, { status: 'uploading', progress: 0, error: null });
      try {
        const res = await defectService.uploadPhoto(file, (fr) => patch(key, { progress: fr }), ctrl.signal);
        patch(key, { status: 'uploaded', progress: 1, attachmentId: res.id });
      } catch (e) {
        if (ctrl.signal.aborted) return;
        if (isApiError(e) && e.kind === 'network') patch(key, { status: 'local', progress: 0 });
        else patch(key, { status: 'failed', error: isApiError(e) && e.fieldErrors.file ? 'type' : 'upload' });
      } finally {
        controllers.current.delete(key);
      }
    },
    [patch],
  );

  /** Returns how many files were rejected because the limit was reached. */
  const add = useCallback(
    (files: FileList | File[]) => {
      if (!policy) return 0;
      const list = Array.from(files);
      const room = Math.max(0, policy.maxPhotos - items.length);
      const accepted = list.slice(0, room);
      const fresh: PhotoItem[] = accepted.map((file) => {
        const previewUrl = URL.createObjectURL(file);
        urls.current.add(previewUrl);
        const bad: PhotoItem['error'] = !file.type.startsWith('image/') ? 'type' : file.size > policy.maxPhotoMb * 1048576 ? 'size' : null;
        return { key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, file, previewUrl, status: bad ? 'failed' : 'uploading', progress: 0, attachmentId: null, error: bad };
      });
      setItems((xs) => [...xs, ...fresh]);
      fresh.filter((x) => !x.error).forEach((x) => void upload(x.key, x.file));
      return list.length - accepted.length;
    },
    [items.length, policy, upload],
  );

  const remove = useCallback((key: string) => {
    controllers.current.get(key)?.abort();
    setItems((xs) => {
      const x = xs.find((i) => i.key === key);
      if (x) {
        URL.revokeObjectURL(x.previewUrl);
        urls.current.delete(x.previewUrl);
      }
      return xs.filter((i) => i.key !== key);
    });
  }, []);

  const retry = useCallback((key: string) => {
    const x = items.find((i) => i.key === key);
    if (x && x.error !== 'type' && x.error !== 'size') void upload(key, x.file);
  }, [items, upload]);

  const reset = useCallback(() => {
    controllers.current.forEach((c) => c.abort());
    setItems((xs) => {
      xs.forEach((x) => URL.revokeObjectURL(x.previewUrl));
      return [];
    });
  }, []);

  return {
    items,
    add,
    remove,
    retry,
    reset,
    busy: items.some((i) => i.status === 'uploading'),
    hasFailed: items.some((i) => i.status === 'failed'),
    attachmentIds: items.filter((i) => i.status === 'uploaded' && i.attachmentId).map((i) => i.attachmentId as string),
  };
}
