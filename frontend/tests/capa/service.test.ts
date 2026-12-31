import { answerWith } from '../setup';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldErrors, isApiMissing, isClosedMeanwhile, isPinNotSet, isVersionConflict } from '@/features/capa/services/capaErrors';
import { capaService } from '@/features/capa/services/capaService';
import { ApiError } from '@/lib/api';

/* What the proposed service sends. The answers are written here: this proves nothing about a real CAPA backend. */

const C = { ref: 'CAPA-2026-0001', version: 7 };
const A = { id: 'action-1', version: 4 };

test('every change carries the version that was read', async () => {
  const sent = answerWith(200, {});
  await capaService.updateProblem(C, { problem: 'P', memberIds: [] });
  await capaService.updateAnalysis(C, { whys: [], causes: [], rootCause: '' });
  await capaService.verify(C, { effective: true, comment: '' });
  await capaService.close(C, '0000');
  await capaService.updateAction(A, { type: 'corrective', description: 'D', ownerId: 'u', dueDate: '2026-12-10' });
  await capaService.addEvidence(A, ['file-1']);
  await capaService.completeAction(A);
  assert.equal(sent.length, 7);
  sent.forEach((r, i) => {
    const version = i < 4 ? 7 : 4;
    assert.equal((r.body as { expectedVersion: number }).expectedVersion, version, r.url);
    assert.match(r.headers['If-Match'] ?? '', new RegExp(String(version)), r.url);
    assert.notEqual(r.method, 'DELETE');
  });
});

test('creations carry the idempotency key', async () => {
  const sent = answerWith(201, { ref: C.ref });
  await capaService.create({ ncrRefs: ['NCR-2026-0001'], problem: 'P', memberIds: [] }, 'key-1');
  await capaService.addAction(C.ref, { type: 'preventive', description: 'D', ownerId: 'u', dueDate: '2026-12-10' }, 'key-2');
  assert.deepEqual(sent.map((r) => r.headers['Idempotency-Key']), ['key-1', 'key-2']);
});

test('filters that are not used are not sent', async () => {
  const sent = answerWith(200, {});
  await capaService.list({ q: ' ', status: 'all', owner: 'all', overdue: false, ncr: '', lot: '', page: 1 });
  await capaService.list({ q: 'x', status: 'CLOSED', owner: 'u1', overdue: true, ncr: 'NCR-2026-0001', lot: 'LOT-1', page: 2 });
  assert.doesNotMatch(sent[0]!.url, /q=|status=|owner=|overdue=|ncr=|lot=/);
  for (const part of ['q=x', 'status=CLOSED', 'owner=u1', 'overdue=true', 'ncr=NCR-2026-0001', 'lot=LOT-1', 'page=2']) assert.ok(sent[1]!.url.includes(part), part);
});

const refusal = (status: number, body: unknown) => {
  answerWith(status, body);
  return capaService.detail('x').then(() => assert.fail('no error'), (e: unknown) => e);
};

test('refusals are told apart', async () => {
  assert.ok(isVersionConflict(await refusal(409, { code: 'version_conflict' })));
  assert.ok(isClosedMeanwhile(await refusal(409, { code: 'capa_closed' })));
  assert.ok(isPinNotSet(await refusal(422, { code: 'pin_not_set' })));
  assert.ok(!isPinNotSet(await refusal(422, { code: 'pin_invalid' })));
  assert.ok(isApiMissing(await refusal(404, {})));
  assert.ok(!isApiMissing(await refusal(500, {})));
});

test('field errors go to their field; an unknown one asks for a general message', () => {
  const error = (e: Record<string, string[]>) => new ApiError({ kind: 'validation', status: 400, fieldErrors: e });
  assert.deepEqual(fieldErrors(error({ ownerId: ['required'], dueDate: ['past'] }), ['ownerId', 'dueDate']), { fields: [['ownerId', 'ownerRequired'], ['dueDate', 'invalid']], complete: true });
  assert.deepEqual(fieldErrors(error({ site: ['invalid'] }), ['ownerId']), { fields: [], complete: false });
});
