import { syncQueue, type SyncItem } from '@/lib/offline';
import type { SaveResultPayload } from '../types';
import { inspectionService } from './inspectionService';

export interface QueuedResult {
  inspectionId: string;
  payload: SaveResultPayload;
}

/** Replays a result captured offline, as its owner (signed token, decision 30). The idempotency key prevents a duplicate on retry. */
export function registerInspectionSync() {
  syncQueue.register('inspection.result', async (item: SyncItem) => {
    const { inspectionId, payload } = item.payload as QueuedResult;
    await inspectionService.saveResult(inspectionId, payload, item.id, item.owner?.token);
    return {};
  });
}
