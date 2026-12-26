import { useSyncExternalStore } from 'react';
import { networkStore } from './networkStore';
import { isMine, syncQueue, type SyncItem } from './syncQueue';

export const useNetwork = () => useSyncExternalStore(networkStore.subscribe, networkStore.getSnapshot);

/**
 * The signed-in user's own queued items (Stage 6.2). `othersWaiting` is only an aggregate count of unsent items
 * that belong to another session or to no known owner: no names, ids, times, labels or values.
 */
export function useSyncQueue(): { items: SyncItem[]; pending: SyncItem[]; failed: SyncItem[]; othersWaiting: number } {
  const { items: all, current } = useSyncExternalStore(syncQueue.subscribe, syncQueue.getSnapshot);
  const items = all.filter((i) => isMine(i, current));
  return {
    items,
    pending: items.filter((i) => i.status === 'queued' || i.status === 'syncing' || i.status === 'blocked_auth'),
    failed: items.filter((i) => i.status === 'failed' || i.status === 'conflict'),
    othersWaiting: all.filter((i) => !isMine(i, current) && i.status !== 'synced').length,
  };
}

/** Aggregate state for the global chip: online / offline / syncing / queued / failed (own items only). */
export type ConnectivityState = 'online' | 'offline' | 'queued' | 'syncing' | 'failed';
export function useConnectivityState(): { state: ConnectivityState; unsynced: number } {
  const { online } = useNetwork();
  const { items } = useSyncQueue();
  const unsynced = items.filter((i) => i.status !== 'synced').length;
  if (!online) return { state: 'offline', unsynced };
  if (items.some((i) => i.status === 'syncing')) return { state: 'syncing', unsynced };
  if (items.some((i) => i.status === 'failed' || i.status === 'conflict')) return { state: 'failed', unsynced };
  if (items.some((i) => i.status === 'queued' || i.status === 'blocked_auth')) return { state: 'queued', unsynced };
  return { state: 'online', unsynced };
}
