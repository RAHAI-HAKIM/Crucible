import { answerWith } from '../setup';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isApiMissing, isVersionConflict, refusedFields, restoreOutcome } from '@/features/backup/services/backupErrors';
import { backupService } from '@/features/backup/services/backupService';
import { ApiError } from '@/lib/api';

/* What the proposed service sends. The answers are written here: this proves nothing about a real backup or restore. */

test('settings carry the version that was read, and only the edited values', async () => {
  const sent = answerWith(200, {});
  await backupService.saveSchedule({ version: 5 }, { enabled: true, startTime: '03:30' });
  await backupService.saveRetention({ version: 3 }, { years: 6 });
  assert.deepEqual(sent.map((r) => r.body), [{ enabled: true, startTime: '03:30', expectedVersion: 5 }, { years: 6, expectedVersion: 3 }]);
  assert.match(sent[0]!.headers['If-Match'] ?? '', /5/);
  assert.match(sent[1]!.headers['If-Match'] ?? '', /3/);
  assert.ok(sent.every((r) => r.method === 'PATCH'));
});

test('a restore sends the typed reference and an idempotency key', async () => {
  const sent = answerWith(202, {});
  await backupService.restore('BKP-TEST-1', 'BKP-TEST-1', 'key-1');
  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.method, 'POST');
  assert.deepEqual(sent[0]!.body, { backupRef: 'BKP-TEST-1', confirmation: 'BKP-TEST-1' });
  assert.equal(sent[0]!.headers['Idempotency-Key'], 'key-1');
});

test('history: "all" is not sent as a status', async () => {
  const sent = answerWith(200, {});
  await backupService.runs('all', 1);
  await backupService.runs('failed', 2);
  assert.doesNotMatch(sent[0]!.url, /status=/);
  assert.match(sent[1]!.url, /status=failed/);
  assert.match(sent[1]!.url, /page=2/);
});

const refusal = (status: number, body: unknown = {}) => {
  answerWith(status, body);
  return backupService.restore('x', 'x', 'k').then(() => assert.fail('no error'), (e: unknown) => e);
};

test('only a clear refusal proves that a restore did not start', async () => {
  for (const status of [400, 403, 404, 409, 422]) assert.equal(restoreOutcome(await refusal(status)), 'refused', String(status));
  for (const status of [500, 502, 504]) assert.equal(restoreOutcome(await refusal(status)), 'unknown', String(status));
  assert.equal(restoreOutcome(new ApiError({ kind: 'network', status: 0 })), 'unknown');
  assert.equal(restoreOutcome(new ApiError({ kind: 'network', status: 0, message: 'offline' })), 'notSent');
  assert.equal(restoreOutcome(new Error('unexpected')), 'unknown');
});

test('missing API, version conflict and refused fields are recognised', async () => {
  assert.ok(isApiMissing(await refusal(404)));
  assert.ok(!isApiMissing(await refusal(500)));
  assert.ok(isVersionConflict(new ApiError({ kind: 'conflict', status: 409, code: 'version_conflict' })));
  const e = (fieldErrors: Record<string, string[]>) => new ApiError({ kind: 'validation', status: 400, fieldErrors });
  assert.deepEqual(refusedFields(e({ years: ['max_value'] }), ['years']), { fields: ['years'], complete: true });
  assert.deepEqual(refusedFields(e({ years: ['x'], other: ['y'] }), ['years']), { fields: ['years'], complete: false });
  assert.deepEqual(refusedFields(e({}), ['years']), { fields: [], complete: false });
});
