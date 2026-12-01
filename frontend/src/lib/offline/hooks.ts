import { useSyncExternalStore } from 'react';
import { networkStore } from './networkStore';
import { syncQueue, type SyncItem } from './syncQueue';

export const useNetwork = () => useSyncExternalStore(networkStore.subscribe, networkStore.getSnapshot);

export function useSyncQueue(): { items: SyncItem[]; pending: SyncItem[]; failed: SyncItem[] } {
  const items = useSyncExternalStore(syncQueue.subscribe, syncQueue.getSnapshot);
  return {
    items,
    pending: items.filter((i) => i.status === 'queued' || i.status === 'syncing'),
    failed: items.filter((i) => i.status === 'failed' || i.status === 'conflict'),
  };
}

/** Aggregate state for the global chip: online / offline / syncing / queued / failed. */
export type ConnectivityState = 'online' | 'offline' | 'queued' | 'syncing' | 'failed';
export function useConnectivityState(): { state: ConnectivityState; unsynced: number } {
  const { online } = useNetwork();
  const { items } = useSyncQueue();
  const unsynced = items.filter((i) => i.status !== 'synced').length;
  if (!online) return { state: 'offline', unsynced };
  if (items.some((i) => i.status === 'syncing')) return { state: 'syncing', unsynced };
  if (items.some((i) => i.status === 'failed' || i.status === 'conflict')) return { state: 'failed', unsynced };
  if (items.some((i) => i.status === 'queued')) return { state: 'queued', unsynced };
  return { state: 'online', unsynced };
}
