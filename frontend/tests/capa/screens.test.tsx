import { answerWith } from '../setup';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ComponentType, ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { ToastProvider } from '@/design-system';
import { AuthProvider } from '@/features/auth';
import { authKeys } from '@/features/auth/services/authService';
import { CapaDetailPage, CapaListPage, CapaOpenPage, MyActionsPage, type CapaDetail, type CapaSummary, type MyAction } from '@/features/capa';
import { CapaLoadError, CapaSaveError } from '@/features/capa/components/CapaErrors';
import { CapaRows, LinkedCapas } from '@/features/capa/components/LinkedCapas';
import { capaKeys } from '@/features/capa/services/capaService';
import { I18nProvider, type Locale } from '@/i18n';
import { ApiError } from '@/lib/api';
import { action, capa, comparison, doneAction, manager, myAction, ncr, owner, summary, user, verifiable } from './fixtures';

/* First render of each screen, with test data already loaded. Clicks and dialogs need a browser and are not covered here. */

const FIRST_PAGE = { q: '', status: 'all', owner: 'all', overdue: false, ncr: '', lot: '', page: 1 };
interface Setting { userId?: string; locale?: Locale; fill?: (qc: QueryClient) => void }

function show(node: ReactNode, url: string, path: string, s: Setting = {}) {
  localStorage.setItem('crucible.locale', JSON.stringify(s.locale ?? 'fr'));
  const qc = new QueryClient();
  qc.setQueryData(authKeys.me, user(s.userId ?? manager.id));
  s.fill?.(qc);
  const router = createMemoryRouter([{ path, element: node }], { initialEntries: [url] });
  const html = renderToString(
    <QueryClientProvider client={qc}><I18nProvider><ToastProvider closeLabel="x"><AuthProvider><RouterProvider router={router} /></AuthProvider></ToastProvider></I18nProvider></QueryClientProvider>,
  );
  qc.clear();
  return html.replace(/<!-- -->/g, '').replace(/&#x27;/g, "'").replace(/[\u00a0\u202f]/g, ' ');
}
const page = (Page: ComponentType, url: string, path: string, s: Setting) => show(<Page />, url, path, s);
const detail = (c: CapaDetail, s: Setting = {}) => page(CapaDetailPage, '/capa/CAPA-2026-0001', '/capa/:ref', { ...s, fill: (qc) => qc.setQueryData(capaKeys.detail(c.ref), c) });
const list = (rows: CapaSummary[], canOpen: boolean, s: Setting = {}) =>
  page(CapaListPage, '/capa', '/capa', { ...s, fill: (qc) => qc.setQueryData(capaKeys.list(FIRST_PAGE), { results: rows, count: rows.length, page: 1, pageSize: 25, allowedActions: { canOpen } }) });
const mine = (rows: MyAction[], s: Setting = {}) =>
  page(MyActionsPage, '/my-actions', '/my-actions', { ...s, fill: (qc) => qc.setQueryData(capaKeys.mine('open', 1), { results: rows, count: rows.length, page: 1, pageSize: 25, evidencePolicy: { maxPhotos: 5, maxPhotoMb: 10 } }) });
const has = (html: string, ...texts: string[]) => texts.forEach((x) => assert.ok(html.includes(x), `missing: ${x}`));
const hasNot = (html: string, ...texts: string[]) => texts.forEach((x) => assert.ok(!html.includes(x), `unexpected: ${x}`));

test('list: references, status, progress and overdue; opening only when the server allows it', () => {
  const html = list([summary()], true);
  has(html, 'CAPA-2026-0001', 'NCR-2026-0001, NCR-2026-0002', 'Première ligne', 'Actions en cours', '1 sur 3 terminées', 'En retard', 'href="/capa/new"');
  hasNot(html, 'Suite');
  hasNot(list([summary({ overdue: false })], false), 'href="/capa/new"', '>En retard<');
});

test('list: empty and loading are not the same', () => {
  has(list([], false), 'Aucune CAPA', 'Une CAPA s’ouvre depuis');
  answerWith(200, {});
  hasNot(page(CapaListPage, '/capa', '/capa', {}), 'Aucune CAPA');
});

test('an unknown status is shown as the server sent it', () => {
  has(list([summary({ status: 'SOMETHING_NEW' })], false), 'SOMETHING_NEW');
});

const error = (kind: ApiError['kind'], status: number, code?: string) => new ApiError({ kind, status, code });
test('without a CAPA API, the screens say so; other errors keep their own message', () => {
  const load = (e: ApiError) => show(<CapaLoadError error={e} onRetry={() => undefined} />, '/', '/');
  has(load(error('not_found', 404)), 'Les CAPA ne sont pas encore disponibles');
  hasNot(load(error('not_found', 404)), 'Réessayer');
  has(load(error('forbidden', 403)), '403');
  has(load(error('server', 500)), 'Réessayer');
  hasNot(load(error('server', 500)), 'pas encore disponibles');
  const save = (e: ApiError) => show(<CapaSaveError error={e} />, '/', '/');
  has(save(error('conflict', 409, 'capa_closed')), 'a été clôturée entre-temps');
  has(save(error('network', 0)), 'Rien n’a été confirmé');
  has(save(error('forbidden', 403)), 'ne vous autorise pas');
});

test('opening: the NCR of the address is chosen, with its containment read-only', () => {
  const open = (found: ReturnType<typeof ncr>[]) =>
    page(CapaOpenPage, '/capa/new?ncr=NCR-2026-0001', '/capa/new', {
      fill: (qc) => {
        for (const q of ['NCR-2026-0001', '']) qc.setQueryData(capaKeys.eligibleNcrs(q), { results: found, count: found.length, page: 1, pageSize: 25 });
        qc.setQueryData(capaKeys.people('site-1'), { results: [owner] });
      },
    });
  const html = open([ncr()]);
  has(html, 'Retirer NCR-2026-0001', 'Pièces isolées', 'Le confinement est enregistré sur le RNC', 'name="problem"', 'Porteur Test');
  hasNot(html, 'ne peut pas être choisi');
  const none = open([]);
  has(none, 'Le RNC NCR-2026-0001 ne peut pas être choisi ici', 'Aucun RNC ne peut être choisi');
  hasNot(none, 'Porteur Test');
});

test('record: the 8D headings, and the NCR information apart from the CAPA', () => {
  const html = detail(capa());
  has(html, 'Équipe', 'Problème', 'Confinement', 'Cause racine', 'Actions correctives et préventives', 'Vérification de l’efficacité', 'Clôture', 'Historique');
  has(html, 'Issu des RNC liés', 'Ces informations appartiennent au RNC', 'Description de la RNC', 'Problème de la CAPA', 'TEST_EVENT');
  has(html, 'name="whys.4.answer"', 'name="causes.machine.description"', 'Enregistrer l’analyse', 'Modifier le problème et l’équipe');
  hasNot(html, 'name="causes.method.description"');
});

test('rights come from the record: a reader has no action', () => {
  const none = { canEdit: false, canAddAction: false, canVerify: false, canClose: false };
  const html = detail(verifiable({ allowedActions: none, actions: [action({ allowedActions: { canEdit: false, canComplete: false, canAddEvidence: false } })] }));
  hasNot(html, 'Enregistrer l’analyse', 'Modifier le problème', 'Ajouter une action', 'Déclarer terminée', 'Ajouter une preuve', 'Enregistrer la vérification', '>Clôturer la CAPA<');
  has(html, 'Pas de contrôle de la butée', 'Seul un responsable qualité peut vérifier');
});

test('only the owner can complete an action, even with a server right on it', () => {
  hasNot(detail(capa()), 'Déclarer terminée');
  has(detail(capa()), 'Seul le responsable de l’action peut la déclarer terminée', 'Modifier l’action');
  has(detail(capa(), { userId: owner.id }), 'Déclarer terminée');
});

test('completed actions are not presented as an effective CAPA', () => {
  const html = detail(capa({ actions: [doneAction] }));
  has(html, 'Terminée le', '1 sur 1 terminées', 'ne prouvent pas que le problème est résolu', 'Aucune vérification enregistrée', 'La période de vérification n’a pas commencé');
  hasNot(html, 'Les conditions de clôture sont remplies');
});

test('verification: both periods side by side, and no result chosen in advance', () => {
  const html = detail(verifiable());
  has(html, 'D-01', 'Ligne test', '>12<', '>2<', '3,00 %', '0,49 %', 'Enregistrer la vérification');
  hasNot(html, 'aria-checked="true"', 'Pas assez de données');
});

test('verification: a missing figure is shown as missing and blocks the result', () => {
  const partial = comparison({ after: { ...comparison().after!, defects: null, rate: null }, enoughData: false });
  const v = verifiable().verification;
  const html = detail(verifiable({ verification: { ...v, comparison: [partial] } }));
  has(html, 'Pas assez de données pour comparer', 'Le résultat ne peut pas être enregistré', '>—<');
  hasNot(html, 'Enregistrer la vérification', '>0<');
  const empty = detail(verifiable({ verification: { ...v, comparison: [] } }));
  has(empty, 'Pas assez de données pour comparer');
  hasNot(empty, 'Enregistrer la vérification');
  const waiting = detail(verifiable({ closureBlockers: ['period', 'effective'] }));
  has(waiting, 'La période de vérification n’est pas terminée', 'Vérification possible à partir du');
  hasNot(waiting, 'Enregistrer la vérification');
});

test('a check that was not effective stays visible and the CAPA stays open', () => {
  const v = verifiable().verification;
  const html = detail(verifiable({ verification: { ...v, rounds: [{ round: 1, effective: false, comment: 'Défaut revenu', judgedBy: manager, judgedAt: '2026-12-31T09:00:00Z' }] } }));
  has(html, 'Vérification 1', 'Non efficace', 'Défaut revenu', 'Clôture impossible pour le moment');
});

test('closure: what is missing is listed and the button waits', () => {
  const button = (html: string) => /<button[^>]*>(?:(?!<\/button>).)*Clôturer la CAPA/.exec(html)?.[0] ?? '';
  const blocked = detail(capa({ closureBlockers: ['rootCause', 'actions', 'period', 'effective', 'unknown_code'] }));
  has(blocked, 'Renseignez la cause racine', 'Terminez toutes les actions', 'Attendez la fin', 'Enregistrez une vérification efficace', 'Le serveur n’autorise pas encore la clôture');
  hasNot(blocked, 'unknown_code');
  assert.match(button(blocked), /disabled=""/);
  assert.doesNotMatch(button(detail(verifiable({ closureBlockers: [] }))), /disabled=""/);
});

test('a closed CAPA is read-only, whatever rights the answer lists', () => {
  const html = detail(verifiable({ status: 'CLOSED', closedAt: '2026-12-31T10:00:00Z', closedBy: manager, closureBlockers: [], actions: [action(), doneAction] }), { userId: owner.id });
  has(html, 'Clôturée par Responsable Test', 'ne peut plus être modifiée', 'Pas de contrôle de la butée');
  hasNot(html, '<form', '<textarea', 'Déclarer terminée', 'Ajouter une preuve', 'Modifier l’action', 'Ajouter une action', '>Clôturer la CAPA<', 'Modifier le problème');
});

test('my actions: own actions only can be completed', () => {
  const html = mine([myAction({ overdue: true })], { userId: owner.id });
  has(html, 'Régler la butée', 'href="/capa/CAPA-2026-0001"', 'En retard', 'Déclarer terminée', 'Ajouter une preuve', 'Aucune preuve ajoutée');
  hasNot(mine([myAction()]), 'Déclarer terminée');
  has(mine([]), 'Aucune action ne vous est attribuée');
});

test('Arabic and English show their own words, and references stay readable', () => {
  const ar = detail(verifiable(), { locale: 'ar' });
  has(ar, 'السبب الجذري', 'التحقق من الفعالية', 'قيد التحقق', 'من تقارير عدم المطابقة المرتبطة', '<bdi class="id">CAPA-2026-0001</bdi>');
  hasNot(ar, 'Cause racine', 'Root cause');
  has(detail(verifiable(), { locale: 'en' }), 'Root cause', 'Effectiveness check', 'In verification');
  has(mine([myAction()], { locale: 'ar' }), 'إجراءاتي', 'مطلوب');
});

test('the CAPAs of an NCR or a lot: nothing is shown before the server has CAPA, then links and an opening from the NCR only', () => {
  hasNot(show(<LinkedCapas ncr="NCR-1" />, '/x', '/x'), 'CAPA', 'sk');
  const rows = (of: { ncr: string } | { lot: string }, results: CapaSummary[]) =>
    show(<CapaRows {...of} />, '/x', '/x', { fill: (qc) => qc.setQueryData(capaKeys.list({ ...FIRST_PAGE, ...of }), { results, count: results.length, page: 1, pageSize: 25, allowedActions: { canOpen: true } }) });
  has(rows({ ncr: 'NCR-1' }, [summary()]), 'href="/capa/CAPA-2026-0001"', 'href="/capa/new?ncr=NCR-1"');
  hasNot(rows({ lot: 'LOT-1' }, [summary()]), '/capa/new');
  has(rows({ lot: 'LOT-1' }, []), 'Aucune CAPA liée à ce lot');
});
