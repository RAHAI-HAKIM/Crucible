import type { MessageKey } from '@/i18n';
import type { IconName } from '@/design-system';
import type { Action } from '@/lib/permissions';

export interface NavItem {
  to: string;
  labelKey: MessageKey;
  icon: IconName;
  action?: Action;
  /** later-release feature: route exists as a placeholder */
  future?: boolean;
  /** route prefixes that mark this item active */
  match: string[];
  sub?: Array<{ to: string; labelKey: MessageKey; end?: boolean; action?: Action }>;
  badge?: 'triage' | 'held';
}

export interface NavGroup {
  labelKey: MessageKey;
  items: NavItem[];
}

/** Sprint 1 scope is F4 only: inspections and the lots they hold. Other features keep their code
 *  but are not offered in the navigation until they are built (see docs/process/sprints). */
export const NAV_GROUPS: NavGroup[] = [
  {
    labelKey: 'ui.nav.g.ops',
    items: [
      {
        to: '/inspections', labelKey: 'ui.nav.insp', icon: 'insp', action: 'inspection.view', match: ['/inspections'],
        sub: [
          { to: '/inspections', labelKey: 'ui.sub.sched', end: true },
          { to: '/inspections/new', labelKey: 'ui.sub.newinsp', action: 'inspection.execute' },
          { to: '/inspections/sync', labelKey: 'ui.sub.sync' },
        ],
      },
      { to: '/lots', labelKey: 'ui.nav.lots', icon: 'lot', action: 'lot.view', match: ['/lots'], badge: 'held' },
    ],
  },
];
