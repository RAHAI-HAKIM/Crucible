import '../setup';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BACKEND_READY } from '@/lib/readiness';
import { CHARACTERISTIC_KINDS, FREQUENCIES, PLAN_STATUSES, SAMPLING_RULES, STAGES } from '@/features/inspection-plans/types';

/* Reads the backend source, never runs or changes it: the screens must offer exactly what the models accept. */

const BACKEND = '../backend/apps/';
const FEATURE = 'src/features/inspection-plans';
const models = readFileSync(`${BACKEND}plans/models.py`, 'utf8');
const choices = (name: string) => {
  const body = new RegExp(`class ${name}\\(models\\.TextChoices\\):\\n((?: {4}.*\\n)+)`).exec(models)?.[1] ?? '';
  return [...body.matchAll(/^ {4}\w+ = "([^"]+)"/gm)].map((m) => m[1]);
};

test('statuses, rules, frequencies, stages and types are those of the backend', () => {
  assert.deepEqual([...PLAN_STATUSES], choices('VersionStatus'));
  assert.deepEqual([...SAMPLING_RULES], choices('SamplingRule'));
  assert.deepEqual([...FREQUENCIES], choices('Frequency'));
  assert.deepEqual([...STAGES], choices('Stage'));
  assert.deepEqual([...CHARACTERISTIC_KINDS], choices('CharacteristicKind'));
});

test('the rights the screens read exist in the backend matrix', () => {
  const matrix = readFileSync(`${BACKEND}accounts/permissions.py`, 'utf8');
  for (const action of ['plan.edit', 'plan.approve']) assert.ok(matrix.includes(`"${action}": frozenset(`), action);
});

test('the production feature holds no mock and no copy of the AQL list', () => {
  const files = readdirSync(FEATURE, { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f));
  assert.ok(files.length > 10);
  for (const f of files) {
    const code = readFileSync(`${FEATURE}/${f}`, 'utf8');
    assert.doesNotMatch(code, /@\/mocks|IS_MOCK|tests\//, f);
    assert.doesNotMatch(code, /['"]0\.065['"]/, f);
  }
});

test('while the backend has no plan endpoint, the address shows the later-release page', { skip: existsSync(`${BACKEND}plans/urls.py`) && 'the plan API exists: connect the routes' }, () => {
  assert.equal(BACKEND_READY.plans, false);
  assert.match(readFileSync('src/app/router.tsx', 'utf8'), /BACKEND_READY\.plans\s+\?/);
});
