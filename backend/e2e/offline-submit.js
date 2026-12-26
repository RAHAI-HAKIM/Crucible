// Offline submission (investigation authorized 24 Dec 2026, before NF5 stage 2b-5): a report confirmed while the
// browser is already offline must be in the offline queue at once, survive closing the tab, and be sent exactly once.
//   O1  routine defect report, browser offline: queued at once; tab closed and reopened (writes still cut): kept;
//       reconnect: one defect, one DEFECT_REPORTED audit, shiftOrigin MANUAL kept
//   O2  inspection result, browser offline: queued at once with its owner; tab closed and reopened (writes still cut):
//       kept; reconnect: one result, one RESULT_RECORDED audit, the queued idempotency key
// Run: POSTGRES_DB=crucible_browser node offline-submit.js [O1|O2]
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const L = require('./lib');
const { check } = L;

const RUN = Date.now().toString(36).slice(-4).toUpperCase();
const OUT = process.env.E2E_OUT || path.resolve(__dirname, '..', 'reports', 'offline-submit');
fs.mkdirSync(OUT, { recursive: true });
const only = process.argv[2];
const info = (...a) => console.log('  info', ...a);
const part = async (name, fn) => {
  if (only && !name.startsWith(only)) return;
  console.log(`\n## ${name}`);
  try { await fn(); } catch (e) { check(`${name}: ran to the end`, false, e.message.split('\n')[0]); }
};

const FE = process.env.CRUCIBLE_FRONTEND_DIR || '/mnt/project-files/crucible/frontend';
const LOC = Object.fromEntries(['en', 'fr', 'ar'].map((l) => [l, fs.readFileSync(path.join(FE, 'src/i18n/locales', `${l}.ts`), 'utf8')]));
const tr = (l, k) => {
  const m = LOC[l].match(new RegExp(`\\b${k}: (['"])(.*?)\\1`));
  if (!m) throw new Error(`no ${l} ${k}`);
  return m[2];
};
const stem = (s) => s.split('{')[0].trim(); // the text before the first placeholder

async function device(locale = 'en', opts = {}) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ locale, viewport: { width: 1280, height: 900 }, timezoneId: 'Africa/Algiers', ...opts });
  await ctx.addInitScript((l) => { if (!localStorage.getItem('crucible.locale')) localStorage.setItem('crucible.locale', JSON.stringify(l)); }, locale);
  const page = await ctx.newPage();
  const lookups = []; const posts = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.pathname.endsWith('/defects/shift-at')) lookups.push({ line: u.searchParams.get('line'), at: u.searchParams.get('at'), t: Date.now() });
    if (r.method() === 'POST' && /\/api\/v1\/defects\/?$/.test(u.pathname)) posts.push(r.postData());
  });
  return { browser, ctx, page, lookups, posts };
}
async function login(p, workId) {
  await p.goto(`${L.BASE}/accounts/login/`);
  await p.fill('input[name=work_id]', workId);
  await p.fill('input[name=password]', 'demo-password-2026');
  await Promise.all([p.waitForLoadState('networkidle'), p.click('button[type=submit], input[type=submit]')]);
  await p.waitForTimeout(800);
}
const go = async (p, url) => { await p.goto(L.BASE + url); await p.waitForLoadState('networkidle'); await p.waitForTimeout(600); };
const sel = (p) => p.locator('main select');
const values = (p) => p.evaluate(() => [...document.querySelectorAll('main select')].slice(0, 4).map((s) => s.value));
const timeInput = (p) => p.locator('main input[type=datetime-local]');
const shiftHelp = (p) => p.locator('main [data-shift-help]').innerText().catch(() => '');
const tag = (p, o) => p.locator(`main .origin[data-origin=${o}]`).count();
/** A local datetime-local value for yesterday at hh:mm, computed in the browser's zone (the site's). */
const yesterdayAt = (p, hh, mm = 0) => p.evaluate(([h, m]) => { const d = new Date(Date.now() - 86400e3); d.setHours(h, m, 0, 0); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }, [hh, mm]);
const KEY = (id) => `crucible.defects.lastSelection.${id}`;
const forget = (p, id) => p.evaluate((k) => localStorage.removeItem(k), KEY(id));
const options = (p, n) => p.evaluate((i) => [...document.querySelectorAll('main select')[i].querySelectorAll('option')].filter((o) => o.value && !o.hasAttribute('data-other-site')).map((o) => o.value), n);
const extra = (p) => p.evaluate(() => { const o = document.querySelectorAll('main select')[2].querySelector('option[data-other-site]'); return o ? { value: o.value, disabled: o.disabled } : null; });
const fieldText = (p, n) => p.evaluate((i) => { const s = document.querySelectorAll('main select')[i]; let f = s.parentElement; while (f && !f.querySelector('label')) f = f.parentElement; return f.innerText.replace(/\s+/g, ' '); }, n);
const queueLen = (p) => p.evaluate(() => { try { return (JSON.parse(localStorage.getItem('crucible.syncQueue.v2')) ?? []).length; } catch { return -1; } });
const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

