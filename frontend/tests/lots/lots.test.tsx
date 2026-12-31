import { answerWith } from '../setup';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { ToastProvider } from '@/design-system';
import { AuthProvider } from '@/features/auth';
import { authKeys } from '@/features/auth/services/authService';
import type { LotOption } from '@/features/inspections/types';
import { LotLookupPage } from '@/features/lots';
import { LotSearchResults } from '@/features/lots/pages/LotLookupPage';
import { lotKeys, lotService, type LotSearchRow } from '@/features/lots/services/lotService';
import { I18nProvider, type Locale } from '@/i18n';
import { BACKEND_READY } from '@/lib/readiness';
import type { Paginated } from '@/types/api';
import { user } from '../ncr/fixtures';

/* F12 lookup with test data. The real API was checked separately, in a browser. */
const lot: LotOption = { code: 'LOT-T-1', workOrder: 'WO-T-1', quantity: 40, producedAt: '2026-12-01T08:00:00Z', status: 'HELD' };
const show = (url: string, rows?: LotOption[], locale: Locale = 'fr') => render(url, <LotLookupPage />, (qc) => rows && qc.setQueryData(lotKeys.ofWorkOrder('WO-T-1'), rows), locale);
function render(url: string, page: ReactElement, fill: (qc: QueryClient) => void, locale: Locale = 'fr') {
  localStorage.setItem('crucible.locale', JSON.stringify(locale));
  const qc = new QueryClient();
  qc.setQueryData(authKeys.me, user(['lot.view']));
  qc.setQueryData(lotKeys.held, []);
  fill(qc);
  const router = createMemoryRouter([{ path: '*', element: page }], { initialEntries: [url] });
  const html = renderToString(
    <QueryClientProvider client={qc}><I18nProvider><ToastProvider closeLabel="x"><AuthProvider><RouterProvider router={router} /></AuthProvider></ToastProvider></I18nProvider></QueryClientProvider>,
  );
  qc.clear();
  return html;
}

test('the lots of a work order link to their page, with their status', () => {
  const html = show('/lots?workOrder=WO-T-1', [lot]);
  assert.match(html, /href="\/lots\/LOT-T-1"/);
  assert.match(html, /value="WO-T-1"/);
  assert.doesNotMatch(show('/lots'), /LOT-T-1/);
});

test('an unknown work order says so', () => {
  assert.match(show('/lots?workOrder=WO-T-1', []), /Aucun lot ne correspond/);
  assert.match(show('/lots?workOrder=WO-T-1', [], 'ar'), /لا توجد دفعة مطابقة/);
});

test('the two searches without an API are named, cannot be chosen, and their address asks nothing', () => {
  assert.equal(BACKEND_READY.lotSearch, false);
  const options = (html: string, off: boolean) => [...html.matchAll(/<option value="(\w+)"([^>]*)>/g)].filter((m) => /disabled/.test(m[2] ?? '') === off).map((m) => m[1]);
  assert.deepEqual(options(show('/lots'), false), ['lot', 'workOrder']);
  assert.deepEqual(options(show('/lots'), true), ['serial', 'supplierLot']);
  assert.doesNotMatch(show('/lots?serial=SN-1'), /value="SN-1"/);
});

test('FIXTURE: the prepared search lists the lots of a serial number, with their pages', async () => {
  const row: LotSearchRow = { code: 'LOT-T-2', product: { code: 'P', name: 'Pièce' }, workOrder: null, supplierLot: 'SL-9', quantity: 12, producedAt: null, status: 'ACCEPTED' };
  const draw = (page: Paginated<LotSearchRow>) => render('/x', <LotSearchResults by="supplierLot" value="SL-9" />, (qc) => qc.setQueryData(lotKeys.search('supplierLot', 'SL-9', 1), page));
  const html = draw({ count: 30, page: 1, pageSize: 25, results: [row] });
  assert.match(html, /href="\/lots\/LOT-T-2"/);
  assert.match(html, /class="pager"/);
  assert.match(draw({ count: 0, page: 1, pageSize: 25, results: [] }), /Aucun lot ne correspond/);
  const sent = answerWith(200, {});
  await lotService.search('serial', 'SN 1', 2);
  assert.equal(sent[0]?.url, '/api/v1/lots/search?by=serial&q=SN+1&page=2');
});

test('a code typed in small letters is tried again in capitals, once', async () => {
  const sent = answerWith(200, []);
  await lotService.ofWorkOrder('wo-t-1');
  await lotService.ofWorkOrder('WO-T-1');
  assert.deepEqual(sent.map((r) => new URL(r.url, 'http://x').searchParams.get('workOrder')), ['wo-t-1', 'WO-T-1', 'WO-T-1']);
});
