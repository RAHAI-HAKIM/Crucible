import { answerWith } from '../setup';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToString } from 'react-dom/server';
import { ACTIVE_USER_KEY } from '@/features/auth';
import { SwitchUserDialog } from '@/features/auth/components/SwitchUserDialog';
import { switchUser } from '@/features/auth/services/switchUser';
import { I18nProvider } from '@/i18n';
import { isApiError } from '@/lib/api';
import { BACKEND_READY } from '@/lib/readiness';

/* FIXTURES ONLY: no server has this endpoint. The rule it would follow is not decided (F1_badge_switch_proposal.md). */

test('the badge switch is off while the backend has no endpoint for it', () => {
  if (!existsSync('../backend/apps/accounts/urls.py') || readFileSync('../backend/apps/accounts/urls.py', 'utf8').includes('auth/switch')) return;
  assert.equal(BACKEND_READY.badgeSwitch, false);
});

test('the badge never goes without the PIN, and neither is kept on the device', async () => {
  const sent = answerWith(200, {});
  localStorage.setItem(ACTIVE_USER_KEY, 'u1');
  await switchUser('B-1', '4321');
  assert.deepEqual([sent[0]?.method, sent[0]?.url, sent[0]?.body], ['POST', '/api/v1/auth/switch', { badgeNumber: 'B-1', pin: '4321' }]);
  assert.equal(localStorage.getItem(ACTIVE_USER_KEY), '');
});

test('after a refusal the current user stays signed in', async () => {
  answerWith(422, { code: 'pin_invalid' });
  localStorage.setItem(ACTIVE_USER_KEY, 'u1');
  await assert.rejects(switchUser('B-1', '0000'), (e) => isApiError(e) && e.status === 422);
  assert.equal(localStorage.getItem(ACTIVE_USER_KEY), 'u1');
});

test('the dialog asks for both, hides the PIN and lets the browser remember nothing', () => {
  localStorage.setItem('crucible.locale', JSON.stringify('fr'));
  const html = renderToString(<QueryClientProvider client={new QueryClient()}><I18nProvider><SwitchUserDialog onClose={() => {}} /></I18nProvider></QueryClientProvider>);
  assert.match(html, /Numéro de badge/);
  assert.match(html, /type="password"/);
  assert.equal([...html.matchAll(/autoComplete="off"|autocomplete="off"/g)].length >= 2, true);
});