const RUNID = Date.now().toString(36).slice(-5);
const waitQueued = async (p, match, ms = 3000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const q = await L.queue(p).catch(() => []);
    const it = q.find((x) => JSON.stringify(x).includes(match));
    if (it) return { item: it, after: Date.now() - t0 };
    await p.waitForTimeout(100);
  }
  return { item: null, after: ms };
};

(async () => {
  const setup = await device(); const sp = setup.page;
  await login(sp, 'QI-0417');
  const cat = (await L.api(sp, 'GET', '/defects/catalogue')).json;
  await setup.browser.close();

  await part('O1 routine defect report confirmed while the browser is offline', async () => {
    const d = await device(); const p = d.page;
    await login(p, 'QI-0417'); await go(p, '/defects/new');
    await d.ctx.setOffline(true); await p.waitForTimeout(400);
    const text = `offline submit ${RUNID}`;
    const line = cat.lines.find((l) => (cat.stations[l.id] ?? []).length > 0);
    await timeInput(p).fill(await yesterdayAt(p, 8)); await sel(p).nth(0).selectOption(line.id); await p.waitForTimeout(500);
    await sel(p).nth(1).selectOption(cat.stations[line.id][0]); await sel(p).nth(2).selectOption(cat.shifts[1].id); await sel(p).nth(3).selectOption({ index: 2 });
    await p.locator('main textarea').fill(text);
    await p.getByRole('button', { name: /Review and queue/ }).click(); await p.locator('dialog[open]').waitFor();
    await p.getByRole('button', { name: /Queue report/ }).click();
    const { item, after } = await waitQueued(p, text);
    check('O1 the report is in the offline queue within 3 s, while still offline', !!item, item ? `${after} ms` : 'not queued after 3 s');
    check('O1 the queued payload keeps shiftOrigin MANUAL and has an owner', !!item && item.payload?.shiftOrigin === 'MANUAL' && !!item.owner?.userId, item ? JSON.stringify({ o: item.payload?.shiftOrigin, owner: !!item.owner }) : '');
    await p.waitForTimeout(800);
    const head = (await p.locator('header').first().innerText()).replace(/\s+/g, ' ');
    check('O1 the header shows the report as pending on this device (Offline · 1)', /Offline 1\b/.test(head), head.slice(0, 120));
    await p.getByText(tr('en', 'queuedTitle')).first().waitFor({ timeout: 5000 }).catch(() => {});
    check('O1 the confirmation page says the report is queued', (await p.getByText(tr('en', 'queuedTitle')).count()) > 0 && p.url().includes('queued=1'), p.url());
    await p.screenshot({ path: path.join(OUT, 'o1-after-queue.png') });
    // close the tab while offline; reopen with the network back but every write still failing (nothing can be sent)
    await p.close();
    await d.ctx.route(/\/api\/v1\/(inspections\/[^/]+\/results|defects)$/, (r) => (r.request().method() === 'GET' ? r.continue() : r.abort('internetdisconnected')));
    await d.ctx.setOffline(false);
    const p2 = await d.ctx.newPage();
    const posts = []; p2.on('request', (r) => { if (r.method() === 'POST' && /\/api\/v1\/defects$/.test(new URL(r.url()).pathname)) posts.push(r.postData()); });
    await go(p2, '/defects'); await p2.waitForTimeout(1000);
    const kept = (await L.queue(p2)).filter((x) => JSON.stringify(x).includes(text));
    check('O1 after closing and reopening the tab, the report is still queued', kept.length === 1, `${kept.length} queued`);
    check('O1 nothing reached the server yet', L.db('defects_by_text', { text }).refs.length === 0);
    // the connection returns
    await d.ctx.unrouteAll({ behavior: 'ignoreErrors' });
    await L.reconnect(p2); await p2.waitForTimeout(2500);
    const db = L.db('defects_by_text', { text });
    const q2 = (await L.queue(p2)).filter((x) => JSON.stringify(x).includes(text));
    check('O1 after reconnecting: exactly one defect and one DEFECT_REPORTED audit, shiftOrigin MANUAL', db.refs.length === 1 && db.audits === 1 && db.origins[0] === 'MANUAL', JSON.stringify(db));
    check('O1 the queue item is marked synced (not sent again)', q2.length <= 1 && (q2.length === 0 || q2[0].status === 'synced'), JSON.stringify(q2.map((x) => x.status)));
    check('O1 the replay sent one request body (any retry reused it, so no duplicate)', posts.length >= 1 && new Set(posts).size === 1, `${posts.length} POST(s) seen`);
    await d.browser.close();
  });

  await part('O2 inspection result entered while the browser is offline', async () => {
    const d = await device(); const p = d.page;
    await login(p, 'QI-0417');
    const me = (await L.api(p, 'GET', '/auth/me')).json;
    const ins = await L.newInspection(p, `LOT-OFF-${RUNID}`);
    await p.goto(`${L.BASE}/inspections/${ins.ref}/execute?unit=1`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(600);
    await d.ctx.setOffline(true); await p.waitForTimeout(400);
    const input = p.locator('main input').first();
    await input.fill('20.01'); await input.press('Enter');
    const { item, after } = await waitQueued(p, ins.ref);
    check('O2 the result is in the offline queue within 3 s, while still offline', !!item, item ? `${after} ms` : 'not queued after 3 s');
    check('O2 the queued item: kind inspection.result, this inspection, value 20.01, owner = this user with a token, idempotency id', !!item && item.kind === 'inspection.result' && item.payload?.inspectionId === ins.ref && String(item.payload?.payload?.value) === '20.01' && item.owner?.userId === me.id && !!item.owner?.token && !!item.id,
      item ? JSON.stringify({ kind: item.kind, ref: item.payload?.inspectionId, value: item.payload?.payload?.value, owner: item.owner?.userId === me.id, token: !!item.owner?.token }) : '');
    // close the tab while offline; reopen with the network back but every write still failing
    await p.close();
    await d.ctx.route(/\/api\/v1\/(inspections\/[^/]+\/results|defects)$/, (r) => (r.request().method() === 'GET' ? r.continue() : r.abort('internetdisconnected')));
    await d.ctx.setOffline(false);
    const p2 = await d.ctx.newPage();
    const puts = []; p2.on('request', (r) => { if (r.method() === 'PUT' && r.url().includes(`/inspections/${ins.ref}/results`)) puts.push({ body: r.postData(), key: r.headers()['idempotency-key'] }); });
    await go(p2, '/inspections'); await p2.waitForTimeout(1000);
    const kept = (await L.queue(p2)).filter((x) => x.payload?.inspectionId === ins.ref);
    check('O2 after closing and reopening the tab, the result is still queued', kept.length === 1 && kept[0].status !== 'synced', JSON.stringify(kept.map((x) => x.status)));
    check('O2 nothing reached the server yet', L.db('results', { ref: ins.ref }).length === 0);
    await d.ctx.unrouteAll({ behavior: 'ignoreErrors' });
    await L.reconnect(p2); await p2.waitForTimeout(2500);
    const rows = L.db('results', { ref: ins.ref }); const audits = L.db('result_audits', { ref: ins.ref });
    const q2 = (await L.queue(p2)).filter((x) => x.payload?.inspectionId === ins.ref);
    check('O2 after reconnecting: exactly one result, recorded by this user, and one RESULT_RECORDED audit', rows.length === 1 && rows[0].by === 'QI-0417' && audits === 1, `${JSON.stringify(rows)} audits ${audits}`);
    check('O2 the queue item is synced; every request used the queued idempotency key and body', q2.length === 1 && q2[0].status === 'synced' && puts.length >= 1 && puts.every((x) => x.key === item?.id && x.body === puts[0].body), `${q2.map((x) => x.status)} · ${puts.length} PUT(s)`);
    await d.browser.close();
  });

  L.summary();
})();
