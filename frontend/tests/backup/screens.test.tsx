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
import { BackupSettingsPage, type BackupRun, type BackupSettings } from '@/features/backup';
import { BackupLoadError, BackupSaveError } from '@/features/backup/components/BackupErrors';
import { OverviewSection } from '@/features/backup/components/OverviewSection';
import { RestoreSection } from '@/features/backup/components/RestoreSection';
import { backupKeys } from '@/features/backup/services/backupService';
import { I18nProvider, type Locale } from '@/i18n';
import { ApiError } from '@/lib/api';
import { NONE, restoreRun, retention, run, settings, user } from './fixtures';

/* First render of the screen, with test data already loaded. Clicks and dialogs need a browser and are not covered here. */

function show(node: ReactNode, locale: Locale = 'fr', fill?: (qc: QueryClient) => void) {
  localStorage.setItem('crucible.locale', JSON.stringify(locale));
  const qc = new QueryClient();
  qc.setQueryData(authKeys.me, user);
  fill?.(qc);
  const router = createMemoryRouter([{ path: '/', element: node }]);
  const html = renderToString(
    <QueryClientProvider client={qc}><I18nProvider><ToastProvider closeLabel="x"><AuthProvider><RouterProvider router={router} /></AuthProvider></ToastProvider></I18nProvider></QueryClientProvider>,
  );
  qc.clear();
  return html.replace(/<!-- -->/g, '').replace(/&#x27;/g, "'").replace(/[\u00a0\u202f]/g, ' ');
}
const page = (s: BackupSettings | null, runs: BackupRun[] | null = [run()], locale?: Locale) =>
  show(<BackupSettingsPage />, locale, (qc) => {
    if (s) qc.setQueryData(backupKeys.settings, s);
    if (runs) qc.setQueryData(backupKeys.runs('all', 1), { results: runs, count: runs.length, page: 1, pageSize: 25 });
  });
const has = (html: string, ...texts: string[]) => texts.forEach((x) => assert.ok(html.includes(x), `missing: ${x}`));
const hasNot = (html: string, ...texts: string[]) => texts.forEach((x) => assert.ok(!html.includes(x), `unexpected: ${x}`));

test('the five parts, from what the server sent', () => {
  const html = page(settings());
  has(html, 'La dernière sauvegarde prévue est terminée', 'Prochaine sauvegarde planifiée', 'Stockage de test', 'Fuseau horaire du serveur : Africa/Algiers', '12 min 30 s', 'Jamais restaurée lors d’un test', 'Restaurer BKP-TEST-1', 'Nombre d’années : 7', 'Nombre entier de 2 à 12');
});

test('loading and an empty history are not the same, and nothing is invented', () => {
  const loading = page(null, null);
  hasNot(loading, 'Aucune sauvegarde', 'terminée', 'État des sauvegardes');
  has(page(settings({ health: 'not_configured', lastCompleted: null, nextRunAt: null }), []), 'Aucune sauvegarde n’est configurée', 'Aucune sauvegarde terminée', 'Aucune prévue', 'Aucune sauvegarde enregistrée');
});

test('a part that the server does not offer is said to be missing', () => {
  const s = settings({ schedule: null, restore: null, retention: null, location: null });
  delete s.nextRunAt;
  const html = page(s);
  has(html, 'Non fourni par le serveur', 'La restauration n’est pas disponible ici');
  hasNot(html, 'Enregistrer la planification', 'Restaurer…', 'Enregistrer la durée', 'Nombre d’années');
});

test('without rights: everything can be read, nothing can be changed', () => {
  const html = page(settings({ allowedActions: NONE }));
  has(html, 'mais pas la modifier', '02:00', 'Le serveur ne vous autorise pas à restaurer', 'Nombre d’années : 7');
  hasNot(html, 'Enregistrer la planification', 'Restaurer…', 'Enregistrer la durée');
});

test('the schedule cannot be turned off without that right; another frequency is only shown', () => {
  hasNot(page(settings({ allowedActions: { ...settings().allowedActions, canDisableSchedule: false } })), 'Désactivées');
  const html = page(settings({ schedule: { ...settings().schedule!, frequency: 'weekly' } }));
  has(html, 'weekly');
  hasNot(html, 'Enregistrer la planification');
});

test('retention: no limits, no form; no period, no default', () => {
  has(page(settings({ retention: retention({ minYears: null }) })), 'Le serveur ne donne pas de limites');
  const html = page(settings({ retention: retention({ years: null }) }));
  has(html, 'Aucune durée n’est définie');
  hasNot(html, 'Nombre d’années : 5');
});

test('history: failed, running, unknown and unfinished runs are told apart', () => {
  const html = page(settings(), [
    run({ ref: 'R-1', status: 'failed', errorCode: 'storage_full' }), run({ ref: 'R-2', status: 'running', finishedAt: null }),
    run({ ref: 'R-3', status: 'finished_ok' }), run({ ref: 'R-4', finishedAt: null }), run({ ref: 'R-5', status: 'failed', errorCode: 'could not connect: password=abc' }),
  ]);
  has(html, 'Échouée', 'storage_full', 'En cours', 'Inconnue', 'Aucune fin enregistrée');
  hasNot(html, 'finished_ok', 'password=abc');
});

const overview = (s: BackupSettings, stale = false) => show(<OverviewSection settings={s} stale={stale} />);
test('overview: an old answer is not proof, a secret is hidden, a same-machine copy is a warning', () => {
  has(overview(settings(), true), 'L’état des sauvegardes est inconnu');
  hasNot(overview(settings(), true), 'La dernière sauvegarde prévue est terminée');
  const leak = overview(settings({ location: { label: 's3://user:motdepasse@host/b', separateHost: true } }));
  has(leak, 'Masqué');
  hasNot(leak, 'motdepasse');
  has(overview(settings({ location: { label: 'Disque', separateHost: false } })), 'sur la même machine que Crucible');
  has(overview(settings({ lastCompleted: run({ restoreTest: { status: 'passed', at: '2026-12-10T00:00:00Z' } }) })), 'Restaurée lors d’un test le');
});

const restore = (latest: ReturnType<typeof restoreRun> | null, stale = false) =>
  show(<RestoreSection restore={{ points: settings().restore!.points, latest }} canRestore stale={stale} />);
test('restore: no success without the result of the server, and no second start while one runs', () => {
  hasNot(restore(null), 'Restauration terminée', 'disabled=""');
  const running = restore(restoreRun());
  has(running, 'Restauration en cours', 'disabled=""');
  hasNot(running, 'Restauration terminée');
  const cut = restore(restoreRun(), true);
  has(cut, 'Le résultat de la restauration est inconnu', 'disabled=""');
  has(restore(restoreRun({ status: 'failed', finishedAt: '2026-12-28T11:00:00Z' })), 'La restauration a échoué');
  const noEnd = restore(restoreRun({ status: 'completed' }));
  hasNot(noEnd, 'Restauration terminée');
  has(restore(restoreRun({ status: 'completed', finishedAt: '2026-12-28T11:00:00Z' })), 'Restauration terminée');
});

test('errors: a missing API is said as such; other errors keep their own message', () => {
  const load = (kind: ApiError['kind'], status: number) => show(<BackupLoadError error={new ApiError({ kind, status })} onRetry={() => undefined} />);
  has(load('not_found', 404), 'ne sont pas encore gérées dans Crucible', 'ne peut pas dire si une sauvegarde existe');
  has(load('forbidden', 403), '403');
  has(load('server', 500), 'Réessayer');
  const save = (kind: ApiError['kind'], status: number) => show(<BackupSaveError error={new ApiError({ kind, status })} />);
  has(save('forbidden', 403), 'ne vous autorise pas');
  has(save('validation', 400), 'Rien n’a été enregistré');
  has(save('server', 500), 'Rien n’a été confirmé');
});

test('English and Arabic: every part is translated', () => {
  has(page(settings(), [run()], 'en'), 'The last planned backup is completed', 'Never restored in a test', 'Whole number from 2 to 12');
  const ar = page(settings(), [run()], 'ar');
  has(ar, 'اكتملت آخر نسخة احتياطية مقررة', 'الجدولة', 'سجل النسخ الاحتياطية', 'الاستعادة', 'الاحتفاظ بالبيانات');
  hasNot(ar, 'backup.', 'Sauvegarde', 'Restore');
});
