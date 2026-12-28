import '../setup';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { actionRights, canJudge, capaRights, isComparable } from '@/features/capa/rules';
import {
  actionSchema, actionValues, analysisValues, openSchema, problemSchema, toAnalysisPayload, toCreatePayload, toVerificationPayload, verificationSchema,
} from '@/features/capa/schemas/capaSchemas';
import type { ZodType } from 'zod';
import { action, capa, comparison, ncr, owner, verifiable } from './fixtures';

const codes = (schema: ZodType, value: unknown) => {
  const r = schema.safeParse(value);
  return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [i.path.join('.'), i.message]));
};

test('opening needs an NCR and a problem, and NCRs of one site', () => {
  assert.deepEqual(codes(openSchema, { ncrs: [], problem: '  ', memberIds: [] }), { ncrs: 'ncrRequired', problem: 'problemRequired' });
  const other = ncr({ ref: 'NCR-2026-0002', site: { id: 'site-2', name: 'Autre site' } });
  assert.deepEqual(codes(openSchema, { ncrs: [ncr(), other], problem: 'P', memberIds: [] }), { ncrs: 'sameSite' });
  const ok = openSchema.parse({ ncrs: [ncr(), ncr({ ref: 'NCR-2026-0003' })], problem: ' P ', memberIds: ['u1'] });
  assert.deepEqual(toCreatePayload(ok), { ncrRefs: ['NCR-2026-0001', 'NCR-2026-0003'], problem: 'P', memberIds: ['u1'] });
  assert.deepEqual(codes(problemSchema, { problem: '', memberIds: [] }), { problem: 'problemRequired' });
});

test('analysis: five rows are offered, not forced; order and optional 6M are kept', () => {
  assert.equal(analysisValues(undefined).whys.length, 5);
  assert.equal(analysisValues({ whys: ['1', '2', '3', '4', '5', '6'], causes: [], rootCause: '' }).whys.length, 6);
  const v = analysisValues(capa());
  assert.equal(v.causes.machine.on, true);
  assert.equal(v.causes.method.on, false);
  v.whys = [{ answer: ' a ' }, { answer: '' }, { answer: 'b' }];
  v.causes.method = { on: false, description: 'typed, then unticked' };
  assert.deepEqual(toAnalysisPayload(v), { whys: ['a', 'b'], causes: [{ category: 'machine', description: 'Butée usée' }], rootCause: 'Pas de contrôle de la butée' });
  assert.deepEqual(toAnalysisPayload(analysisValues(undefined)), { whys: [], causes: [], rootCause: '' });
});

test('an action needs a type, a text, an owner and a due date; no type is chosen in advance', () => {
  assert.equal(actionValues(undefined).type, '');
  assert.deepEqual(codes(actionSchema, actionValues(undefined)), { type: 'typeRequired', description: 'descriptionRequired', ownerId: 'ownerRequired', dueDate: 'dueRequired' });
  assert.deepEqual(codes(actionSchema, actionValues(action())), {});
});

test('a result must be chosen; "not effective" needs a comment', () => {
  assert.deepEqual(codes(verificationSchema, { result: '', comment: '' }), { result: 'choose' });
  assert.deepEqual(codes(verificationSchema, { result: 'notEffective', comment: ' ' }), { comment: 'commentRequired' });
  assert.deepEqual(codes(verificationSchema, { result: 'effective', comment: '' }), {});
  assert.deepEqual(toVerificationPayload({ result: 'notEffective', comment: 'x' }), { effective: false, comment: 'x' });
});

test('completing is for the owner only, and only with the server right', () => {
  assert.equal(actionRights(action(), owner.id, false).canComplete, true);
  assert.equal(actionRights(action(), 'someone-else', false).canComplete, false);
  assert.equal(actionRights(action(), undefined, false).canComplete, false);
  const refused = action({ allowedActions: { canEdit: false, canComplete: false, canAddEvidence: false } });
  assert.deepEqual(actionRights(refused, owner.id, false), { canEdit: false, canComplete: false, canAddEvidence: false });
  assert.equal(actionRights(action({ completedAt: '2026-12-05T08:00:00Z' }), owner.id, false).canComplete, false);
});

test('a closed CAPA gives no right, even if the answer still lists some', () => {
  const closed = capa({ closedAt: '2026-12-31T08:00:00Z' });
  assert.ok(Object.values(capaRights(closed)).every((x) => !x));
  assert.ok(Object.values(actionRights(action(), owner.id, true)).every((x) => !x));
});

test('no result can be recorded without a finished period and complete figures', () => {
  const ready = verifiable().verification;
  assert.equal(canJudge(ready, ['effective']), true);
  assert.equal(canJudge(ready, ['period', 'effective']), false);
  assert.equal(canJudge({ ...ready, startedAt: null }, []), false);
  assert.equal(canJudge({ ...ready, comparison: [] }, []), false);
  assert.equal(canJudge({ ...ready, comparison: [comparison(), comparison({ enoughData: false })] }, []), false);
  // the server says "enough", but a figure is missing: it is not read as zero
  assert.equal(isComparable(comparison({ after: { ...comparison().after!, defects: null } })), false);
  assert.equal(isComparable(comparison({ before: null })), false);
  assert.equal(isComparable(comparison({ after: { ...comparison().after!, defects: 0, rate: 0 } })), true);
});
