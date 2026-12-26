// Shared helpers for the e2e scenarios. See README.md for the environment.
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { chromium } = require('playwright-core');

const BASE = process.env.E2E_BASE || 'http://127.0.0.1:5173';
const PASSWORD = process.env.E2E_PASSWORD || 'demo-password-2026';
const BACKEND = path.resolve(__dirname, '..');
const PYTHON = process.env.E2E_PYTHON || 'python';

function db(op, arg = {}) {
  const out = execFileSync(PYTHON, ['manage.py', 'shell', '-c', "exec(open('e2e/fixtures.py').read())"], {
    cwd: BACKEND, env: { ...process.env, E2E_OP: op, E2E_ARG: JSON.stringify(arg) }, encoding: 'utf8',
  });
  const line = out.split('\n').find((l) => l.startsWith('E2E_JSON '));
  return JSON.parse(line.slice(9));
}

const results = [];
function check(name, ok, extra = '') {
  results.push({ name, ok: !!ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`);
}
function summary() {
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exitCode = failed.length ? 1 : 0;
}

/** One browser profile = one shared device. */
async function device(locale = 'en') {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ locale, viewport: { width: 1366, height: 900 } });
  await ctx.addInitScript((l) => localStorage.setItem('crucible.locale', JSON.stringify(l)), locale);
  const page = await ctx.newPage();
  const writes = [];
  page.on('request', (r) => { if (r.method() !== 'GET' && r.url().includes('/api/v1/')) writes.push({ method: r.method(), path: new URL(r.url()).pathname, key: r.headers()['idempotency-key'], owner: r.headers()['x-crucible-queue-owner'] }); });
  return { browser, ctx, page, writes };
}

async function login(page, workId) {
  await page.goto(`${BASE}/accounts/login/`);
  if (!page.url().includes('/accounts/login')) throw new Error(`already signed in when logging in ${workId}`);
  await page.fill('input[name=work_id]', workId);
  await page.fill('input[name=password]', PASSWORD);
  await Promise.all([page.waitForLoadState('networkidle'), page.click('button[type=submit], input[type=submit]')]);
  await page.waitForTimeout(800);
}

async function signOut(page) {
  if (!(await page.locator('.menu.acct').isVisible().catch(() => false))) {
    if (!(await page.locator('button.user').count())) { await page.goto(`${BASE}/dashboard`); await page.waitForLoadState('networkidle'); }
    await page.locator('button.user').first().click().catch(() => {});
  }
  await page.locator('.menu.acct').waitFor({ timeout: 5000 }).catch(() => {});
  const btn = page.locator('.menu.acct button', { hasText: /Sign out|Se déconnecter|تسجيل الخروج/ });
  await Promise.all([page.waitForURL(/accounts\/login/, { timeout: 10000 }), btn.click()]);
}

/** Calls the API from the page with the current session cookie (CSRF included). */
async function api(page, method, p, body, headers = {}) {
  return page.evaluate(async ({ method, p, body, headers }) => {
    const csrf = document.cookie.split('; ').find((c) => c.startsWith('csrftoken='))?.split('=')[1];
    const res = await fetch(`/api/v1${p}`, { method, credentials: 'include', headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(csrf ? { 'X-CSRFToken': decodeURIComponent(csrf) } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    let json = null; try { json = await res.json(); } catch (e) { /* empty */ }
    return { status: res.status, json };
  }, { method, p, body, headers });
}

/** Starts a new inspection (signed in user) on a fresh lot; returns {ref, chars}. */
async function newInspection(page, lotCode, template = 'LOT-24-1189') {
  db('new_lot', { code: lotCode, template });
  const ctx = (await api(page, 'GET', '/inspections/start-context')).json;
  const tasks = (await api(page, 'GET', `/inspection-tasks?status=PENDING&q=${encodeURIComponent(lotCode)}`)).json.results;
  const task = tasks.find((t) => t.lotCode === lotCode);
  const el = (await api(page, 'GET', `/lots/${lotCode}/eligibility?stage=${task.stage}`)).json;
  const res = await api(page, 'POST', '/inspections', { taskId: task.id, lotCode, stage: task.stage, planId: el.plan.id, planVersion: el.plan.version, shiftId: ctx.shifts[0].id, station: ctx.stations[task.line.id][0] }, { 'Idempotency-Key': crypto.randomUUID() });
  const ref = res.json.id;
  const mx = (await api(page, 'GET', `/inspections/${ref}/results`)).json;
  return { ref, chars: mx.characteristics };
}

/** Cuts the connection for result and defect writes only (the app's offline path on a failed request). */
async function cutWrites(page) {
  await page.route(/\/api\/v1\/(inspections\/[^/]+\/results|defects)$/, (r) => (r.request().method() === 'GET' ? r.continue() : r.abort('internetdisconnected')));
}
async function restoreWrites(page) {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
}

/** Enters one value for unit 1 of the current characteristic on the execution page (Enter = OK · next). */
async function enterValue(page, ref, value) {
  if (!page.url().includes(`/inspections/${ref}/execute`)) {
    await page.goto(`${BASE}/inspections/${ref}/execute?unit=1`);
    await page.waitForLoadState('networkidle'); await page.waitForTimeout(600);
  }
  const input = page.locator('main input').first();
  await input.fill(String(value));
  await input.press('Enter');
  await page.waitForTimeout(900);
}

const queue = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('crucible.syncQueue.v2') || '[]'));
/** Asks the app to sync now, as the browser does when the connection returns. */
async function reconnect(page) {
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForTimeout(1500);
}

/** Waits until the defect inbox shows the answer to its latest list request. The inbox keeps the previous rows on
 * screen while a new list request runs (React Query keepPreviousData), and a list request takes about 0.6-1.1 s on
 * the local stack, so a fixed sleep of 800-900 ms sometimes reads the old rows. Settled means: no GET of the list
 * endpoint (/api/v1/defects, any query) in flight, and none started or finished during the last `quiet` ms, then two
 * animation frames so React has painted. A cached query (staleTime) sends no request and is drawn at once, which the
 * quiet window also covers. Throws after `timeout` ms, so a list that never settles fails the step. */
function listWatcher(page, { quiet = 500, timeout = 20000 } = {}) {
  let inflight = 0;
  let last = Date.now();
  const isList = (r) => r.method() === 'GET' && new URL(r.url()).pathname === '/api/v1/defects';
  page.on('request', (r) => { if (isList(r)) { inflight += 1; last = Date.now(); } });
  const done = (r) => { if (isList(r)) { inflight -= 1; last = Date.now(); } };
  page.on('requestfinished', done);
  page.on('requestfailed', done);
  return async function settled() {
    const start = Date.now();
    last = Math.max(last, start);
    while (inflight > 0 || Date.now() - last < quiet) {
      if (Date.now() - start > timeout) throw new Error(`defect list did not settle within ${timeout} ms (${inflight} in flight)`);
      await page.waitForTimeout(50);
    }
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  };
}

module.exports = { BASE, db, check, summary, device, login, signOut, api, newInspection, cutWrites, restoreWrites, enterValue, queue, reconnect, listWatcher };
