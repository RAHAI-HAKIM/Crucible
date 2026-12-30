/** Test data only. Shapes follow the proposed types of the feature; nothing in `src` imports this file. */
import type { SessionUser } from '@/features/auth';
import type { CapaAction, CapaDetail, CapaSummary, ComparisonRow, LinkedNcr, MyAction } from '@/features/capa';

const site = { id: 'site-1', name: 'Site test' };
export const manager = { id: 'user-manager', name: 'Responsable Test' };
export const owner = { id: 'user-owner', name: 'Porteur Test' };

/** No CAPA right exists in the session: the rights come with each record. */
export const user = (id: string): SessionUser => ({
  id, name: 'Utilisateur Test', workId: 'T-0001', role: 'QUALITY_MANAGER', initials: 'UT', site, siteScope: [site], allowedActions: ['lot.view', 'defect.view'],
});

export const ncr = (over: Partial<LinkedNcr> = {}): LinkedNcr => ({
  reference: 'NCR-2026-0001', title: 'Longueur hors tolérance', description: 'Description de la RNC', status: 'CONTAINED', siteId: site.id, lotCode: 'LOT-TEST-1',
  defects: [{ reference: 'DEF-2026-0001', title: 'Longueur trop grande', status: 'NEW' }],
  containmentActions: [{ description: 'Pièces isolées', doneBy: manager.id, doneAt: '2026-12-01T08:00:00Z' }],
  ...over,
});

const ALL = { canEdit: true, canComplete: true, canAddEvidence: true };
export const action = (over: Partial<CapaAction> = {}): CapaAction => ({
  id: 'action-1', version: 4, updatedAt: '2026-12-02T08:00:00Z', type: 'corrective', description: 'Régler la butée', owner, dueDate: '2026-12-10',
  overdue: false, completedAt: null, evidence: [], allowedActions: ALL, ...over,
});
export const doneAction = action({ id: 'action-2', description: 'Former l’équipe', type: 'preventive', completedAt: '2026-12-05T08:00:00Z' });
export const myAction = (over: Partial<MyAction> = {}): MyAction => ({ ...action(), capaRef: 'CAPA-2026-0001', ...over });

const before = { from: '2026-11-01T00:00:00Z', to: '2026-11-30T00:00:00Z', defects: 12, inspected: 400, rate: 3 };
const after = { from: '2026-12-01T00:00:00Z', to: '2026-12-30T00:00:00Z', defects: 2, inspected: 410, rate: 0.49 };
export const comparison = (over: Partial<ComparisonRow> = {}): ComparisonRow => ({
  defectCode: { code: 'D-01', name: 'Longueur hors tolérance' }, line: { id: 'line-1', name: 'Ligne test' }, before, after, enoughData: true, ...over,
});

export const capa = (over: Partial<CapaDetail> = {}): CapaDetail => ({
  ref: 'CAPA-2026-0001', version: 7, updatedAt: '2026-12-02T08:00:00Z', status: 'ACTIONS_IN_PROGRESS', site, problem: 'Problème de la CAPA', team: [manager],
  ncrs: [ncr()], whys: ['Butée déréglée', 'Vis desserrée'], causes: [{ category: 'machine', description: 'Butée usée' }], rootCause: 'Pas de contrôle de la butée',
  actions: [action()], evidencePolicy: { maxPhotos: 5, maxPhotoMb: 10 },
  verification: { days: 30, startedAt: null, availableFrom: null, comparison: [], rounds: [] },
  closureBlockers: ['actions', 'period', 'effective'], openedBy: manager, openedAt: '2026-12-01T09:00:00Z', closedBy: null, closedAt: null,
  history: [{ id: 'event-1', at: '2026-12-01T09:00:00Z', actor: 'Responsable Test', action: 'TEST_EVENT' }],
  allowedActions: { canEdit: true, canAddAction: true, canVerify: true, canClose: true }, ...over,
});

/** The period is over and the figures are complete. */
export const verifiable = (over: Partial<CapaDetail> = {}) =>
  capa({
    status: 'IN_VERIFICATION', actions: [doneAction], closureBlockers: ['effective'],
    verification: { days: 30, startedAt: '2026-12-01T00:00:00Z', availableFrom: '2026-12-31T00:00:00Z', comparison: [comparison()], rounds: [] }, ...over,
  });

export const summary = (over: Partial<CapaSummary> = {}): CapaSummary => ({
  ref: 'CAPA-2026-0001', status: 'ACTIONS_IN_PROGRESS', problem: 'Première ligne\nSuite', ncrRefs: ['NCR-2026-0001', 'NCR-2026-0002'],
  actionsTotal: 3, actionsCompleted: 1, nextDueDate: '2026-12-10', overdue: true, openedBy: manager, openedAt: '2026-12-01T09:00:00Z', ...over,
});
