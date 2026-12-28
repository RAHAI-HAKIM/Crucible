import { createRequire } from 'node:module';

/** Import this first: the few browser objects the application reads when it loads, which Node does not have. */
const kept = new Map<string, string>();
const localStorage = {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
};
Object.defineProperty(globalThis, 'localStorage', { value: localStorage, configurable: true });
Object.defineProperty(globalThis.navigator, 'onLine', { value: true, configurable: true });
Object.defineProperty(globalThis, 'document', { value: { get cookie() { return 'csrftoken=test-token'; }, set cookie(_: string) {} }, configurable: true });

// Rendering outside a browser asks each external store for a server value; the application, which never renders on a
// server, gives none. The current value is used instead. `require` patches React before anything imports it.
const React = createRequire(import.meta.url)('react') as { useSyncExternalStore: typeof import('react').useSyncExternalStore };
const useStore = React.useSyncExternalStore;
React.useSyncExternalStore = (subscribe, get, getServer) => useStore(subscribe, get, getServer ?? get);

export interface Sent {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: unknown;
}

/** Replaces `fetch`: every request is recorded and gets this answer. */
export function answerWith(status: number, body: unknown): Sent[] {
  const sent: Sent[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({
      method: init.method ?? 'GET',
      url,
      headers: init.headers as Record<string, string>,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return sent;
}
