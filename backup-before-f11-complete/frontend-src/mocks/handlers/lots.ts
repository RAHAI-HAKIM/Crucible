/* MOCK BACKEND — lot hold / release endpoints (F4.5). */
import type { HeldLotSummary, LotDetail } from '@/features/lots/types';
import { defects, lots } from '../data/db';
import { PEOPLE } from '../data/master';
import { loc } from '../data/util';
import { roleCan } from '../permissions';
import { assertVersion, MockHttpError, route } from '../router';
import { lineRef, productRef } from './serialize';

const findLot = (code: string) => {
  const L = lots.find((x) => x.code === code);
  if (!L) throw new MockHttpError(404, { detail: 'Lot not found' });
  return L;
};

route('GET', '/lots/held', ({ locale }): HeldLotSummary[] =>
  lots
    .filter((x) => x.status === 'HELD' && x.hold)
    .map((x) => ({ code: x.code, product: productRef(x.productId, locale), line: lineRef(x.lineId, locale), reason: loc(x.hold!.reason, locale), heldAt: x.hold!.heldAt })),
);

route('GET', '/lots/:code', ({ params, locale, role }): LotDetail => {
  if (!roleCan(role, 'lot.view')) throw new MockHttpError(403, { detail: 'forbidden' });
  const L = findLot(params.code!);
  const rel = defects.filter((d) => d.lotCode === L.code);
  const insp = L.hold?.trigger === 'INSPECTION_REJECTED' ? L.hold.sourceRef : L.history.find((h) => h.action === 'INSPECTION_STARTED')?.ref;
  return {
    code: L.code, product: productRef(L.productId, locale), workOrder: L.workOrder, quantity: L.quantity, line: lineRef(L.lineId, locale), status: L.status,
    hold: L.hold ? { ...L.hold, reason: loc(L.hold.reason, locale), affectedQuantity: L.quantity } : null,
    release: L.release,
    containment: L.containment.map((c) => ({ ...c, label: loc(c.label, locale) })),
    history: L.history.slice().reverse(),
    chain: [
      { kind: 'PLAN', ref: `IP-${L.productId.replace('-', '')}-FINAL`, status: 'APPROVED', tone: 'ok' },
      ...(insp ? [{ kind: 'INSPECTION' as const, ref: insp, status: L.hold?.trigger === 'INSPECTION_REJECTED' ? 'REJECTED' : 'IN_PROGRESS', tone: (L.hold?.trigger === 'INSPECTION_REJECTED' ? 'bad' : 'warn') as 'bad' | 'warn' }] : []),
      ...rel.slice(0, 3).map((d) => ({ kind: 'DEFECT' as const, ref: d.ref, status: d.severity, tone: (d.severity === 'CRITICAL' ? 'bad' : 'warn') as 'bad' | 'warn' })),
      ...(L.ncrRef ? [{ kind: 'NCR' as const, ref: L.ncrRef, status: 'OPEN', tone: 'info' as const }] : []),
      ...(L.release ? [{ kind: 'RELEASE' as const, ref: L.code, status: 'RELEASED', tone: 'ok' as const }] : []),
    ],
    relatedDefects: rel.map((d) => ({ ref: d.ref, title: typeof d.title === 'string' ? d.title : loc(d.title, locale), severity: d.severity, status: d.status, detectedAt: d.detectedAt })),
    ncrRef: L.ncrRef,
    version: L.version,
    updatedAt: L.updatedAt,
    allowedActions: { canRelease: L.status === 'HELD' && roleCan(role, 'lot.release') },
  };
});

route('POST', '/lots/:code/release', ({ params, body, role }) => {
  if (!roleCan(role, 'lot.release')) throw new MockHttpError(403, { code: 'forbidden', detail: 'Only a Quality Manager can release a held lot.' });
  const L = findLot(params.code!);
  const b = body as { reason: string; expectedVersion: number };
  assertVersion(L.version, b.expectedVersion);
  if (L.status !== 'HELD') throw new MockHttpError(409, { code: 'not_held', detail: 'Lot is no longer on hold.' });
  if (!b.reason?.trim()) throw new MockHttpError(400, { errors: { reason: ['required'] } });
  const now = new Date().toISOString();
  L.status = 'RELEASED';
  L.release = { by: PEOPLE[role].name, at: now, reason: b.reason };
  L.history.push({ id: `${L.code}-rel${Date.now()}`, at: now, action: 'LOT_RELEASED', actor: PEOPLE[role].name, reason: b.reason });
  L.version++;
  L.updatedAt = now;
  return { status: L.status, version: L.version };
});
