import '../setup';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { durationSeconds, endMissing, retentionLimits, safeCode, safeLabel, shownHealth, shownRestore, shownStatus, shownTest } from '@/features/backup/rules';
import { retentionSchema, scheduleSchema } from '@/features/backup/schemas/backupSchemas';
import { restoreRun, run, settings } from './fixtures';

test('the state is good only when the server says so and gives a finished backup', () => {
  assert.equal(shownHealth(settings(), false), 'ok');
  assert.equal(shownHealth(settings({ lastCompleted: null }), false), 'unknown');
  assert.equal(shownHealth(settings({ lastCompleted: run({ finishedAt: null }) }), false), 'unknown');
  assert.equal(shownHealth(settings({ health: 'SOMETHING_NEW' }), false), 'unknown');
  assert.equal(shownHealth(settings({ health: 'failed' }), false), 'failed');
  for (const health of ['ok', 'late', 'failed']) assert.equal(shownHealth(settings({ health }), true), 'unknown');
});

test('completed needs a recorded end; an unknown code is never a success', () => {
  assert.equal(shownStatus(run()), 'completed');
  assert.equal(shownStatus(run({ finishedAt: null })), 'unknown');
  assert.equal(shownStatus(run({ status: 'successful' })), 'unknown');
  assert.equal(endMissing(run({ status: 'failed', finishedAt: null })), true);
  assert.equal(endMissing(run({ status: 'running', finishedAt: null })), false);
});

test('a backup record is never a restore test', () => {
  assert.equal(shownTest(null), 'never');
  assert.equal(shownTest(undefined), 'unknown');
  assert.equal(shownTest({ status: 'passed', at: null }), 'unknown');
  assert.equal(shownTest({ status: 'verified', at: '2026-12-01T00:00:00Z' }), 'unknown');
  assert.equal(shownTest({ status: 'passed', at: '2026-12-01T00:00:00Z' }), 'passed');
});

test('a restore is completed only with a recorded end and a fresh answer', () => {
  assert.equal(shownRestore(restoreRun(), false), 'running');
  assert.equal(shownRestore(restoreRun({ status: 'completed' }), false), 'unknown');
  const done = restoreRun({ status: 'completed', finishedAt: '2026-12-28T11:00:00Z' });
  assert.equal(shownRestore(done, false), 'completed');
  assert.equal(shownRestore(done, true), 'unknown');
  assert.equal(shownRestore(restoreRun({ status: 'accepted' }), false), 'unknown');
});

test('duration: only from a usable start and end', () => {
  assert.equal(durationSeconds(run()), 750);
  assert.equal(durationSeconds(run({ finishedAt: null })), null);
  assert.equal(durationSeconds(run({ finishedAt: '2026-12-26T00:00:00Z' })), null);
});

test('a text that may hold a secret is not shown; ordinary names and long paths are', () => {
  for (const bad of ['s3://user:pass@host/bucket', 'sftp://user@host/dir', 'https://host/b?X-Signature=abc', 'https://host/b?sv=1&sig=abc', 'host=db password=abc', 'AccountKey=abc', 'token: abc'])
    assert.equal(safeLabel(bad), null, bad);
  for (const good of ['Stockage externe', '/srv/backup/site-1/2026/12/27', 'NAS (salle 2)', '\\\\nas\\crucible']) assert.equal(safeLabel(good), good);
  assert.equal(safeCode('storage_full'), 'storage_full');
  assert.equal(safeCode('pg_dump: connection to server at "db" failed'), null);
});

test('start time: a real time of day', () => {
  const ok = (startTime: string) => scheduleSchema.safeParse({ enabled: true, startTime }).success;
  assert.ok(ok('02:00') && ok('23:59'));
  for (const bad of ['', '24:00', '2:00', '12:60', '02:00:00']) assert.ok(!ok(bad), bad);
});

test('retention: a whole number inside the limits of the server; no limits, no change', () => {
  const error = (years: string) => retentionSchema(2, 12).safeParse({ years }).error?.issues.map((i) => i.message);
  assert.equal(error('2'), undefined);
  assert.equal(error(' 12 '), undefined);
  for (const v of ['', '-3', '2.5', 'abc', '1e3']) assert.deepEqual(error(v), ['whole'], v);
  for (const v of ['1', '13']) assert.deepEqual(error(v), ['range'], v);
  assert.deepEqual(retentionLimits({ minYears: 2, maxYears: 12 }), { min: 2, max: 12 });
  assert.equal(retentionLimits({ minYears: null, maxYears: 12 }), null);
  assert.equal(retentionLimits({ minYears: 5, maxYears: 2 }), null);
});
