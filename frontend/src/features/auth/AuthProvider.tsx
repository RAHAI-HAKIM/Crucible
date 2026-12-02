import { useQuery } from '@tanstack/react-query';
import { createContext, useContext, type ReactNode } from 'react';
import { roleCan, type Action } from '@/lib/permissions';
import { authKeys, authService } from './services/authService';
import type { SessionUser } from './types';

interface AuthValue {
  user: SessionUser | undefined;
  loading: boolean;
  error: unknown;
  can: (a: Action) => boolean;
  refetch: () => void;
}
const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const q = useQuery({ queryKey: authKeys.me, queryFn: authService.me, staleTime: 5 * 60e3 });
  const value: AuthValue = {
    user: q.data,
    loading: q.isPending,
    error: q.error,
    can: (a) => roleCan(q.data?.role, a),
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
