/**
 * Connectivity as the app sees it: the browser's online flag combined with a
 * simulated-offline switch (developer scenario panel). Framework-agnostic so the
 * API client can consult it without React.
 */
type Listener = () => void;

interface NetworkSnapshot {
  browserOnline: boolean;
  simulatedOffline: boolean;
  online: boolean;
}

let snapshot: NetworkSnapshot = {
  browserOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
  simulatedOffline: false,
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
};
const listeners = new Set<Listener>();

function update(patch: Partial<NetworkSnapshot>) {
  const next = { ...snapshot, ...patch };
  next.online = next.browserOnline && !next.simulatedOffline;
  snapshot = next;
  listeners.forEach((l) => l());
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => update({ browserOnline: true }));
  window.addEventListener('offline', () => update({ browserOnline: false }));
}

export const networkStore = {
  getSnapshot: () => snapshot,
  subscribe(l: Listener) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  setSimulatedOffline(v: boolean) {
    update({ simulatedOffline: v });
  },
  isOnline: () => snapshot.online,
};
