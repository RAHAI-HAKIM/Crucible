import type { ReactNode } from 'react';
import { PageSkeleton, PermissionDenied } from '@/components';
import { useAuth } from '@/features/auth';
import { isApiError } from '@/lib/api';
import type { Action } from '@/lib/permissions';

/** Route-level permission gate for UI visibility. The backend still enforces every call. */
export function Guard({ action, children }: { action: Action; children: ReactNode }) {
  const { user, loading, error, can } = useAuth();
  if (loading) return <PageSkeleton />;
  // not signed in is not "not allowed": the login page or the session dialog opens over an empty page
  if (!user && isApiError(error) && error.kind === 'unauthorised') return <PageSkeleton />;
  if (!user || !can(action)) return <PermissionDenied />;
  return <>{children}</>;
}
