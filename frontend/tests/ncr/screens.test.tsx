import '../setup';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { ToastProvider } from '@/design-system';
import { AuthProvider } from '@/features/auth';
import { authKeys } from '@/features/auth/services/authService';
import { NcrDetailPage, NcrListPage, type NcrDetail } from '@/features/ncr';
import { LotNcrs } from '@/features/ncr/components/LotNcrs';
import { ncrKeys } from '@/features/ncr/services/ncrService';
import { I18nProvider, type Locale } from '@/i18n';
import { ncr, OTHER, summary, user } from './fixtures';

/* First render of each screen, with test data already loaded. */
const ALL = ['ncr.view', 'ncr.open', 'lot.view'];
function show(node: ReactNode, url: string, path: string, fill: (qc: QueryClient) => void, rights = ALL, locale: Locale = 'fr') {
  localStorage.setItem('crucible.locale', JSON.stringify(locale));
  const qc = new QueryClient();
  qc.setQueryData(authKeys.me, user(rights));
  fill(qc);
  const router = createMemoryRouter([{ path, element: node }], { initialEntries: [url] });
  const html = renderToString(
    <QueryClientProvider client={qc}><I18nProvider><ToastProvider closeLabel="x"><AuthProvider><RouterProvider router={router} /></AuthProvider></ToastProvider></I18nProvider></QueryClientProvider>,
  );
  qc.clear();
  return html.replace(/<!-- -->/g, '').replace(/&#x27;/g, "'").replace(/[\u00a0\u202f]/g, ' ');
}
const pageOf = (rows: ReturnType<typeof summary>[]) => ({ count: rows.length, page: 1, pageSize: 10, results: rows });
const list = (rows: ReturnType<typeof summary>[], rights?: string[]) => show(<NcrListPage />, '/ncr', '/ncr', (qc) => qc.setQueryData(ncrKeys.list({ q: '', status: 'all', disposition: 'all', page: 1 }), pageOf(rows)), rights);
const detail = (n: NcrDetail, locale?: Locale) => show(<NcrDetailPage />, `/ncr/${n.reference}`, '/ncr/:ref', (qc) => qc.setQueryData(ncrKeys.detail(n.reference), n), ALL, locale);
const has = (html: string, ...texts: string[]) => texts.forEach((x) => assert.ok(html.includes(x), `missing: ${x}`));
const hasNot = (html: string, ...texts: string[]) => texts.forEach((x) => assert.ok(!html.includes(x), `unexpected: ${x}`));

test('list: opening is offered only with the right', () => {
  has(list([summary()]), 'NCR-2026-0001', 'LOT-T-1', 'href="/ncr/new"');
  hasNot(list([summary()], ['ncr.view']), 'href="/ncr/new"');
  has(list([]), 'Aucun RNC');
});

test('detail: the actions are those of the server answer', () => {
  const none = detail(ncr({ status: 'CONTAINED' }));
  hasNot(none, 'Prendre la décision</', 'Ajouter un confinement');
  has(none, 'Seul un responsable qualité peut prendre la décision');
  has(detail(ncr({ allowedActions: { canContain: true, canDisposition: false, canClose: false } })), 'Ajouter un confinement');
  has(detail(ncr({ status: 'CONTAINED', allowedActions: { canContain: false, canDisposition: true, canClose: false } })), 'Prendre la décision');
});

test('detail: a closed NCR never says that the lot is free', () => {
  has(detail(ncr({ status: 'CLOSED', disposition: 'SCRAP', closedBy: OTHER, closedAt: '2026-12-02T08:00:00Z' })), 'Clôturé le', 'Seul un responsable qualité peut le libérer', 'href="/lots/LOT-T-1"');
});

test('a person known only by an id is not shown as an id', () => {
  const html = detail(ncr({ openedBy: OTHER, containmentActions: [{ description: 'Tri', doneBy: OTHER, doneAt: '2026-12-01T09:00:00Z' }] }));
  hasNot(html, OTHER);
  has(html, 'Ouvert le');
  has(detail(ncr()), 'Ouvert par \u2068Personne Un\u2069');
});

test('the three languages are complete', () => {
  for (const [locale, text] of [['fr', 'Confinement'], ['en', 'Containment'], ['ar', 'الاحتواء']] as const) {
    const html = detail(ncr(), locale);
    has(html, text);
    assert.doesNotMatch(html, />(ncr|enums)\.[a-zA-Z.]+</);
  }
});

test('on a lot page: nothing without the right to view, and the link carries the lot and the defect', () => {
  const lot = (rights: string[]) => show(<LotNcrs lot="LOT-T-1" defect="DEF-2026-0001" />, '/', '/', (qc) => qc.setQueryData(ncrKeys.ofLot('LOT-T-1'), pageOf([summary()])), rights);
  assert.equal(lot(['lot.view']).includes('NCR-2026-0001'), false);
  has(lot(ALL), 'NCR-2026-0001', '/ncr/new?lot=LOT-T-1&amp;defect=DEF-2026-0001');
  hasNot(lot(['ncr.view']), '/ncr/new');
});
