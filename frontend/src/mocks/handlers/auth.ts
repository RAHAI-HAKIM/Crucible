/* MOCK BACKEND — session. The role comes from the Scenario panel (prototype only). */
import type { SessionUser } from '@/features/auth/types';
import { PEOPLE, SITES } from '../data/master';
import { loc } from '../data/util';
import { route } from '../router';

route('POST', '/auth/logout', () => undefined);

route('GET', '/auth/me', ({ role, locale }): SessionUser => {
  const p = PEOPLE[role];
  return {
    id: p.id, name: p.name, workId: p.workId, role,
    initials: p.name.split(' ').map((x) => x[0]).join(''),
    site: { id: SITES[0]!.id, name: loc(SITES[0]!.name, locale) },
    siteScope: SITES.map((s) => ({ id: s.id, name: loc(s.name, locale) })),
  };
});
