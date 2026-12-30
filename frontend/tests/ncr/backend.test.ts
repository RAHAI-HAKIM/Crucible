import '../setup';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DISPOSITIONS, NCR_STATUSES } from '@/features/ncr/types';

/* Compares the sources; it never runs the backend. Skipped on a checkout without the NCR app (merged in main with PR 13). */
const BACKEND = '../backend/apps/';
const read = (f: string) => readFileSync(f, 'utf8');
const skip = !existsSync(`${BACKEND}ncr`) && 'this checkout has no NCR backend: merge main first';

test('statuses, dispositions and refusal codes are those of the backend', { skip }, () => {
  const source = readdirSync(`${BACKEND}ncr`).filter((f) => f.endsWith('.py')).map((f) => read(`${BACKEND}ncr/${f}`)).join('\n');
  for (const v of [...NCR_STATUSES, ...DISPOSITIONS, 'invalid_ncr_transition']) assert.ok(source.includes(`"${v}"`), v);
});

test('each NCR right of the fallback table has the roles of the backend', { skip }, () => {
  const ROLE: Record<string, string> = { QM: 'QUALITY_MANAGER', IN: 'QUALITY_INSPECTOR', SU: 'PRODUCTION_SUPERVISOR', AU: 'AUDITOR', A: 'ADMINISTRATOR' };
  const backend = read(`${BACKEND}accounts/permissions.py`);
  const table = read('src/lib/permissions/permissions.ts');
  for (const name of ['ncr.view', 'ncr.open', 'ncr.contain', 'ncr.disposition', 'masterdata.manage']) {
    const theirs = new RegExp(`"${name}": frozenset\\(\\{([^}]*)\\}`).exec(backend)![1]!.split(',').map((r) => ROLE[r.trim()]).sort();
    const ours = new RegExp(`'${name}': \\[([^\\]]*)\\]`).exec(table)![1]!.split(',').map((r) => r.trim().replaceAll("'", '')).sort();
    assert.deepEqual(ours, theirs, name);
  }
});

test('one file knows the paths, and no screen checks a role', () => {
  const files = readdirSync('src/features/ncr', { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f));
  for (const f of files) {
    const code = read(`src/features/ncr/${f}`);
    assert.doesNotMatch(code, /@\/mocks|QUALITY_MANAGER|\.role\b|roleCan/, f);
    if (!f.endsWith('ncrService.ts')) assert.doesNotMatch(code, /apiClient/, f);
  }
});
