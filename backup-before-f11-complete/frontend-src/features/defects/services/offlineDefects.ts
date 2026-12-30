import { syncQueue, type SyncItem } from '@/lib/offline';
import type { CreateDefectPayload } from '../types';
import { defectService } from './defectService';

/**
 * Defects reported offline are queued without photos uploaded; their local photos
 * stay on the device until sync. INTEGRATION: persist photo blobs in IndexedDB.
 */
export function registerDefectSync() {
  syncQueue.register('defect.create', async (item: SyncItem) => {
    const payload = item.payload as CreateDefectPayload;
    const res = await defectService.create(payload, item.id, item.owner?.token); // sent as its owner (decision 30)
    return { serverRef: res.reference };
  });
}
