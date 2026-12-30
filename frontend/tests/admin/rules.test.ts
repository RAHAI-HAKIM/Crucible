import { answerWith } from '../setup';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fieldsOf, RESOURCE_NAMES } from '@/features/admin/resources';
import { errorCode, initialValues, makeMasterSchema, toPayload } from '@/features/admin/schemas/masterDataSchema';
import { masterDataService } from '@/features/admin/services/masterDataService';
import type { MasterRecord } from '@/features/admin/types';
import { en } from '@/i18n/locales/en';

/* Form rules and what the service sends. The real API was checked separately, in a browser. */
const record: MasterRecord = { id: 'r1', version: 4, code: 'P1', nameFr: 'Un', nameAr: '', nameEn: '', active: true, familyId: 'f1' };

test('a new record sends its code and parent; an edit sends only what can change', () => {
  const values = initialValues('products', fieldsOf('products'), record);
  assert.equal(values.family, 'f1');
  assert.deepEqual(toPayload('products', values), { code: 'P1', nameFr: 'Un', nameAr: '', nameEn: '', familyId: 'f1' });
  assert.deepEqual(toPayload('products', { ...values, family: '' }, record), { nameFr: 'Un', nameAr: '', nameEn: '', familyId: null });
  const station = { ...record, familyId: undefined, lineId: 'l1' };
  const v = initialValues('stations', fieldsOf('stations'), station);
  assert.equal(toPayload('stations', v).lineId, 'l1');
  assert.deepEqual(Object.keys(toPayload('stations', v, station)).sort(), ['nameAr', 'nameEn', 'nameFr']);
});

test('each required field, a shift of no length, and the server codes have a message', () => {
  const r = makeMasterSchema(fieldsOf('shifts')).safeParse({ site: '', code: ' ', nameFr: 'N', nameAr: '', nameEn: '', startsAt: '08:00', endsAt: '08:00' });
  assert.deepEqual(r.error?.issues.map((i) => [i.path[0], i.message]).sort(), [['code', 'required'], ['endsAt', 'sameTime'], ['site', 'required']]);
  assert.deepEqual(['unique', 'inactive', 'does_not_exist', 'blank'].map(errorCode), ['duplicate', 'inactive', 'invalid', 'required']);
});

test('units, defect codes and part zones: their own fields, as the API takes them', () => {
  const base = { code: 'X', nameFr: 'N', nameAr: '', nameEn: '' };
  assert.deepEqual(toPayload('units', { ...base, symbol: 'mm' }), { ...base, symbol: 'mm' });
  assert.deepEqual(toPayload('defect-codes', { ...base, category: 'c1', defaultSeverity: 'MAJOR' }), { ...base, categoryId: 'c1', defaultSeverity: 'MAJOR' });
  assert.deepEqual(toPayload('part-zones', { ...base, productFamily: '', position: '12' }), { ...base, productFamilyId: null, position: 12 });
  // both references of a defect code can change later
  assert.equal(toPayload('defect-codes', { ...base, category: 'c2', defaultSeverity: 'MINOR' }, record).categoryId, 'c2');
  assert.equal(initialValues('part-zones', fieldsOf('part-zones')).position, '0');
  assert.equal(initialValues('part-zones', fieldsOf('part-zones'), { ...record, position: 7 }).position, '7');
  const zone = makeMasterSchema(fieldsOf('part-zones'));
  const messages = (position: string) => zone.safeParse({ ...base, productFamily: '', position }).error?.issues.map((i) => i.message);
  assert.deepEqual([messages('999'), messages('1000'), messages('-1'), messages('1.5'), messages('')], [undefined, ['range'], ['range'], ['range'], ['required']]);
  assert.deepEqual(makeMasterSchema(fieldsOf('defect-codes')).safeParse({ ...base, category: '', defaultSeverity: '' }).error?.issues.map((i) => i.path[0]).sort(), ['category', 'defaultSeverity']);
});

test('changes carry the version, "all" is sent as a value, and nothing is deleted', async () => {
  const sent = answerWith(200, { count: 0, page: 1, pageSize: 10, results: [] });
  await masterDataService.list('lines', { active: 'all', q: '', page: 1 });
  await masterDataService.update('lines', 'r1', { nameFr: 'N' }, 4);
  await masterDataService.setActive('lines', record, false);
  assert.match(sent[0]!.url, /active=all/);
  for (const r of sent.slice(1)) assert.equal((r.body as { expectedVersion: number }).expectedVersion, 4);
  assert.deepEqual(sent.map((r) => r.method), ['GET', 'PATCH', 'POST']);
});

const CSV = '../backend/apps/masterdata/csv_import.py';
test('the lists, columns and row codes are those of the backend', { skip: !existsSync(CSV) && 'this checkout has no F2 API: merge feat/S1-DO-masterdata-api first' }, () => {
  const source = readFileSync(CSV, 'utf8');
  const page = readFileSync('src/features/admin/pages/CsvImportPage.tsx', 'utf8');
  for (const [, columns] of source.matchAll(/(?:required|optional)=\(([^)]*)\)/g))
    for (const [, name] of columns!.matchAll(/"(\w+)"/g)) assert.ok(page.includes(`'${name}'`), name);
  const known = Object.keys(en.admin.import.codes);
  for (const [, code] of source.matchAll(/r?\.?problem\([^,]+, "(\w+)"/g)) assert.ok(known.includes(code!), code);
  const resources = readFileSync('../backend/apps/masterdata/resources.py', 'utf8');
  const served = [...resources.matchAll(/Resource\("([\w-]+)"/g)].map((m) => m[1]!);
  assert.deepEqual([...RESOURCE_NAMES].sort(), served.sort(), 'every list of the API has a screen');
});
