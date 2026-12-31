import '../setup';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BACKEND_READY } from '@/lib/readiness';

/* Reads the sources, never runs or changes the backend: what the screen proposes must not look finished. */

const BACKEND = '../backend/apps/';
const FEATURE = 'src/features/backup';
const read = (f: string) => readFileSync(f, 'utf8');
const sources = (dir: string, ext: RegExp) => readdirSync(dir, { recursive: true }).map((f) => String(f).replaceAll('\\', '/')).filter((f) => ext.test(f));

const built = sources(BACKEND, /\.py$/).some((f) => /class BackupRun\b/.test(read(BACKEND + f))) || existsSync('../infra/backup');
test('while the backend has no backup, the address shows the later-release page', { skip: built && 'backup work exists: compare the contract, then connect the route' }, () => {
  assert.equal(BACKEND_READY.backup, false);
  assert.match(read('src/app/router.tsx'), /BACKEND_READY\.backup \? el\(<BackupSettingsPage \/>\) : <FutureFeature/);
  assert.match(read('src/app/navigation.ts'), /BACKEND_READY\.backup \? \[\{ to: '\/admin\/backup'/);
});

test('no backup permission is named in the frontend while the backend matrix has none', { skip: /"(backup|settings)\./.test(read(`${BACKEND}accounts/permissions.py`)) && 'the backend names backup permissions: use them' }, () => {
  assert.doesNotMatch(read('src/lib/permissions/permissions.ts'), /backup\./);
});

test('the production feature holds no mock, no role check, no default period and no direct access; one file knows the paths', () => {
  const files = sources(FEATURE, /\.tsx?$/);
  assert.ok(files.length > 14);
  for (const f of files) {
    const code = read(`${FEATURE}/${f}`);
    assert.doesNotMatch(code, /@\/mocks|IS_MOCK|tests\//, f);
    assert.doesNotMatch(code, /ADMINISTRATOR|QUALITY_MANAGER|users\.manage|\.role\b|roleCan/, f);
    assert.doesNotMatch(code, /localStorage|indexedDB|\bfetch\(/, f);
    if (f !== 'services/backupService.ts') assert.doesNotMatch(code, /apiClient/, f);
  }
  for (const f of ['types.ts', 'services/backupService.ts', 'services/backupErrors.ts']) assert.match(read(`${FEATURE}/${f}`), /PROPOSED/, f);
});
