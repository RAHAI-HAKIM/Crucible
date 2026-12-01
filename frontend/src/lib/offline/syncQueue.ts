import { isApiError } from '@/lib/api/errors';
import { storage } from '@/lib/utils/storage';
import { networkStore } from './networkStore';

/**
 * Local queue for work captured while offline (blueprint §5.7, §11.2).
 * Items carry a client idempotency key so a retry never creates a duplicate.
 * A queued item is never presented as server-saved.
 *
 * Storage: localStorage adapter for the prototype. INTEGRATION: move to IndexedDB
 * (durable, larger quota, photo blobs) before production.
 */
export type SyncItemKind = 'inspection.result' | 'defect.create';
export type SyncItemStatus = 'queued' | 'syncing' | 'synced' | 'failed' | 'conflict';

export interface SyncItem {
  id: string; // idempotency key
  kind: SyncItemKind;
  /** Human-readable reference shown in the queue (e.g. "INS-2026-0142 · unit 08 · C-01"). */
  label: string;
  /** Record this item belongs to, used to show per-record unsynced counts. */
  recordRef: string;
  payload: unknown;
  createdAt: string;
  status: SyncItemStatus;
  attempts: number;
  errorMessage?: string;
  serverRef?: string;
  syncedAt?: string;
}

export type SyncProcessor = (item: SyncItem) => Promise<{ serverRef?: string }>;

type Listener = () => void;
const KEY = 'syncQueue.v1';
let items: SyncItem[] = storage.get<SyncItem[]>(KEY, []).map((i) => (i.status === 'syncing' ? { ...i, status: 'queued' } : i));
const listeners = new Set<Listener>();
const processors = new Map<SyncItemKind, SyncProcessor>();
let running = false;

function commit(next: SyncItem[]) {
  items = next;
  storage.set(KEY, items);
  listeners.forEach((l) => l());
}
const patch = (id: string, p: Partial<SyncItem>) => commit(items.map((i) => (i.id === id ? { ...i, ...p } : i)));

export const syncQueue = {
  getSnapshot: () => items,
  subscribe(l: Listener) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  register(kind: SyncItemKind, processor: SyncProcessor) {
    processors.set(kind, processor);
  },
  enqueue(item: Omit<SyncItem, 'status' | 'attempts' | 'createdAt'>) {
    if (items.some((i) => i.id === item.id)) return; // same idempotency key: already queued
    commit([...items, { ...item, status: 'queued', attempts: 0, createdAt: new Date().toISOString() }]);
  },
  pending: () => items.filter((i) => i.status !== 'synced'),
  async processAll() {
    if (running || !networkStore.isOnline()) return;
    running = true;
    try {
      for (const item of items.filter((i) => i.status === 'queued')) {
        if (!networkStore.isOnline()) break;
        const processor = processors.get(item.kind);
        if (!processor) continue;
        patch(item.id, { status: 'syncing', attempts: item.attempts + 1 });
        try {
          const { serverRef } = await processor(item);
          patch(item.id, { status: 'synced', serverRef, syncedAt: new Date().toISOString(), errorMessage: undefined });
        } catch (e) {
          if (isApiError(e) && e.kind === 'network') patch(item.id, { status: 'queued' });
          else if (isApiError(e) && e.kind === 'conflict') patch(item.id, { status: 'conflict', errorMessage: e.message });
          else patch(item.id, { status: 'failed', errorMessage: (e as Error).message });
        }
      }
    } finally {
      running = false;
    }
  },
  retry(id: string) {
    patch(id, { status: 'queued', errorMessage: undefined });
    void syncQueue.processAll();
  },
  /** Only for failed/conflict items, after explicit user confirmation. Never touches server data. */
  discard(id: string) {
    commit(items.filter((i) => i.id !== id));
  },
  clearSynced() {
    commit(items.filter((i) => i.status !== 'synced'));
  },
};

// Synchronise automatically when connectivity returns.
networkStore.subscribe(() => {
  if (networkStore.isOnline()) void syncQueue.processAll();
});
