/** Raised when any request returns 401, so the shell can show a recoverable "session expired" dialog. */
let expired = false;
/** When a 401 was last seen (ms). Session data loaded before that moment is no longer trusted (Stage 6.2.1). */
let lostAt = 0;
const listeners = new Set<() => void>();
export const sessionStore = {
  get: () => expired,
  lostAt: () => lostAt,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  set(v: boolean) {
    expired = v;
    if (v) lostAt = Date.now();
    listeners.forEach((l) => l());
  },
};
