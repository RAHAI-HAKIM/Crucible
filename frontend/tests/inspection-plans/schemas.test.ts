import '../setup';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  characteristicSchema, characteristicValues, planSchema, rulesSchema, rulesValues, toCharacteristicPayload, toRulesPayload,
  type CharacteristicForm, type RulesForm,
} from '@/features/inspection-plans/schemas/planSchemas';
import { attribute, options, variable, version } from './fixtures';

const problems = (r: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  Object.fromEntries((r.error?.issues ?? []).map((i) => [String(i.path[0]), i.message]));
const rules = (over: Partial<RulesForm>) => ({ ...rulesValues(undefined, options), ...over });
const check = (over: Partial<CharacteristicForm>, from = variable) => characteristicSchema.safeParse({ ...characteristicValues(from), ...over });

test('a new plan needs its site, product, stage, code and French name', () => {
  const r = planSchema.safeParse({ siteId: '', productId: '', stage: '', code: ' ', nameFr: '', nameAr: '', nameEn: '' });
  assert.deepEqual(problems(r), { siteId: 'required', productId: 'required', stage: 'required', code: 'required', nameFr: 'required' });
  assert.deepEqual(problems(planSchema.safeParse({ siteId: 's', productId: 'p', stage: 'FINAL', code: 'x'.repeat(41), nameFr: 'n', nameAr: '', nameEn: '' })), { code: 'tooLong' });
});

test('no sampling rule is chosen in advance', () => {
  assert.equal(rulesValues(undefined, options).samplingRule, '');
  assert.deepEqual(problems(rulesSchema.safeParse(rules({}))), { samplingRule: 'required' });
});

test('each sampling rule asks for its own values', () => {
  assert.deepEqual(problems(rulesSchema.safeParse(rules({ samplingRule: 'ISO_2859_1' }))), { inspectionLevel: 'required', aql: 'required' });
  assert.deepEqual(problems(rulesSchema.safeParse(rules({ samplingRule: 'FIXED' }))), { fixedSampleSize: 'required' });
  assert.deepEqual(problems(rulesSchema.safeParse(rules({ samplingRule: 'FIXED', fixedSampleSize: '5', fixedAcceptanceNumber: '5' }))), { fixedAcceptanceNumber: 'acceptance' });
  assert.ok(rulesSchema.safeParse(rules({ samplingRule: 'HUNDRED_PERCENT' })).success);
  assert.deepEqual(problems(rulesSchema.safeParse(rules({ samplingRule: 'HUNDRED_PERCENT', frequency: 'EVERY_N_HOURS' }))), { frequencyValue: 'required' });
});

test('values of a rule that is no longer chosen are not sent', () => {
  assert.deepEqual(toRulesPayload(rules({ samplingRule: 'FIXED', inspectionLevel: 'II', aql: '1.0', fixedSampleSize: '5', frequencyValue: '9' })), {
    samplingRule: 'FIXED', inspectionLevel: '', aql: null, fixedSampleSize: 5, fixedAcceptanceNumber: null, frequency: 'EVERY_LOT', frequencyValue: null,
  });
});

test('the saved AQL matches the choice of the server list', () => {
  assert.equal(rulesValues(version('DRAFT'), options).aql, '1.0');
});

test('a measured characteristic needs a unit and one limit, in the right order', () => {
  assert.deepEqual(problems(check({ unitId: '', lsl: '', usl: '' })), { unitId: 'required', lsl: 'oneLimit' });
  assert.deepEqual(problems(check({ lsl: '', usl: '' })), { lsl: 'oneLimit' });
  assert.deepEqual(problems(check({ lsl: '20,2', usl: '20.2' })), { usl: 'limitsOrder' });
  assert.deepEqual(problems(check({ lsl: '1.1234567' })), { lsl: 'number' });
  assert.deepEqual(problems(check({ decimals: '7' })), { decimals: 'decimals' });
  assert.ok(check({ lsl: '' }).success, 'one limit is enough');
});

test('decimals are sent as text, with a point', () => {
  const r = check({ lsl: '19,85' });
  assert.ok(r.success);
  assert.equal(toCharacteristicPayload(r.data, 'VARIABLE').lsl, '19.85');
});

test('changing the type clears the values of the old type', () => {
  const toAttribute = check({ kind: 'ATTRIBUTE', criterion: 'Conforme au modèle' });
  assert.ok(toAttribute.success);
  const sent = toCharacteristicPayload(toAttribute.data, 'VARIABLE');
  assert.deepEqual([sent.unitId, sent.lsl, sent.usl, sent.nominal, sent.criterion], [null, null, null, null, 'Conforme au modèle']);
  const toVariable = check({ kind: 'VARIABLE', unitId: 'unit-mm', usl: '3' }, attribute);
  assert.ok(toVariable.success);
  assert.equal(toCharacteristicPayload(toVariable.data, 'ATTRIBUTE').criterion, '');
});
