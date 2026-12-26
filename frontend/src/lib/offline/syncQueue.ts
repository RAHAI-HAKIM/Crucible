import { ApiError, isApiError } from '@/lib/api/errors';
import { sessionStore } from '@/lib/api/sessionStore';
import { storage } from '@/lib/utils/storage';
import { networkStore } from './networkStore';

/**
 * Local queue for work captured while offline (blueprint §5.7, §11.2).
 * Items carry a client idempotency key so a retry never creates a duplicate.
 * A queued item is never presented as server-saved.
 *
 * Owner-bound (Stage 6.2, decision 30): every item belongs to the user who captured it and carries the signed
 * owner token from /auth/me. Only that user's session sends, retries or discards it, and the server checks the
 * token again before writing. Other users of the device see only an aggregate count. Items from the earlier
 * unowned queue (v1) are kept as owner-unknown: never sent, never discarded.
 *
 * Storage: localStorage adapter for the prototype. It is NOT protected against a technically skilled person with
 * access to the shared browser profile (documented residual risk). INTEGRATION: IndexedDB before production.
 */
export type SyncItemKind = 'inspection.result' | 'defect.create';
export type SyncItemStatus = 'queued' | 'syncing' | 'synced' | 'failed' | 'conflict' | 'blocked_auth';

export interface SyncOwner {
  userId: string;
  /** signed by the server; absent in mock mode */
  token?: string;
}

