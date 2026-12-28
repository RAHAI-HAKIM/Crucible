import { answerWith } from '../setup';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { duplicatePlan, fieldErrors, isStatusChanged, isVersionConflict } from '@/features/inspection-plans/services/planErrors';
import { planService } from '@/features/inspection-plans/services/planService';
import type { CharacteristicPayload, RulesPayload } from '@/features/inspection-plans/types';

/* The paths are the PROPOSED ones: these tests fix what the frontend sends, not what a server accepts. */

const record = { id: 'r/1', version: 7 };
const failure = (run: Promise<unknown>) => run.then(() => assert.fail('the request should fail'), (e: unknown) => e);

test('the list sends only the filters in use', async () => {
  const sent = answerWith(200, { results: [], count: 0, page: 2, pageSize: 25 });
  await planService.list({ q: '  shaft ', product: 'all', stage: 'FINAL', status: 'all', page: 2 });
  assert.equal(sent[0]?.method, 'GET');
  assert.equal(sent[0]?.url, '/api/v1/plans?q=shaft&stage=FINAL&page=2');
});

test('creations carry an idempotency key', async () => {
  const sent = answerWith(201, { id: 'x' });
  await planService.create({ siteId: 's', productId: 'p', stage: 'FINAL', code: 'C', nameFr: 'N', nameAr: '', nameEn: '' }, 'k1');
  await planService.createVersion('p1', {} as RulesPayload, 'k2');
  await planService.copyVersion('p1', 'v1', 'k3');
  await planService.addCharacteristic('v1', {} as CharacteristicPayload, 'k4');
  assert.deepEqual(sent.map((r) => r.headers['Idempotency-Key']), ['k1', 'k2', 'k3', 'k4']);
  assert.deepEqual(sent[2]?.body, { copyFromId: 'v1' });
});

test('changes to a record carry the version the user read, and nothing is deleted', async () => {
  const sent = answerWith(200, {});
  await planService.updateRules(record, {} as RulesPayload);
  await planService.submit(record);
  await planService.approve(record, 'one approver on site');
  await planService.returnToDraft(record, 'wrong limit');
  await planService.updateCharacteristic(record, {} as CharacteristicPayload);
  await planService.removeCharacteristic(record);
  await planService.reorder(record, ['b', 'a']);
  for (const r of sent) {
    assert.equal(r.headers['If-Match'], '"7"', r.url);
    assert.equal((r.body as { expectedVersion: number }).expectedVersion, 7, r.url);
    assert.equal(r.headers['X-CSRFToken'], 'test-token');
    assert.ok(['POST', 'PATCH'].includes(r.method));
    assert.ok(r.url.includes('r%2F1'), 'the id is encoded');
  }
  assert.equal((sent[2]?.body as { reason: string }).reason, 'one approver on site');
  assert.equal((sent[3]?.body as { comment: string }).comment, 'wrong limit');
  assert.deepEqual((sent[6]?.body as { ids: string[] }).ids, ['b', 'a']);
});

test('conflicts of the backend services are recognised', async () => {
  answerWith(409, { code: 'invalid_plan_status', detail: '', status: 'APPROVED' });
  const changed = await failure(planService.submit(record));
  assert.ok(isStatusChanged(changed) && !isVersionConflict(changed));
  answerWith(409, { code: 'plan_version_locked', detail: '' });
  assert.ok(isStatusChanged(await failure(planService.updateRules(record, {} as RulesPayload))));
  answerWith(409, { code: 'version_conflict', detail: '' });
  assert.ok(isVersionConflict(await failure(planService.submit(record))));
});

test('an existing active plan is named', async () => {
  answerWith(409, { code: 'active_plan_exists', planId: 'p9', planCode: 'IP-9' });
  assert.deepEqual(duplicatePlan(await failure(planService.submit(record))), { id: 'p9', code: 'IP-9' });
});

test('field errors of the plan models reach the right field', async () => {
  answerWith(400, { code: 'validation_error', errors: { unit: ['required'], lsl: ['required'], usl: ['lsl_usl'], other: ['invalid'] } });
  const e = await failure(planService.addCharacteristic('v', {} as CharacteristicPayload, 'k'));
  assert.deepEqual(fieldErrors(e, ['unitId', 'lsl', 'usl']), {
    fields: [['unitId', 'required'], ['lsl', 'oneLimit'], ['usl', 'limitsOrder']],
    complete: false,
  });
});
