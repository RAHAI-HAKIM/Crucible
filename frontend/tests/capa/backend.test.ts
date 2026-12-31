import '../setup';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BACKEND_READY } from '@/lib/readiness';

/* Reads the sources, never runs or changes the backend: what the screens propose must not look finished. */

const BACKEND = '../backend/apps/';
const FEATURE = 'src/features/capa';
const read = (f: string) => readFileSync(f, 'utf8');

test('while the backend has no CAPA, both addresses show the later-release page', { skip: existsSync(`${BACKEND}capa`) && 'the CAPA app exists: compare the contract, then connect the routes' }, () => {
  assert.equal(BACKEND_READY.capa, false);
  assert.match(read('src/app/router.tsx'), /BACKEND_READY\.capa\s+\?/);
  assert.match(read('src/app/navigation.ts'), /to: '\/capa'[^}]*future: !BACKEND_READY\.capa/);
});

test('no CAPA permission is named in the frontend while the backend matrix has none', { skip: read(`${BACKEND}accounts/permissions.py`).includes('"capa.') && 'the backend names CAPA permissions: use them' }, () => {
  assert.doesNotMatch(read('src/lib/permissions/permissions.ts'), /capa\./);
});

test('the production feature holds no mock, no role check and no fixture; one file knows the paths', () => {
  const files = readdirSync(FEATURE, { recursive: true }).map((f) => String(f).replaceAll('\\', '/')).filter((f) => /\.tsx?$/.test(f));
  assert.ok(files.length > 15);
  for (const f of files) {
    const code = read(`${FEATURE}/${f}`);
    assert.doesNotMatch(code, /@\/mocks|IS_MOCK|tests\//, f);
    assert.doesNotMatch(code, /QUALITY_MANAGER|PRODUCTION_SUPERVISOR|ACTION_OWNER|\.role\b|roleCan/, f);
    if (f !== 'services/capaService.ts') assert.doesNotMatch(code, /apiClient/, f);
  }
  for (const f of ['types.ts', 'services/capaService.ts', 'services/capaErrors.ts']) assert.match(read(`${FEATURE}/${f}`), /PROPOSED/, f);
});

test('the NCR part of a CAPA is what the NCR API sends', { skip: !existsSync(`${BACKEND}ncr`) && 'this checkout has no NCR backend: merge main first' }, () => {
  const answer = read(`${BACKEND}ncr/presenters.py`);
  for (const name of ['reference', 'title', 'description', 'status', 'site_id', 'lot_code', 'defects', 'containment_actions', 'done_by', 'done_at'])
    assert.ok(answer.includes(`"${name}": `), name);
});
