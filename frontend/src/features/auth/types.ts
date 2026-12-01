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
}
