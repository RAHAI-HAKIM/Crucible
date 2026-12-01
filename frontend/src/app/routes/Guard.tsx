import type { ReactNode } from 'react';
import { PageSkeleton, PermissionDenied } from '@/components';
import { useAuth } from '@/features/auth';
import type { Action } from '@/lib/permissions';

/** Route-level permission gate for UI visibility. The backend still enforces every call. */
export function Guard({ action, children }: { action: Action; children: ReactNode }) {
  const { user, loading, can } = useAuth();
  if (loading) return <PageSkeleton />;
  if (!user || !can(action)) return <PermissionDenied />;
  return <>{children}</>;
}
