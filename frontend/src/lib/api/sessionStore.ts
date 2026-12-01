/** Raised when any request returns 401, so the shell can show a recoverable "session expired" dialog. */
let expired = false;
const listeners = new Set<() => void>();
export const sessionStore = {
  get: () => expired,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  set(v: boolean) {
    expired = v;
    listeners.forEach((l) => l());
  },
};
