// Stage 6.2.2 final lifecycle verification, V1 to V3 in the browser (V4 is backend: core/tests/test_session_middleware.py).
// A = QI-0417 (inspector, Oran). B = PS-0233 (supervisor, Oran: may write results, so only the owner rule stops B)
// in V1 and V2; B = QM-2001 (quality manager, Alger: another site) in V3, so any of A's data on B's screen shows.
const L = require('./lib');
const { check } = L;
const A = 'QI-0417';
const RUN = Date.now().toString(36).slice(-4).toUpperCase();
const lot = (n) => `LOT-FV-${RUN}-${n}`;
const byWho = (rows) => rows.map((r) => r.by).join(',');
const only = process.argv[2];
const scenario = async (name, fn) => {
  if (only && !name.startsWith(only)) return;
  console.log(`\n## ${name}`);
  try { await fn(); } catch (e) { check(`${name}: ran to the end`, false, e.message.split('\n')[0]); }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const status = async (p, id) => (await L.queue(p)).find((i) => i.id === id)?.status;
const rawStatus = (p, id) => p.evaluate((k) => (JSON.parse(localStorage.getItem('crucible.syncQueue.v2') || '[]').find((i) => i.id === k) || {}).status, id);
async function openAccountMenu(p) {
  if (!(await p.locator('.menu.acct').isVisible().catch(() => false))) await p.locator('button.user').first().click();
  await p.locator('.menu.acct').waitFor({ timeout: 5000 });
}
const signOutButton = (p) => p.locator('.menu.acct button', { hasText: /Sign out|Se déconnecter|تسجيل الخروج/ });
const sessionDialog = (p) => p.locator('dialog[open]', { hasText: 'Session expired' });

/** A captures `n` results of one inspection while writes fail; returns the inspection and the queued items. */
async function captured(p, k, n = 1) {
  await L.login(p, A);
  const all = [];
  for (let i = 0; i < n; i++) all.push(await L.newInspection(p, lot(`${k}${i}`)));
  await L.cutWrites(p);
  for (const [i, x] of all.entries()) await L.enterValue(p, x.ref, `20.${k}${i}`);
  const items = await L.queue(p);
  return { ins: all[0], all, items };
}
function watchResponses(p) {
  const seen = [];
  p.on('response', (r) => { if (r.request().method() === 'PUT' && r.url().endsWith('/results')) seen.push({ key: r.request().headers()['idempotency-key'], status: r.status(), replayed: r.headers()['idempotent-replayed'] === 'true' }); });
  return seen;
}

(async () => {
  await scenario('V1 timed-out replay, reload, another user, owner again', async () => {
    const d = await L.device(); const p = d.page; const seen = watchResponses(p);
    const { ins, items: [item] } = await captured(p, 1);
    await L.restoreWrites(p);
    let committed; const atServer = new Promise((r) => { committed = r; });
    await p.route(/\/results$/, async (r) => {
      if (r.request().method() !== 'PUT') return r.continue();
      const resp = await r.fetch(); committed(); // the server commits; its answer is held past the 5 s drain
      await sleep(9000);
      await r.fulfill({ response: resp }).catch(() => {});
    });
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    await atServer;
    check('V1 step 2-3: the replay is in flight, the item shows "syncing"', (await rawStatus(p, item.id)) === 'syncing');
    const t0 = Date.now();
    await openAccountMenu(p);
    await Promise.all([p.waitForURL(/accounts\/login/, { timeout: 20000 }), signOutButton(p).click()]);
    check('V1 step 4: Sign out waits about 5 s, then completes', Date.now() - t0 >= 4500, `${Date.now() - t0} ms`);
    check('V1 the device still stores the item as "syncing" after the redirect', (await rawStatus(p, item.id)) === 'syncing', await rawStatus(p, item.id));
    await p.unrouteAll({ behavior: 'ignoreErrors' });
    await p.reload(); await p.waitForLoadState('networkidle'); // step 5
    const before = d.writes.length;
    await L.login(p, 'PS-0233'); await L.reconnect(p); // step 6
    await p.goto(`${L.BASE}/inspections/sync`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(600);
    await L.reconnect(p);
    const text = await p.locator('main').innerText();
    check('V1 step 7: nothing of A sent under B', !d.writes.slice(before).some((w) => w.key === item.id));
    check('V1 step 7: B sees only the aggregate count', /1 item\(s\) captured in another session/.test(text) && !text.includes(ins.ref) && !text.includes('20.1') && !text.includes('Samir'));
    check('V1 step 7: B has no retry or discard for it', (await p.locator('main table').count()) === 0);
    check('V1 B\'s session loaded the item as "queued" (not stuck in "syncing")', (await status(p, item.id)) !== 'syncing', await status(p, item.id));
    await L.signOut(p); await L.login(p, A); await L.reconnect(p); // step 8
    const resend = seen.filter((s) => s.key === item.id);
    check('V1 step 9: resent with its original idempotency key, answered from the stored result', resend.length >= 1 && resend[resend.length - 1].replayed && resend[resend.length - 1].status === 200, JSON.stringify(resend));
    check('V1 step 9: the item is synced', (await status(p, item.id)) === 'synced');
    check('V1 step 10: exactly one committed effect, by A', byWho(L.db('results', { ref: ins.ref })) === A && L.db('keys', { keys: [item.id] }).length === 1);
    check('V1 no owner refusal was ever needed', L.db('refusals', { keys: [item.id] }).length === 0);
    await d.browser.close();
  });

  for (const [name, how, holdMs] of [
    ['V2a first replay answers after the logout failure (server error)', 'error', 9000],
    ['V2b first replay answers before the logout failure (offline)', 'offline', 1500],
  ]) {
    await scenario(name, async () => {
      const d = await L.device(); const p = d.page;
      const { all, items } = await captured(p, how === 'error' ? 2 : 3, 3);
      await L.restoreWrites(p);
      const t = { done: [] };
      let committed; const atServer = new Promise((r) => { committed = r; });
      let first = true;
      await p.route(/\/results$/, async (r) => {
        if (r.request().method() !== 'PUT') return r.continue();
        if (!first) return r.continue();
        first = false;
        const resp = await r.fetch(); committed();
        await sleep(holdMs);
        await r.fulfill({ response: resp }).catch(() => {});
      });
      p.on('requestfinished', (r) => { if (r.method() === 'PUT' && r.url().endsWith('/results')) t.done.push(Date.now()); });
      await p.route(/\/auth\/logout$/, (r) => { t.logout = Date.now(); return how === 'offline' ? r.abort('internetdisconnected') : r.fulfill({ status: 500, contentType: 'application/json', body: '{"code":"server_error","detail":"x"}' }); });
      check(`${name}: A has ${items.length} pending items`, items.length === 3 && items.every((i) => i.status === 'queued'));
      await p.evaluate(() => window.dispatchEvent(new Event('online')));
      await atServer;
      await openAccountMenu(p);
      const navs = []; p.on('framenavigated', (f) => { if (f === p.mainFrame()) navs.push(f.url()); });
      await signOutButton(p).click();
      await p.locator('.toast', { hasText: 'Not signed out' }).waitFor({ timeout: 10000 });
      const toastAt = Date.now();
      const toast = await p.locator('.toast', { hasText: 'Not signed out' }).innerText();
      check(`${name}: stays on the page`, navs.length === 0, JSON.stringify(navs));
      check(`${name}: translated failure message shown`, /still signed in/.test(toast) && /Pending items stay on this device/.test(toast));
      const mid = await L.queue(p);
      check(`${name}: pending items intact right after the failure`, items.every((i) => mid.some((m) => m.id === i.id)), mid.map((m) => m.status).join(','));
      await p.waitForTimeout(holdMs + 2500);
      check(`${name}: order as intended (${holdMs > 5000 ? 'first answer after' : 'first answer before'} the logout failure)`,
        holdMs > 5000 ? t.done[0] > t.logout : t.done[0] < t.logout, JSON.stringify({ firstDone: t.done[0] % 100000, logout: t.logout % 100000, toast: toastAt % 100000 }));
      const end = await L.queue(p);
      check(`${name}: the queue resumed for A: every item synced`, items.every((i) => end.find((e) => e.id === i.id)?.status === 'synced'), end.map((e) => e.status).join(','));
      const rows = all.flatMap((x) => L.db('results', { ref: x.ref }));
      check(`${name}: one committed effect per operation, all by A`, rows.length === 3 && byWho(rows) === `${A},${A},${A}` && L.db('keys', { keys: items.map((i) => i.id) }).length === 3);
      check(`${name}: no item sent under another session (no owner refusal)`, L.db('refusals', { keys: items.map((i) => i.id) }).length === 0);
      check(`${name}: the server session is still A's`, (await L.api(p, 'GET', '/auth/me')).json?.workId === A);
      await d.browser.close();
    });
  }

  await scenario('V3 stale sign-in data and protected UI', async () => {
    const d = await L.device(); const p = d.page;
    const { ins, items: [item] } = await captured(p, 4);
    await p.goto(`${L.BASE}/inspections`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(600); // A's schedule is cached
    await p.goto(`${L.BASE}/dashboard`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(600);
    await L.restoreWrites(p);
    L.db('kill_sessions', { workId: A }); // step 3: the session expires on the server
    await p.locator('a[href="/defects"]').first().click();
    await sessionDialog(p).waitFor({ timeout: 10000 });
    const before = d.writes.length;
    await L.reconnect(p);
    check('V3 step 4-5: after the 401 no queued item starts replaying', !d.writes.slice(before).some((w) => w.key === item.id));
    const shown = await p.locator('header').innerText();
    check('V3 (observed) the header under the dialog still shows A\'s name', /Samir Benali/.test(shown), shown.replace(/\n+/g, ' ').slice(0, 80));
    let blocked = false;
    try { await p.locator('a[href="/inspections"]').first().click({ timeout: 2000 }); } catch (e) { blocked = true; }
    check('V3 step 6: the page under the session dialog cannot be used (modal)', blocked && p.url().endsWith('/defects') || blocked, p.url());
    const forced = await L.api(p, 'POST', '/defects', {});
    check('V3 step 6: a protected action sent anyway is refused by the server (401)', forced.status === 401, String(forced.status));
    // step 7: B (another site) signs in in another tab; this tab then closes the dialog and picks up B's session
    const p2 = await d.ctx.newPage(); await L.login(p2, 'QM-2001'); await p2.close();
    await p.evaluate(() => {
      window.__trace = []; const t0 = performance.now();
      const tick = () => { const b = document.body.innerText; window.__trace.push({ t: Math.round(performance.now() - t0), a: /Samir Benali/.test(b), oran: /Oran/.test(b), url: location.pathname }); if (window.__trace.length < 400) requestAnimationFrame(tick); };
      tick();
    });
    let meAt = null;
    p.on('response', (r) => { if (r.url().endsWith('/api/v1/auth/me') && r.status() === 200 && meAt === null) meAt = Date.now(); });
    const tClose = Date.now();
    // Stage 6.2.3: B's sign-in in the other tab reloads this tab (cross-tab signal); otherwise Close re-checks
    if (await sessionDialog(p).isVisible().catch(() => false)) await sessionDialog(p).locator('button[aria-label="Close"]').click();
    await p.waitForTimeout(2500);
    await p.locator('a[href="/inspections"]').first().click(); // a page A had opened: is A's cached schedule shown?
    await p.waitForTimeout(2500);
    const trace = await p.evaluate(() => window.__trace);
    const meMs = meAt ? meAt - tClose : null;
    const aAfter = trace.filter((x) => x.a);
    const oranOnSchedule = trace.filter((x) => x.oran && x.url === '/inspections');
    const oranAny = trace.filter((x) => x.oran);
    console.log('  info trace after Close: A name until', aAfter.at(-1)?.t, 'ms; "Oran" on screen in', oranAny.length, 'frames, last at', oranAny.at(-1)?.t, 'ms, urls', [...new Set(oranAny.map((x) => x.url))].join(','), '; B /auth/me at', meMs, 'ms');
    check('V3 step 8: A\'s name not on screen once B\'s session is loaded', aAfter.every((x) => x.t <= (meMs ?? 0) + 50), JSON.stringify({ meMs, lastA: aAfter.at(-1)?.t }));
    check('V3 step 8: none of A\'s cached Oran data shown to B on a page A had opened', oranOnSchedule.length === 0, `${oranOnSchedule.length} frames, first at ${oranOnSchedule[0]?.t} ms`);
    const schedule = await p.locator('main').innerText();
    check('V3 B finally sees B\'s own site only', !/Oran/.test(schedule) && !schedule.includes(ins.ref));
    await p.goto(`${L.BASE}/inspections/sync`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(600);
    const sync = await p.locator('main').innerText().catch(() => '');
    check('V3 step 8: A\'s item not sent and not shown to B', !d.writes.slice(before).some((w) => w.key === item.id) && !sync.includes(ins.ref));
    await L.signOut(p); await L.login(p, A); await L.reconnect(p); // step 9
    check('V3 step 9: A again: item sent once, recorded by A', (await status(p, item.id)) === 'synced' && byWho(L.db('results', { ref: ins.ref })) === A && L.db('keys', { keys: [item.id] }).length === 1);
    await d.browser.close();
  });

  await scenario('V3b unsaved draft and cached page data after the dialog is closed under B', async () => {
    const d = await L.device(); const p = d.page;
    await L.login(p, A);
    await p.goto(`${L.BASE}/inspections`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(600); // A's schedule cached
    await p.goto(`${L.BASE}/defects/new`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(600);
    await p.locator('main textarea').first().fill('DRAFT-BY-A unsaved note');
    L.db('kill_sessions', { workId: A });
    await sessionDialog(p).waitFor({ timeout: 75000 }); // the shell refetches held lots every 60 s: that request gets 401
    const p2 = await d.ctx.newPage(); await L.login(p2, 'QM-2001'); await p2.close(); // B (Alger) in another tab
    await sessionDialog(p).locator('button[aria-label="Close"]').click().catch(() => {});
    await p.waitForTimeout(1500);
    const draft = await p.locator('main textarea').first().inputValue().catch(() => '');
    check('V3b A\'s unsaved draft is not left on screen for B', !draft.includes('DRAFT-BY-A'), draft ? `still in the form under ${(await L.api(p, 'GET', '/auth/me')).json?.workId}'s session` : 'gone');
    check('V3b the tab shows only B\'s signed-in state', !/Samir/.test(await p.locator('header').innerText()) && (await L.api(p, 'GET', '/auth/me')).json?.workId === 'QM-2001' && !(await sessionDialog(p).isVisible()));
    await p.evaluate(() => { window.__t = []; const t0 = performance.now(); const tick = () => { const m = document.querySelector('main')?.innerText || ''; window.__t.push({ t: Math.round(performance.now() - t0), oran: /LOT-24-|LOT-E2E|LOT-LC|LOT-FV|LOT-RG|LOT-F5/.test(m) }); if (window.__t.length < 300) requestAnimationFrame(tick); }; tick(); });
    await p.locator('a[href="/inspections"]').first().click(); await p.waitForTimeout(2500);
    const flash = (await p.evaluate(() => window.__t)).filter((x) => x.oran);
    check('V3b A\'s cached data (Oran lots) is never rendered for B', flash.length === 0, `${flash.length} frames, last at ${flash.at(-1)?.t} ms`);
    await d.browser.close();
  });

  await scenario('V3c another tab signs A out and B in; this tab made no request meanwhile (no 401 here)', async () => {
    const d = await L.device(); const p = d.page;
    const { ins, items: [item] } = await captured(p, 5);
    await p.goto(`${L.BASE}/defects/new`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(600);
    await p.locator('main textarea').first().fill('DRAFT-BY-A two tabs');
    const reloads = []; p.on('framenavigated', (f) => { if (f === p.mainFrame()) reloads.push(new URL(f.url()).pathname); });
    const p2 = await d.ctx.newPage();
    await p2.route(/\/api\/v1\/(inspections\/[^/]+\/results|defects)$/, (r) => (r.request().method() === 'GET' ? r.continue() : r.abort('internetdisconnected'))); // tab 2 sends nothing either
    await p2.goto(`${L.BASE}/dashboard`); await p2.waitForLoadState('networkidle');
    await L.signOut(p2); await L.login(p2, 'PS-0233'); await p2.close();
    await L.restoreWrites(p);
    const before = d.writes.length; await L.reconnect(p); await p.waitForTimeout(800);
    const sent = d.writes.slice(before).filter((w) => w.key === item.id).length;
    check('V3c the storage signal reloaded this tab', reloads.length >= 1, JSON.stringify(reloads));
    check('V3c this tab does not send A\'s item under B\'s session', sent === 0, `${sent} sent; server refusals ${JSON.stringify(L.db('refusals', { keys: [item.id] }).map((r) => `${r.actor}:${r.reason}`))}`);
    check('V3c nothing written under B (backend owner check)', L.db('results', { ref: ins.ref }).length === 0, JSON.stringify(L.db('results', { ref: ins.ref })));
    check('V3c this tab stops showing A as signed in', !/Samir/.test(await p.locator('header').innerText()));
    check('V3c A\'s draft is not left for B', !(await p.locator('main textarea').first().inputValue().catch(() => '')).includes('DRAFT-BY-A'));
    check('V3c this tab now runs as B (permissions from B\'s fresh /auth/me)', (await L.api(p, 'GET', '/auth/me')).json?.workId === 'PS-0233' && !/Samir/.test(await p.locator('body').innerText()));
    await p.goto(`${L.BASE}/inspections/sync`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(600);
    const sync = await p.locator('main').innerText();
    check('V3c B sees only the count of A\'s item', /1 item\(s\) captured in another session/.test(sync) && !sync.includes(ins.ref));
    await L.signOut(p); await L.login(p, A); await L.reconnect(p);
    check('V3c A signs in later: own item sent once, recorded by A', (await status(p, item.id)) === 'synced' && byWho(L.db('results', { ref: ins.ref })) === A && L.db('keys', { keys: [item.id] }).length === 1);
    await d.browser.close();
  });

  // ---- Stage 6.2.3 additional cases ----
  const navCounter = (p) => { const n = []; p.on('framenavigated', (f) => { if (f === p.mainFrame()) n.push(Date.now()); }); return n; };
  const draftOf = async (p) => p.locator('main textarea').first().inputValue().catch(() => '');
  const openReport = async (p, text) => { await p.goto(`${L.BASE}/defects/new`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(600); await p.locator('main textarea').first().fill(text); };

  await scenario('V3d frozen tab misses the signal: the dialog check still detects B', async () => {
    const d = await L.device(); const p = d.page;
    // this tab never hears storage events (as a suspended or frozen tab may not)
    await p.addInitScript(() => { const add = window.addEventListener.bind(window); window.addEventListener = (t, ...r) => (t === 'storage' ? undefined : add(t, ...r)); });
    await L.login(p, A); await openReport(p, 'DRAFT-BY-A frozen');
    L.db('kill_sessions', { workId: A });
    await sessionDialog(p).waitFor({ timeout: 75000 });
    const p2 = await d.ctx.newPage(); await L.login(p2, 'QM-2001'); await p2.close();
    const navs = navCounter(p);
    check('V3d no reload from the missed signal', navs.length === 0 && (await draftOf(p)).includes('DRAFT-BY-A'));
    await sessionDialog(p).locator('button[aria-label="Close"]').click();
    await p.waitForTimeout(2500);
    check('V3d Close checks /auth/me, sees B, reloads', navs.length >= 1, `${navs.length} navigations`);
    check('V3d A\'s draft is gone and only B is shown', !(await draftOf(p)).includes('DRAFT-BY-A') && !/Samir/.test(await p.locator('body').innerText()));
    await d.browser.close();
  });

  await scenario('V3e same user signs in again: no reload, input kept', async () => {
    const d = await L.device(); const p = d.page;
    const { ins, items: [item] } = await captured(p, 6);
    await openReport(p, 'DRAFT-BY-A same user');
    L.db('kill_sessions', { workId: A });
    await sessionDialog(p).waitFor({ timeout: 75000 });
    const navs = navCounter(p);
    const p2 = await d.ctx.newPage(); await L.login(p2, A); await p2.close(); // A again, in another tab
    await p.waitForTimeout(1500);
    check('V3e no reload when the same user signs in elsewhere', navs.length === 0);
    await L.restoreWrites(p);
    await sessionDialog(p).locator('button[aria-label="Close"]').click();
    await p.waitForTimeout(2000);
    check('V3e Close restores in place: dialog closed, no reload, draft kept', navs.length === 0 && !(await sessionDialog(p).isVisible()) && (await draftOf(p)).includes('DRAFT-BY-A'));
    await L.reconnect(p);
    check('V3e the queue resumes for A: item sent once, by A', (await status(p, item.id)) === 'synced' && byWho(L.db('results', { ref: ins.ref })) === A);
    await d.browser.close();
  });

  await scenario('V3f sign out in one tab clears the old user in the others', async () => {
    const d = await L.device(); const p = d.page;
    const { ins, items: [item] } = await captured(p, 7); // writes stay cut in this tab
    await openReport(p, 'DRAFT-BY-A sign-out');
    const navs = navCounter(p);
    const p2 = await d.ctx.newPage();
    await p2.route(/\/api\/v1\/(inspections\/[^/]+\/results|defects)$/, (r) => (r.request().method() === 'GET' ? r.continue() : r.abort('internetdisconnected')));
    await p2.goto(`${L.BASE}/dashboard`); await p2.waitForLoadState('networkidle');
    await L.signOut(p2);
    await p.waitForTimeout(2500);
    check('V3f the other tab reloaded', navs.length >= 1, `${navs.length}`);
    check('V3f A\'s draft and name are gone there', !(await draftOf(p)).includes('DRAFT-BY-A') && !/Samir/.test(await p.locator('body').innerText()));
    check('V3f A\'s queued item is kept on the device and nothing was written', (await status(p, item.id)) === 'queued' && L.db('results', { ref: ins.ref }).length === 0);
    await p2.close(); await d.browser.close();
  });

  await scenario('V3g storage events close together: no reload loop', async () => {
    const d = await L.device(); const p = d.page;
    await L.login(p, A); await p.goto(`${L.BASE}/dashboard`); await p.waitForLoadState('networkidle');
    const me = (await L.api(p, 'GET', '/auth/me')).json.id;
    const navs = navCounter(p);
    const p2 = await d.ctx.newPage(); await p2.goto(`${L.BASE}/dashboard`); await p2.waitForLoadState('networkidle');
    await p2.evaluate((id) => { for (const v of ['', 'someone-else', id, '', id]) localStorage.setItem('crucible.activeUser', v); }, me);
    await p.waitForTimeout(6000);
    const after = navs.length;
    await p.waitForTimeout(4000);
    check('V3g the tab settled (no further reloads in the next 4 s)', navs.length === after, `${after} then ${navs.length}`);
    check('V3g at most one reload per burst', after <= 2, `${after}`);
    check('V3g the tab shows the real session user (A) afterwards', /Samir/.test(await p.locator('header').innerText()) && (await p.evaluate(() => localStorage.getItem('crucible.activeUser'))) === me);
    await d.browser.close();
  });

  await scenario('V3h logout fails in one tab: the others are not told', async () => {
    const d = await L.device(); const p = d.page;
    await L.login(p, A); await openReport(p, 'DRAFT-BY-A failed logout');
    const navs = navCounter(p);
    const p2 = await d.ctx.newPage(); await p2.goto(`${L.BASE}/dashboard`); await p2.waitForLoadState('networkidle');
    await p2.route(/\/auth\/logout$/, (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"code":"server_error","detail":"x"}' }));
    await openAccountMenu(p2); await signOutButton(p2).click();
    await p2.locator('.toast', { hasText: 'Not signed out' }).waitFor({ timeout: 10000 });
    await p.waitForTimeout(1500);
    check('V3h the other tab did not reload and keeps the draft', navs.length === 0 && (await draftOf(p)).includes('DRAFT-BY-A'));
    check('V3h the published user is unchanged', (await p.evaluate(() => localStorage.getItem('crucible.activeUser'))) === (await L.api(p, 'GET', '/auth/me')).json?.id);
    await d.browser.close();
  });

  L.summary();
})();
