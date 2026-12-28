import '../setup';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ComponentType } from 'react';
import { renderToString } from 'react-dom/server';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { ToastProvider } from '@/design-system';
import { AuthProvider } from '@/features/auth';
import { authKeys } from '@/features/auth/services/authService';
import { PlanCreatePage, PlanDetailPage, PlanListPage, type PlanDetail, type PlanSummary } from '@/features/inspection-plans';
import { planKeys } from '@/features/inspection-plans/services/planService';
import { I18nProvider, type Locale } from '@/i18n';
import { author, options, plan, reviewer, summary, user, version } from './fixtures';

/* First render of each screen, with its data already loaded. Clicks and dialogs need a browser and are not covered here. */

const QM = ['plan.edit', 'plan.approve'];
const FIRST_PAGE = { q: '', product: 'all', stage: 'all', status: 'all', page: 1 } as const;
interface Setting { rights?: string[]; userId?: string; locale?: Locale; data?: PlanDetail; rows?: PlanSummary[] }

function show(Page: ComponentType, url: string, path: string, s: Setting) {
  localStorage.setItem('crucible.locale', JSON.stringify(s.locale ?? 'fr'));
  const qc = new QueryClient();
  qc.setQueryData(authKeys.me, user(s.userId ?? reviewer.id, s.rights ?? QM));
  qc.setQueryData(planKeys.options, options);
  if (s.data) qc.setQueryData(planKeys.detail('plan-1'), s.data);
  if (s.rows) qc.setQueryData(planKeys.list(FIRST_PAGE), { results: s.rows, count: s.rows.length, page: 1, pageSize: 25 });
  const router = createMemoryRouter([{ path, element: <Page /> }], { initialEntries: [url] });
  const html = renderToString(
    <QueryClientProvider client={qc}><I18nProvider><ToastProvider closeLabel="x"><AuthProvider><RouterProvider router={router} /></AuthProvider></ToastProvider></I18nProvider></QueryClientProvider>,
  );
  qc.clear();
  return html.replace(/<!-- -->/g, '').replace(/&#x27;/g, "'").replace(/\u00a0/g, ' ');
}
const detail = (s: Setting, search = '') => show(PlanDetailPage, `/inspection-plans/plan-1${search}`, '/inspection-plans/:id', s);
const list = (s: Setting) => show(PlanListPage, '/inspection-plans', '/inspection-plans', s);
const has = (html: string, ...texts: string[]) => texts.forEach((x) => assert.ok(html.includes(x), `missing: ${x}`));
const hasNot = (html: string, ...texts: string[]) => texts.forEach((x) => assert.ok(!html.includes(x), `unexpected: ${x}`));

test('list: version in use and newest status; creation only with the right', () => {
  const html = list({ rows: [summary(), summary({ id: 'plan-2', code: 'IP-NEW', approvedVersion: null, latestVersion: null })] });
  has(html, 'IP-TEST', 'Version 1', 'À approuver', 'IP-NEW', 'Aucune version approuvée', 'href="/inspection-plans/new"');
  hasNot(list({ rows: [summary()], rights: [] }), 'href="/inspection-plans/new"');
  has(list({ rows: [] }), 'Aucun plan de contrôle');
});

test('creation: the form with the right, a refusal without it', () => {
  has(show(PlanCreatePage, '/new', '/new', {}), 'P-01 · Pièce test', 'name="nameAr"', 'dir="rtl"');
  hasNot(show(PlanCreatePage, '/new', '/new', { rights: ['plan.approve'] }), '<form');
});

test('a plan without a version asks for its first rules', () => {
  has(detail({ data: plan() }), 'Commencer la version 1', 'name="samplingRule"');
  hasNot(detail({ data: plan(), rights: [] }), 'name="samplingRule"');
});

test('a draft can be edited and submitted, not approved', () => {
  const html = detail({ data: plan(version('DRAFT')) });
  has(html, 'name="samplingRule"', 'Soumettre pour approbation', 'Ajouter une caractéristique', 'Monter C-02', 'Retirer C-01');
  hasNot(html, '>Approuver<', 'Renvoyer en brouillon');
  hasNot(detail({ data: plan(version('DRAFT')), rights: ['plan.approve'] }), 'name="samplingRule"', 'Soumettre pour approbation', 'Ajouter une caractéristique');
});

test('a draft without a characteristic says why it cannot be submitted', () => {
  has(detail({ data: plan(version('DRAFT', { characteristics: [] })) }), 'Ajoutez au moins une caractéristique avant de soumettre.');
});

test('a submitted version is locked; only an approver decides', () => {
  const html = detail({ data: plan(version('SUBMITTED')) });
  has(html, '>Approuver<', 'Renvoyer en brouillon', 'ne peut plus être modifiée');
  hasNot(html, 'name="samplingRule"', 'Ajouter une caractéristique');
  hasNot(detail({ data: plan(version('SUBMITTED')), rights: ['plan.edit'] }), '>Approuver<', 'Renvoyer en brouillon');
});

test('an approved version leads to a new version, or to the one already open', () => {
  has(detail({ data: plan(version('APPROVED')) }), 'Créer une nouvelle version');
  const html = detail({ data: plan(version('APPROVED'), version('DRAFT', { number: 2 })) }, '?version=1');
  has(html, 'Ouvrir la version 2');
  hasNot(html, 'Créer une nouvelle version');
});

test('a reader sees every value the inspector will use, and no action', () => {
  const html = detail({ data: plan(version('APPROVED')), rights: [] });
  has(html, '19,80 – 20,20 mm', 'Isoler la pièce', 'Aucune rayure', 'Photo demandée si non conforme', 'D-01');
  hasNot(html, 'Créer une nouvelle version', 'name="samplingRule"');
});

test('a returned draft shows the comment, and a self-approval is marked', () => {
  const review = { id: 1, reviewer, outcome: 'REJECTED' as const, comment: 'Corriger la limite', selfReview: false, reviewedAt: '2026-12-02T10:00:00Z' };
  has(detail({ data: plan(version('DRAFT', { reviews: [review] })) }), 'Version 1 renvoyée en brouillon', 'Corriger la limite');
  const own = { ...review, reviewer: author, outcome: 'APPROVED' as const, comment: 'Seul approbateur', selfReview: true };
  has(detail({ data: plan(version('APPROVED', { reviews: [own] })) }), 'Auto-approbation', 'Seul approbateur');
});

test('a frequency other than every lot says that it creates no task', () => {
  const NOTE = 'Seule la fréquence « Chaque lot » crée des tâches';
  has(detail({ data: plan(version('APPROVED', { frequency: 'ONCE_PER_SHIFT' })) }), NOTE);
  hasNot(detail({ data: plan(version('APPROVED')) }), NOTE);
});

test('the sampling table is announced as provisional', () => {
  has(detail({ data: plan(version('APPROVED')) }), 'La table d’échantillonnage est provisoire');
});

test('Arabic and English use their own names, or French when there is none', () => {
  has(detail({ data: plan(version('APPROVED')), locale: 'ar' }), 'خطة اختبار', 'القطر', 'Aspect', 'معتمد');
  has(detail({ data: plan(version('APPROVED')), locale: 'en' }), 'Test plan', 'Diameter', 'Approved');
});
