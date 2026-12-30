import { answerWith } from '../setup';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { containmentSchema, dispositionSchema, openNcrSchema, toOpenPayload } from '@/features/ncr/schemas/ncrSchemas';
import { fieldErrors, refusal } from '@/features/ncr/services/ncrErrors';
import { ncrService } from '@/features/ncr/services/ncrService';
import { ApiError } from '@/lib/api';
import { ncr } from './fixtures';

/* Form checks and what the service sends. The answers are written here: the real backend was checked separately, in a browser. */

const form = { lotCode: ' LOT-T-1 ', defectRefs: [], title: 'T', description: 'D', affectedQuantity: '12' };
const codes = (v: object) => {
  const r = openNcrSchema.safeParse({ ...form, ...v });
  return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [i.path[0], i.message]));
};

test('opening: every field but the defects is needed, and the quantity is a whole number above zero', () => {
  const empty = openNcrSchema.safeParse({ lotCode: ' ', defectRefs: [], title: '', description: ' ', affectedQuantity: '' });
  for (const f of ['lotCode', 'title', 'description', 'affectedQuantity']) assert.equal(empty.error?.issues.find((i) => i.path[0] === f)?.message, 'required', f);
  assert.equal(codes({ affectedQuantity: '2.5' }).affectedQuantity, 'integer');
  assert.equal(codes({ affectedQuantity: '-1' }).affectedQuantity, 'integer');
  assert.equal(codes({ affectedQuantity: '0' }).affectedQuantity, 'positive');
  assert.equal(codes({ title: 'x'.repeat(201) }).title, 'tooLong');
  assert.deepEqual(toOpenPayload(openNcrSchema.parse(form)), { lotCode: 'LOT-T-1', defectRefs: [], title: 'T', description: 'D', affectedQuantity: 12 });
});

test('a disposition needs a choice and a justification; a containment needs a text', () => {
  assert.ok(!dispositionSchema.safeParse({ justification: 'J' }).success);
  assert.ok(!dispositionSchema.safeParse({ disposition: 'SCRAP', justification: '  ' }).success);
  assert.ok(dispositionSchema.safeParse({ disposition: 'SCRAP', justification: 'J' }).success);
  assert.ok(!containmentSchema.safeParse({ description: ' ' }).success);
});

test('opening carries the idempotency key; each later step carries the version that was read', async () => {
  const sent = answerWith(200, {});
  await ncrService.open(toOpenPayload(openNcrSchema.parse(form)), 'key-1');
  await ncrService.contain(ncr(), 'Tri');
  await ncrService.decide(ncr(), { disposition: 'REWORK', justification: 'J' });
  await ncrService.close(ncr());
  assert.equal(sent[0]!.headers['Idempotency-Key'], 'key-1');
  assert.deepEqual(sent.slice(1).map((r) => [r.url.split('/').pop(), (r.body as { expectedVersion: number }).expectedVersion]), [['containment', 3], ['disposition', 3], ['close', 3]]);
  for (const r of sent.slice(1)) assert.match(r.headers['If-Match'] ?? '', /3/);
});

test('unused filters are not sent; the NCRs of a lot use its exact code', async () => {
  const sent = answerWith(200, {});
  await ncrService.list({ q: ' ', status: 'all', disposition: 'all', page: 1 });
  await ncrService.ofLot('LOT-T-1');
  assert.doesNotMatch(sent[0]!.url, /q=|status=|disposition=/);
  assert.match(sent[1]!.url, /lotCode=LOT-T-1/);
});

const error = (kind: ApiError['kind'], status: number, code?: string, errors?: Record<string, string[]>) => new ApiError({ kind, status, code, fieldErrors: errors });
test('refusals are told apart, and none reads as a success', () => {
  assert.equal(refusal(error('conflict', 409, 'version_conflict')), 'changed');
  assert.equal(refusal(error('conflict', 409, 'invalid_ncr_transition')), 'movedOn');
  assert.equal(refusal(error('conflict', 409, 'idempotency_mismatch')), 'sentBefore');
  assert.equal(refusal(error('forbidden', 403)), 'denied');
  assert.equal(refusal(error('not_found', 404)), 'gone');
  assert.equal(refusal(error('server', 500)), 'saveFailed');
  assert.equal(refusal(new Error('x')), 'saveFailed');
});

test('field errors go to their field; an unknown field asks for a general message', () => {
  const names = ['lotCode', 'affectedQuantity'] as const;
  assert.deepEqual(fieldErrors(error('validation', 400, 'validation_error', { lotCode: ['not_found'], affectedQuantity: ['positive'] }), names), { fields: [['lotCode', 'lotNotFound'], ['affectedQuantity', 'positive']], complete: true });
  assert.equal(fieldErrors(error('validation', 400, 'validation_error', { other: ['x'] }), names).complete, false);
  assert.equal(fieldErrors(error('server', 500), names).complete, false);
});
