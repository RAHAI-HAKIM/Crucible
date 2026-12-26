// Stage 6.2.1: session lifecycle of the offline queue (decision 30): an expired session while the app still holds
// the earlier /auth/me data, a replay in flight when the user signs out, and a failed logout.
// A = QI-0417 (inspector), B = PS-0233 (supervisor, same site).
const L = require('./lib');
const { check } = L;
const A = 'QI-0417', B = 'PS-0233';
const RUN = Date.now().toString(36).slice(-4).toUpperCase();
const lot = (n) => `LOT-LC-${RUN}-${n}`;
const byWho = (rows) => rows.map((r) => r.by).join(',');
const only = process.argv[2];
const scenario = async (name, fn) => {
  if (only && !name.startsWith(only)) return;
  console.log(`\n## ${name}`);
  try { await fn(); } catch (e) { check(`${name}: ran to the end`, false, e.message.split('\n')[0]); }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A signs in and captures one result while writes fail; returns the queued item. */
async function queuedItem(p, n, keepCut = false) {
  await L.login(p, A);
  const ins = await L.newInspection(p, lot(n));
  await L.cutWrites(p);
  await L.enterValue(p, ins.ref, `20.${n}`);
  const [item] = await L.queue(p);
  if (!keepCut) await L.restoreWrites(p);
  return { ins, item };
}
async function openAccountMenu(p) {
  if (!(await p.locator('.menu.acct').isVisible().catch(() => false))) await p.locator('button.user').first().click();
  await p.locator('.menu.acct').waitFor({ timeout: 5000 });
}
const signOutButton = (p) => p.locator('.menu.acct button', { hasText: /Sign out|Se déconnecter|تسجيل الخروج/ });
const status = async (p, id) => (await L.queue(p)).find((i) => i.id === id)?.status;
const sessionDialog = (p) => p.locator('dialog[open]', { hasText: 'Session expired' });

(async () => {
  await scenario('L1 expired session while the earlier /auth/me data is still held', async () => {
    const d = await L.device(); const p = d.page;
    const { ins, item } = await queuedItem(p, 1, true); // writes stay cut, so the item is still pending
    await p.goto(`${L.BASE}/dashboard`); await p.waitForLoadState('networkidle');
    check('L1 the item is pending before the session ends', (await status(p, item.id)) === 'queued');
    // the server ends A's session; the page keeps A's /auth/me data in its cache
    L.db('kill_sessions', { workId: A });
    const me401 = p.waitForResponse((r) => r.url().endsWith('/api/v1/auth/me') && r.status() === 401, { timeout: 15000 });
    await p.locator('a[href="/defects"]').first().click(); // a client-side navigation: some query gets 401
    await sessionDialog(p).waitFor({ timeout: 10000 });
    await sessionDialog(p).locator('button[aria-label="Close"]').click(); // refetches everything, /auth/me included
    await me401;
    await p.waitForTimeout(500);
    check('L1 /auth/me answered 401 after a good session', true);
    // B signs in in another tab of the same browser (shared cookies)
    const p2 = await d.ctx.newPage();
    await L.login(p2, B); await p2.close();
    await L.restoreWrites(p);
    const before = d.writes.length;
    await L.reconnect(p);
    check('L1 nothing sent after the 401: the queue has no active owner', !d.writes.slice(before).some((w) => w.key === item.id),
      JSON.stringify(d.writes.slice(before).map((w) => w.path)));
    check('L1 no owner refusal needed on the server', L.db('refusals', { keys: [item.id] }).length === 0, JSON.stringify(L.db('refusals', { keys: [item.id] })));
    check('L1 nothing written', L.db('results', { ref: ins.ref }).length === 0);
    // the tab picks up the new session (B) when the dialog is closed: only B's items are active
    const meB = p.waitForResponse((r) => r.url().endsWith('/api/v1/auth/me') && r.status() === 200, { timeout: 15000 });
    if (await sessionDialog(p).isVisible().catch(() => false)) await sessionDialog(p).locator('button[aria-label="Close"]').click();
    else await p.reload();
    await meB; await p.waitForTimeout(800);
    await L.reconnect(p);
    check('L1 B active: A\'s item still not sent', !d.writes.slice(before).some((w) => w.key === item.id) && L.db('results', { ref: ins.ref }).length === 0);
    await p.goto(`${L.BASE}/inspections/sync`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(600);
    const text = await p.locator('main').innerText();
    check('L1 B sees only the aggregate count', /1 item\(s\) captured in another session/.test(text) && !text.includes(ins.ref));
    await L.signOut(p); await L.login(p, A); await L.reconnect(p);
    check('L1 A signs in again: A\'s item sent once, recorded by A', byWho(L.db('results', { ref: ins.ref })) === A && L.db('keys', { keys: [item.id] }).length === 1);
    check('L1 the item is synced', (await status(p, item.id)) === 'synced');
    await d.browser.close();
  });

  await scenario('L2 replay in flight when Sign out is clicked (request not yet at the server)', async () => {
    const d = await L.device(); const p = d.page;
    const { ins, item } = await queuedItem(p, 2);
    const t = {};
    let release; const released = new Promise((r) => { release = r; });
    let held; const arrived = new Promise((r) => { held = r; });
    await p.route(/\/results$/, async (r) => {
      if (r.request().method() !== 'PUT') return r.continue();
      held(); await released;
      t.putSent = Date.now();
      await r.continue().catch((e) => { t.putError = e.message.split('\n')[0]; });
    });
    p.on('requestfinished', (r) => { if (r.url().endsWith('/results') && r.method() === 'PUT') t.putDone = Date.now(); });
    p.on('request', (r) => { if (r.url().endsWith('/auth/logout')) t.logoutSent = Date.now(); });
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    await arrived;
    await openAccountMenu(p);
    const url = p.waitForURL(/accounts\/login/, { timeout: 20000 });
    await signOutButton(p).click();
    await sleep(1500);
    release();
    await url;
    check('L2 the replay was sent before the logout (Sign out waited for it)', t.putSent && t.logoutSent && t.putDone && t.putDone <= t.logoutSent, JSON.stringify({ put: t.putSent && t.putSent % 100000, done: t.putDone && t.putDone % 100000, logout: t.logoutSent && t.logoutSent % 100000, err: t.putError }));
    check('L2 committed once, recorded by A', byWho(L.db('results', { ref: ins.ref })) === A && L.db('keys', { keys: [item.id] }).length === 1);
    check('L2 the item shows as synced on the device', (await status(p, item.id)) === 'synced', await status(p, item.id));
    check('L2 the server session of that sign-in ended', (await (await fetch(`${L.BASE}/api/v1/auth/me`, { headers: { Cookie: (await d.ctx.cookies()).map((c) => `${c.name}=${c.value}`).join('; ') } })).status) === 401);
    await L.login(p, A); await L.reconnect(p);
    check('L2 A signs in again: still exactly one effect', L.db('results', { ref: ins.ref }).length === 1 && L.db('keys', { keys: [item.id] }).length === 1);
    await d.browser.close();
  });

  await scenario('L3 replay committed on the server, response still pending when Sign out ends', async () => {
    const d = await L.device(); const p = d.page;
    const { ins, item } = await queuedItem(p, 3);
    let committed; const done = new Promise((r) => { committed = r; });
    await p.route(/\/results$/, async (r) => {
      if (r.request().method() !== 'PUT') return r.continue();
      const resp = await r.fetch(); committed();
      await sleep(9000); // longer than Sign out waits
      await r.fulfill({ response: resp }).catch(() => {});
    });
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    await done;
    const t0 = Date.now();
    await openAccountMenu(p);
    await Promise.all([p.waitForURL(/accounts\/login/, { timeout: 20000 }), signOutButton(p).click()]);
    const waited = Date.now() - t0;
    check('L3 Sign out waited, then went on without the response', waited >= 4000 && waited < 9000, `${waited} ms`);
    check('L3 the server committed once, as A', byWho(L.db('results', { ref: ins.ref })) === A);
    check('L3 the item is not shown as synced (no response came)', (await status(p, item.id)) !== 'synced', await status(p, item.id));
    await L.login(p, A); await L.reconnect(p);
    check('L3 A again: the resend is answered from the idempotency record; synced', (await status(p, item.id)) === 'synced');
    check('L3 still exactly one effect', L.db('results', { ref: ins.ref }).length === 1 && L.db('keys', { keys: [item.id] }).length === 1);
    await d.browser.close();
  });

  for (const [name, how] of [['L4 logout fails: offline', 'offline'], ['L5 logout fails: server error', 'error']]) {
    await scenario(name, async () => {
      const d = await L.device(); const p = d.page;
      const { ins, item } = await queuedItem(p, how === 'offline' ? 4 : 5);
      await L.cutWrites(p); // keep the item pending while signing out
      await p.route(/\/auth\/logout$/, (r) => (how === 'offline' ? r.abort('internetdisconnected') : r.fulfill({ status: 500, contentType: 'application/json', body: '{"code":"server_error","detail":"x"}' })));
      await openAccountMenu(p);
      const navs = []; p.on('framenavigated', (f) => { if (f === p.mainFrame()) navs.push(f.url()); });
      await signOutButton(p).click();
      await p.waitForTimeout(2000);
      check(`${name}: the app stays on the page (no move to the login page)`, navs.length === 0, JSON.stringify(navs));
      const toast = await p.locator('.toast').allInnerTexts().catch(() => []);
      check(`${name}: the user is told they are still signed in`, toast.some((x) => /Not signed out/.test(x) && /still signed in/.test(x)), JSON.stringify(toast));
      check(`${name}: the server session is still active`, (await L.api(p, 'GET', '/auth/me')).status === 200);
      check(`${name}: the pending item is kept`, (await status(p, item.id)) === 'queued');
      await p.unrouteAll({ behavior: 'ignoreErrors' }); await L.reconnect(p);
      check(`${name}: still signed in, the owner's item syncs again`, (await status(p, item.id)) === 'synced' && byWho(L.db('results', { ref: ins.ref })) === A);
      await d.browser.close();
    });
  }

  await scenario('L6 logout when the session already expired', async () => {
    const d = await L.device(); const p = d.page;
    const { ins, item } = await queuedItem(p, 6);
    L.db('kill_sessions', { workId: A });
    let logoutStatus;
    p.on('response', (r) => { if (r.url().endsWith('/auth/logout')) logoutStatus = r.status(); });
    await openAccountMenu(p);
    await Promise.all([p.waitForURL(/accounts\/login/, { timeout: 15000 }), signOutButton(p).click()]);
    check('L6 logout answered 401 (no server session left) and the login page opens', logoutStatus === 401, String(logoutStatus));
    check('L6 the pending item is kept', (await status(p, item.id)) === 'queued');
    check('L6 nothing written', L.db('results', { ref: ins.ref }).length === 0);
    await L.login(p, A); await L.reconnect(p);
    check('L6 A again: sent once, recorded by A', byWho(L.db('results', { ref: ins.ref })) === A && (await status(p, item.id)) === 'synced');
    await d.browser.close();
  });

  L.summary();
})();
