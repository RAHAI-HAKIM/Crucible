import type { NamedRef } from '@/types/api';
import type { UserRole } from '@/types/domain';

export interface SessionUser {
  id: string;
  name: string;
  workId: string;
  role: UserRole;
  initials: string;
  site: NamedRef;
  /** sites this user may see (role scope) */
  siteScope: NamedRef[];
  /** every role the user holds; `role` is only the one displayed (live backend; absent in mock mode) */
  roles?: UserRole[];
  /** the backend's rights for the union of `roles` (decision 24); absent in mock mode */
  allowedActions?: string[];
  /** signed owner stamp for operations queued offline (Stage 6.2, decision 30); absent in mock mode */
  queueOwnerToken?: string;
}
