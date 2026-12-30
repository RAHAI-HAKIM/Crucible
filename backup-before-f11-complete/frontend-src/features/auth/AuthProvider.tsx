import { useQuery } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { IS_MOCK, isApiError } from '@/lib/api';
import { sessionStore } from '@/lib/api/sessionStore';
import { syncQueue } from '@/lib/offline';
import { roleCan, type Action } from '@/lib/permissions';
import { authKeys, authService } from './services/authService';
import type { SessionUser } from './types';

/**
 * Cross-tab user switch (Stage 6.2.3). Every tab of one browser shares the session cookie, so a sign-out or a
 * sign-in in one tab changes who the other tabs are talking to, often without any 401 there. Each tab publishes the
 * user its fresh /auth/me names under this key; a tab that holds another user's state (cache, mounted forms,
 * drafts, queue owner) reloads when a different id, or the empty id of a sign-out, is published.
 * Not an authentication or authorization mechanism: the backend stays authoritative.
 */
export const ACTIVE_USER_KEY = 'crucible.activeUser';

/** Publishes the signed-in user id ('' after a confirmed sign-out). Writes only on change, so no event loops. */
export function publishActiveUser(userId: string) {
  try {
    if (localStorage.getItem(ACTIVE_USER_KEY) !== userId) localStorage.setItem(ACTIVE_USER_KEY, userId);
  } catch {
    /* storage unavailable: the session dialog's identity check still protects this tab */
  }
}

/** True when no user is recorded on this device: never signed in, or signed out. Unreadable storage counts as unknown. */
function noKnownUser() {
  try {
    return !localStorage.getItem(ACTIVE_USER_KEY);
  } catch {
    return false;
  }
}

interface AuthValue {
  user: SessionUser | undefined;
  loading: boolean;
  error: unknown;
  /** No session, and none to restore on this device: the login page is opening. */
  signingIn: boolean;
  can: (a: Action) => boolean;
  refetch: () => void;
}
const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const q = useQuery({ queryKey: authKeys.me, queryFn: authService.me, staleTime: 5 * 60e3 });
  // The offline queue sends only the signed-in user's own items (Stage 6.2, decision 30). React Query keeps the
  // last good /auth/me data after a 401, so that data names the queue owner only while it is newer than the last
  // 401 seen anywhere (Stage 6.2.1). A 401 clears the owner; fresh data after signing in again sets it back.
  const lostAt = useSyncExternalStore(sessionStore.subscribe, sessionStore.lostAt);
  const userId = q.data && q.dataUpdatedAt > lostAt ? q.data.id : undefined;
  const token = userId ? q.data?.queueOwnerToken : undefined;
  useEffect(() => {
    syncQueue.setCurrentUser(userId ? { userId, token } : null);
  }, [userId, token]);

  // Whose state this tab holds: the last /auth/me user, even when that data is stale after a 401.
  const heldUser = useRef<string | undefined>(undefined);
  heldUser.current = q.data?.id;
  useEffect(() => {
    if (userId) publishActiveUser(userId);
  }, [userId]);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== ACTIVE_USER_KEY || e.storageArea !== localStorage) return;
      const held = heldUser.current;
      // nothing of a user here yet, or the same user: no reload
      if (!held || e.newValue === held) return;
      syncQueue.setCurrentUser(null); // nothing more is sent for the old user while the page reloads
      window.location.reload();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  // First visit (or after a sign-out): there is no session that could have expired, so go to the login page. When a
  // user is recorded, or this tab holds one, the session did end and the "session expired" dialog stays.
  const signingIn = !IS_MOCK && !q.data && isApiError(q.error) && q.error.kind === 'unauthorised' && noKnownUser();
  useEffect(() => {
    if (signingIn) window.location.replace(`/accounts/login/?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  }, [signingIn]);
  const value: AuthValue = {
    user: q.data,
    loading: q.isPending,
    error: q.error,
    signingIn,
    // The backend's allowedActions (union of all roles) win; the local role table is the mock-mode fallback.
    can: (a) => (q.data?.allowedActions ? q.data.allowedActions.includes(a) : roleCan(q.data?.role, a)),
    refetch: () => void q.refetch(),
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** Presentation-only permission check. The backend remains authoritative. */
export const usePermissions = () => useAuth().can;
