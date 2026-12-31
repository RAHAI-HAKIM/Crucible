import '../setup';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToString } from 'react-dom/server';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { ToastProvider } from '@/design-system';
import { AuthProvider } from '@/features/auth';
import { authKeys } from '@/features/auth/services/authService';
import { ReportsPage } from '@/features/reports';
import { LotReportButton } from '@/features/reports/components/LotReport';
import { ReportError } from '@/features/reports/components/ReportError';
import { lotReportSchema, MAX_PERIOD_DAYS, periodSchema, presetPeriod } from '@/features/reports/schemas/reportSchemas';
import { reportService } from '@/features/reports/services/reportService';
import { I18nProvider, type Locale } from '@/i18n';
import { ApiError, isApiError, kindFromStatus } from '@/lib/api/errors';
import { user } from '../ncr/fixtures';

/* F11 with test data and a replaced `fetch`. The files themselves were checked on the real server, in a browser. */
const BACKEND = '../backend/apps/reports/';
const noApi = !existsSync(`${BACKEND}views.py`) && 'this checkout has no report API (branch feat/S1-F11-reports-export)';

function show(page: React.ReactElement, rights: string[], locale: Locale = 'fr') {
  localStorage.setItem('crucible.locale', JSON.stringify(locale));
  const qc = new QueryClient();
  qc.setQueryData(authKeys.me, user(rights));
  const router = createMemoryRouter([{ path: '*', element: page }]);
  const html = renderToString(
    <QueryClientProvider client={qc}><I18nProvider><ToastProvider closeLabel="x"><AuthProvider><RouterProvider router={router} /></AuthProvider></ToastProvider></I18nProvider></QueryClientProvider>,
  );
  qc.clear();
  return html;
}

const form = { format: 'xlsx', language: 'fr' } as const;
const issue = (from: string, to: string) => periodSchema.safeParse({ ...form, from, to }).error?.issues[0]?.message;

test('a period needs two dates in order and at most 366 days between them', () => {
  assert.equal(issue('2026-01-01', '2026-01-01'), undefined);
  assert.equal(issue('2026-01-01', '2027-01-02'), undefined);
  assert.equal(issue('2026-01-01', '2027-01-03'), 'tooLong');
  assert.equal(issue('2026-02-01', '2026-01-31'), 'order');
  assert.equal(issue('', '2026-01-31'), 'required');
});

test('the shortcuts give whole calendar periods, over the end of a year too', () => {
  const day = new Date(2027, 0, 5);
  assert.deepEqual(presetPeriod('month', day), { from: '2027-01-01', to: '2027-01-05' });
  assert.deepEqual(presetPeriod('lastMonth', day), { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(presetPeriod('year', new Date(2028, 11, 31)), { from: '2028-01-01', to: '2028-12-31' });
  assert.equal(periodSchema.safeParse({ ...form, ...presetPeriod('year', new Date(2028, 11, 31)) }).success, true);
});

test('a lot code is required and sent in capitals', () => {
  assert.equal(lotReportSchema.safeParse({ lot: '  ', language: 'ar' }).success, false);
  assert.equal(lotReportSchema.parse({ lot: ' lot-1 ', language: 'ar' }).lot, 'LOT-1');
});

test('the requests, and the name of the file', async () => {
  const sent: { url: string; accept: string | undefined }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url, accept: (init.headers as Record<string, string>).Accept });
    return new Response('x', { status: 200, headers: { 'Content-Disposition': 'attachment; filename="r.xlsx"' } });
  }) as typeof fetch;
  const file = await reportService.period({ ...form, from: '2026-01-01', to: '2026-01-31', language: 'ar' });
  assert.equal(file.filename, 'r.xlsx');
  assert.equal(file.content.size, 1);
  await reportService.lotInspection('LOT/1', 'fr');
  assert.deepEqual(sent.map((s) => s.url), ['/api/v1/reports/period/export?from=2026-01-01&to=2026-01-31&file_format=xlsx&lang=ar', '/api/v1/reports/lots/LOT%2F1/inspection.pdf?lang=fr']);
  // DRF answers 406 to an exact file type
  assert.equal(sent[0]?.accept, '*/*');
});

test('a refusal is an error, never a file', async () => {
  globalThis.fetch = (async () => new Response(JSON.stringify({ code: 'not_found' }), { status: 404 })) as typeof fetch;
  await assert.rejects(reportService.lotInspection('LOT-1', 'fr'), (e) => isApiError(e) && e.kind === 'not_found');
  globalThis.fetch = (async () => { throw new TypeError('down'); }) as typeof fetch;
  await assert.rejects(reportService.lotInspection('LOT-1', 'fr'), (e) => isApiError(e) && e.kind === 'network');
});

test('each failure says what happened, in the three languages', () => {
  const text = (status: number, l: Locale = 'fr') => show(<ReportError error={new ApiError({ kind: kindFromStatus(status), status })} missing="reports.missing.period" />, [], l);
  assert.match(text(404), /Ce serveur ne produit pas encore ce rapport/);
  assert.match(text(400), /Vérifiez les dates/);
  assert.match(text(500), /n’a pas été généré/);
  assert.match(text(404, 'ar'), /لا يُنشئ هذا الخادم/);
  assert.match(text(404, 'en'), /does not produce this report yet/);
});

test('the page offers the two reports, the defect list, and names what is missing', () => {
  const html = show(<ReportsPage />, ['defect.export']);
  assert.equal([...html.matchAll(/type="date"/g)].length, 2);
  for (const x of ['Rapport de période', 'Rapport de contrôle du lot', 'Liste des défauts', 'Rapport 8D']) assert.ok(html.includes(x), x);
});

test('the lot report button needs the right to export and a signed inspection', () => {
  const button = (rights: string[], signed: boolean) => show(<LotReportButton lot="LOT-1" signed={signed} />, rights);
  assert.doesNotMatch(button(['lot.view'], true), /<button/);
  assert.match(button(['defect.export'], false), /disabled=""[^>]*title="Aucun contrôle signé|title="Aucun contrôle signé[^>]*disabled=""/);
  assert.doesNotMatch(button(['defect.export'], true), /disabled/);
});

test('addresses, parameters, limit and right are those of the backend', { skip: noApi }, () => {
  const read = (f: string) => readFileSync(BACKEND + f, 'utf8');
  assert.match(read('urls.py'), /"reports\/period\/export"/);
  assert.match(read('urls.py'), /"reports\/lots\/<str:code>\/inspection\.pdf"/);
  for (const p of ['"from"', '"to"', '"file_format"', '"lang"', '{"csv", "xlsx"}']) assert.ok((read('views.py') + read('exports.py')).includes(p), p);
  assert.ok(read('exports.py').includes(`(end - start).days > ${MAX_PERIOD_DAYS}`));
  assert.equal([...read('views.py').matchAll(/HasAction\("defect\.export"\)/g)].length, 2);
});
