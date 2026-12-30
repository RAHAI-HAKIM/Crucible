import type { NcrDetail, NcrSummary } from '@/features/ncr/types';
import type { SessionUser } from '@/features/auth/types';

/* Invented test data, in the shape of backend/apps/ncr/presenters.py. */
export const ME = 'user-1';
export const OTHER = '0f0f0f0f-aaaa-4bbb-8ccc-0123456789ab';
const site = { id: 's1', name: 'Site 1' };

export const user = (allowedActions: string[]) =>
  ({ id: ME, name: 'Personne Un', workId: 'T-0001', role: 'QUALITY_INSPECTOR', initials: 'PU', site, siteScope: [site], roles: ['QUALITY_INSPECTOR'], allowedActions }) as unknown as SessionUser;

export const summary = (p: Partial<NcrSummary> = {}): NcrSummary => ({
  reference: 'NCR-2026-0001', status: 'OPEN', title: 'Alésage hors tolérance', lotCode: 'LOT-T-1', lotHeld: true, affectedQuantity: 12, disposition: null, createdAt: '2026-12-01T08:00:00Z', version: 1, ...p,
});

export const ncr = (p: Partial<NcrDetail> = {}): NcrDetail => ({
  reference: 'NCR-2026-0001', siteId: 's1', lotCode: 'LOT-T-1', inspectionId: null, status: 'OPEN', title: 'Alésage hors tolérance', description: 'Diamètre trop grand.', affectedQuantity: 12,
  openedBy: ME, disposition: null, justification: '', decidedBy: null, decidedAt: null, dispositionDoneAt: null, closedBy: null, closedAt: null, version: 3,
  createdAt: '2026-12-01T08:00:00Z', updatedAt: '2026-12-01T08:00:00Z',
  lot: { code: 'LOT-T-1', status: 'HELD', held: true, version: 2 }, defects: [{ reference: 'DEF-2026-0001', title: 'Rayure', status: 'NEW' }], containmentActions: [],
  allowedActions: { canContain: false, canDisposition: false, canClose: false }, ...p,
} as NcrDetail);
