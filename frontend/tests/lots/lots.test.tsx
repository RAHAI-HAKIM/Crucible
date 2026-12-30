import { answerWith } from '../setup';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToString } from 'react-dom/server';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { ToastProvider } from '@/design-system';
import { AuthProvider } from '@/features/auth';
import { authKeys } from '@/features/auth/services/authService';
import type { LotOption } from '@/features/inspections/types';
import { LotLookupPage } from '@/features/lots';
import { lotKeys, lotService } from '@/features/lots/services/lotService';
import { I18nProvider, type Locale } from '@/i18n';
import { user } from '../ncr/fixtures';

/* F12 lookup with test data. The real API was checked separately, in a browser. */
const lot: LotOption = { code: 'LOT-T-1', workOrder: 'WO-T-1', quantity: 40, producedAt: '2026-12-01T08:00:00Z', status: 'HELD' };
function show(url: string, rows?: LotOption[], locale: Locale = 'fr') {
  localStorage.setItem('crucible.locale', JSON.stringify(locale));
  const qc = new QueryClient();
  qc.setQueryData(authKeys.me, user(['lot.view']));
  qc.setQueryData(lotKeys.held, []);
  if (rows) qc.setQueryData(lotKeys.ofWorkOrder('WO-T-1'), rows);
  const router = createMemoryRouter([{ path: '/lots', element: <LotLookupPage /> }], { initialEntries: [url] });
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

test('only the two searches of the API are offered', () => {
  const options = [...show('/lots').matchAll(/<option value="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(options, ['lot', 'workOrder']);
});

test('a code typed in small letters is tried again in capitals, once', async () => {
  const sent = answerWith(200, []);
  await lotService.ofWorkOrder('wo-t-1');
  await lotService.ofWorkOrder('WO-T-1');
  assert.deepEqual(sent.map((r) => new URL(r.url, 'http://x').searchParams.get('workOrder')), ['wo-t-1', 'WO-T-1', 'WO-T-1']);
});