export interface SyncItem {
  id: string; // idempotency key
  /** who captured it; null for items migrated from the unowned v1 queue */
  owner: SyncOwner | null;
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

/** What the hooks read: every item plus the signed-in owner (null while unknown). */
export interface SyncState {
  items: SyncItem[];
  current: SyncOwner | null;
}

type Listener = () => void;
const KEY = 'syncQueue.v2';
const LEGACY_KEY = 'syncQueue.v1';

function load(): SyncItem[] {
  const own = storage.get<SyncItem[]>(KEY, []);
  const seen = new Set(own.map((i) => i.id));
  // v1 items are copied, never removed from v1, and stay owner-unknown (Q2)
  const legacy = storage
    .get<Array<Omit<SyncItem, 'owner'>>>(LEGACY_KEY, [])
    .filter((i) => !seen.has(i.id) && i.status !== 'synced')
    .map((i) => ({ ...i, owner: null }));
  return [...own, ...legacy].map((i) => (i.status === 'syncing' ? { ...i, status: 'queued' } : i));
}

let state: SyncState = { items: load(), current: null };
const listeners = new Set<Listener>();
const processors = new Map<SyncItemKind, SyncProcessor>();
let running: Promise<void> | null = null;

const emit = () => listeners.forEach((l) => l());
function commit(next: SyncItem[]) {
  state = { ...state, items: next };
  storage.set(KEY, next);
  emit();
}
const patch = (id: string, p: Partial<SyncItem>) => commit(state.items.map((i) => (i.id === id ? { ...i, ...p } : i)));

/** True only for items captured by the signed-in user. Owner-unknown items are nobody's. */
export const isMine = (i: SyncItem, current: SyncOwner | null = state.current) => !!current && !!i.owner && i.owner.userId === current.userId;
const stillOwner = (userId: string) => state.current?.userId === userId;
const ownerCode = (e: unknown) => (isApiError(e) && (e.code === 'queue_owner_mismatch' || e.code === 'queue_owner_invalid') ? e.code : null);

/** Sends the owner's queued items one by one. The owner is checked again before each item. */
async function run(owner: SyncOwner): Promise<void> {
  for (const item of state.items.filter((i) => i.status === 'queued' && isMine(i, owner))) {
    // a sign-out, a different user or a 401 stops the loop before the next item
    if (!networkStore.isOnline() || !stillOwner(owner.userId) || sessionStore.get()) break;

    const processor = processors.get(item.kind);
    if (!processor) continue;
    patch(item.id, { status: 'syncing', attempts: item.attempts + 1 });
    try {
      const { serverRef } = await processor(item);
      patch(item.id, { status: 'synced', serverRef, syncedAt: new Date().toISOString(), errorMessage: undefined });
    } catch (e) {
      const code = ownerCode(e);
      if (isApiError(e) && e.kind === 'network') patch(item.id, { status: 'queued' });
      else if (isApiError(e) && e.kind === 'unauthorised') {
        // session gone mid-replay: keep the item for its owner, stop, and offer sign-in
        patch(item.id, { status: 'blocked_auth', errorMessage: undefined });
        sessionStore.set(true);
        break;
      } else if (code === 'queue_owner_mismatch') {
        // the session changed under the request: keep it queued for its owner and stop
        patch(item.id, { status: 'queued' });
        break;
      } else if (isApiError(e) && e.kind === 'conflict' && !code) patch(item.id, { status: 'conflict', errorMessage: e.message });
      else patch(item.id, { status: 'failed', errorMessage: (e as Error).message });
    }
  }
}

export const syncQueue = {
  getSnapshot: () => state,
  subscribe(l: Listener) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  register(kind: SyncItemKind, processor: SyncProcessor) {
    processors.set(kind, processor);
  },
  /**
   * Set from /auth/me (AuthProvider), cleared on sign-out or an expired session. Nothing is sent while no user is
   * known. When the owner is back, their items paused by an expired session are queued again.
   */
  setCurrentUser(owner: SyncOwner | null) {
    const same = state.current?.userId === owner?.userId && state.current?.token === owner?.token;
    if (same) return;
    state = { ...state, current: owner };
    if (owner) {
      const resumed = state.items.map((i) => (isMine(i, owner) && i.status === 'blocked_auth' ? { ...i, status: 'queued' as const } : i));
      commit(resumed);
      void syncQueue.processAll();
    } else emit();
  },
  enqueue(item: Omit<SyncItem, 'status' | 'attempts' | 'createdAt' | 'owner'>) {
    const owner = state.current;
    // No known user: refuse rather than queue work nobody owns. The form keeps the input; the session dialog opens.
    if (!owner) throw new ApiError({ kind: 'unauthorised', status: 401, message: 'no signed-in user for the offline queue' });
    if (state.items.some((i) => i.id === item.id)) return; // same idempotency key: already queued
    commit([...state.items, { ...item, owner, status: 'queued', attempts: 0, createdAt: new Date().toISOString() }]);
  },
  processAll(): Promise<void> {
    const owner = state.current;
    // nothing is sent while no owner is known or a 401 is outstanding (the session dialog is open)
    if (running || !owner || !networkStore.isOnline() || sessionStore.get()) return running ?? Promise.resolve();
    running = run(owner).finally(() => {
      running = null;
    });
    return running;
  },
  /**
   * Sign-out (Stage 6.2.1): no further item starts, then waits up to `timeoutMs` for the request already sent.
   * Resolves true when nothing is left in flight. On false, the in-flight item stays "syncing" on the device and is
   * sent again with the same idempotency key at its owner's next sign-in, so it still has at most one effect.
   */
  async stop(timeoutMs: number): Promise<boolean> {
    syncQueue.setCurrentUser(null);
    if (!running) return true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<false>((r) => (timer = setTimeout(() => r(false), timeoutMs)));
    const drained = await Promise.race([running.then(() => true as const), timeout]);
    clearTimeout(timer);
    return drained;
  },
  retry(id: string) {
    const item = state.items.find((i) => i.id === id);
    if (!item || !isMine(item)) return;
    patch(id, { status: 'queued', errorMessage: undefined });
    void syncQueue.processAll();
  },
  /** Only the owner's failed/conflict items, after explicit confirmation. Never touches server data. */
  discard(id: string) {
    const item = state.items.find((i) => i.id === id);
    if (!item || !isMine(item) || (item.status !== 'failed' && item.status !== 'conflict')) return;
    commit(state.items.filter((i) => i.id !== id));
  },
  clearSynced() {
    commit(state.items.filter((i) => !(i.status === 'synced' && isMine(i))));
  },
};

// Synchronise automatically when connectivity returns (the signed-in owner's items only).
networkStore.subscribe(() => {
  if (networkStore.isOnline()) void syncQueue.processAll();
});
