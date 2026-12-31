import type { MessageKey } from '@/i18n';
import type { IconName } from '@/design-system';
import type { Action } from '@/lib/permissions';
import { IS_MOCK, OFFLINE_QUEUE_ENABLED } from '@/lib/api/config';
import { BACKEND_READY } from '@/lib/readiness';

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

/** Information architecture of the design reference: Operations · Quality · System. */
export const NAV_GROUPS: NavGroup[] = [
  {
    labelKey: 'ui.nav.g.ops',
    items: [
      { to: '/dashboard', labelKey: 'ui.nav.dash', icon: 'dash', action: 'dashboard.view', match: ['/dashboard'] },
      {
        to: '/inspections', labelKey: 'ui.nav.insp', icon: 'insp', action: 'inspection.view', match: ['/inspections'],
        sub: [
          { to: '/inspections', labelKey: 'ui.sub.sched', end: true },
          { to: '/inspections/new', labelKey: 'ui.sub.newinsp', action: 'inspection.execute' },
          // the sync centre is listed only while the offline queue is on (decision 52); its route stays reachable
          ...(OFFLINE_QUEUE_ENABLED ? [{ to: '/inspections/sync', labelKey: 'ui.sub.sync' as const, action: 'inspection.execute' as const }] : []),
        ],
      },
      { to: '/inspection-plans', labelKey: 'ui.nav.plans', icon: 'plan', future: !BACKEND_READY.plans, match: ['/inspection-plans'] },
    ],
  },
  {
    labelKey: 'ui.nav.g.qual',
    items: [
      {
        to: '/defects', labelKey: 'ui.nav.def', icon: 'defect', action: 'defect.view', match: ['/defects', '/ncr'], badge: 'triage',
        sub: [
          { to: '/defects', labelKey: 'ui.sub.inbox', end: true },
          { to: '/defects/new', labelKey: 'ui.sub.newdef', action: 'defect.report' },
          { to: '/ncr', labelKey: 'ui.sub.ncr', action: 'ncr.view' },
        ],
      },
      {
        to: '/capa', labelKey: 'ui.nav.capa', icon: 'capa', future: !BACKEND_READY.capa, match: ['/capa', '/my-actions'],
        ...(BACKEND_READY.capa && { sub: [{ to: '/capa', labelKey: 'nav.capa' as const, end: true }, { to: '/my-actions', labelKey: 'future.myActions' as const }] }),
      },
      { to: '/lots', labelKey: 'ui.nav.lots', icon: 'lot', action: 'lot.view', match: ['/lots'], badge: 'held' },
      { to: '/reports', labelKey: 'ui.nav.rep', icon: 'report', action: 'defect.export', match: ['/reports', '/analysis'] },
    ],
  },
  {
    labelKey: 'ui.nav.g.sys',
    items: [
      { to: '/notifications', labelKey: 'ui.nav.notif', icon: 'bell', future: true, match: ['/notifications'] },
      IS_MOCK
        ? { to: '/admin', labelKey: 'ui.nav.admin', icon: 'admin', future: true, match: ['/admin'] }
        : {
            to: '/admin/master-data', labelKey: 'ui.nav.admin', icon: 'admin', action: 'masterdata.manage', match: ['/admin'],
            sub: [
              { to: '/admin/master-data', labelKey: 'ui.sub.masterdata', end: true },
              { to: '/admin/master-data/import', labelKey: 'ui.sub.dataimport' },
              ...(BACKEND_READY.backup ? [{ to: '/admin/backup', labelKey: 'backup.title' as const }] : []),
            ],
          },
    ],
  },
];
