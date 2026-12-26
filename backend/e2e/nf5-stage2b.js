// NF5 stage 2b-2 (plan revision 2, approved 24 Dec 2026): site-aware shift options in the routine report form.
//   SB1  single-site reporter: unchanged; the site's shifts are offered before a line is chosen
//   SB2  multi-site reporter: the shifts offered are those of the chosen line's site; lines grouped by site
//   SB3  multi-site reporter with no line: the shift field is disabled ("Choose a line first"), no lookup
//   SB4  shiftOrigin (stage 2b-4, Q6): untouched time default -> DEFAULT; another shift chosen -> MANUAL; the
//        default chosen again after another -> MANUAL; the remembered hint chosen -> MANUAL (POST body and audit)
//   SB7  offline queue: the queued and replayed request keeps its shiftOrigin (MANUAL chosen offline, DEFAULT time
//        default; both queued on a lost write and replayed)
//   SB13 inspection-linked report: no shiftOrigin sent; audit reported_origin null
//   SB14 inspection-linked report refused with a mismatch (stage 2b-5, Q7): callout to reopen or refresh, nothing
//        substituted, en/fr/ar
//   SB16 server refusals the form explains (stage 2b-5, Q8): lineNotAvailable (+ catalogue refetch), stationNotForLine,
//        lotNotFound, shiftNotForLine, the generic "not accepted" (never "Required"), submitRefused for a field the
//        form does not show; en/fr/ar
//   SB5  no covering shift (stage 2b-3): nothing selected, "No shift covers this time", Review refused
//   SB6  several covering shifts (stage 2b-3): nothing selected, "Several shifts cover this time", Review refused
//   SB9  a foreign answer (siteId not the line's, or shiftId not among candidates): not applied, unverified
//   SB10 a cross-site shift chosen by hand: kept as a disabled option, Review refused online and offline,
//        no POST, no offline queue entry
//   SB11 a time default of the previous line's site (correction, 24 Dec 2026): explained while the new lookup runs,
//        replaced by a valid answer (Review then opens), cleared with a message when no single shift or the lookup
//        fails; Review refused meanwhile, no POST
//   SB12 remembered selection: a remembered shift of another site than the remembered line's is dropped
//   (the cross-site message itself, in en/fr/ar, and its clearing are in nf5-stage1.js T16)
// Run: POSTGRES_DB=crucible_browser node nf5-stage2b.js [SB1|SB2|...]
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const L = require('./lib');
const { check } = L;

const RUN = Date.now().toString(36).slice(-4).toUpperCase();
const OUT = process.env.E2E_OUT || path.resolve(__dirname, '..', 'reports', 'nf5-stage2b');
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

(async () => {
  const setup = await device(); const sp = setup.page;
  await login(sp, 'QI-0417');
  const me = (await L.api(sp, 'GET', '/auth/me')).json;
  const cat = (await L.api(sp, 'GET', '/defects/catalogue')).json;
  await setup.browser.close();
  const multi = (fn) => async () => {
    const old = L.db('set_sites', { workId: 'QI-0417', sites: ['DZ-ORN', 'DZ-ALG'] });
    try { await fn(); } finally { L.db('set_sites', { workId: 'QI-0417', sites: old.sites, default: old.default }); }
  };
  const open = async (lang = 'en', before) => {
    const d = await device(lang); const p = d.page;
    await login(p, 'QI-0417'); await forget(p, me.id);
    if (before) await before(p);
    const mcat = (await L.api(p, 'GET', '/defects/catalogue')).json;
    await go(p, '/defects/new');
    return { d, p, mcat };
  };

  // ---------------------------------------------------------------------------------------------------------- SB1
  await part('SB1 single-site reporter: unchanged, the site\'s shifts are offered before a line is chosen', async () => {
    const { d, p, mcat } = await open();
    check('SB1 setup: one site in the catalogue', mcat.sites.length === 1, JSON.stringify(mcat.sites));
    const shiftSel = sel(p).nth(2);
    check('SB1 the shift field is enabled before a line is chosen', !(await shiftSel.isDisabled()));
    check('SB1 every shift of the site is offered', same(await options(p, 2), mcat.shifts.map((x) => x.id)), JSON.stringify(await options(p, 2)));
    check('SB1 no "Choose a line first" help, no site groups in the line list', !(await fieldText(p, 2)).includes(tr('en', 'shiftNeedsLine')) && (await p.locator('main select').nth(0).locator('optgroup').count()) === 0);
    await sel(p).nth(0).selectOption(cat.lines[0].id); await p.waitForTimeout(900);
    check('SB1 with a line chosen, the same shifts are offered', same(await options(p, 2), mcat.shifts.map((x) => x.id)));
    await d.browser.close();
  });

  // ---------------------------------------------------------------------------------------------------------- SB2
  await part('SB2 multi-site reporter: the shifts offered are the chosen line\'s site\'s', multi(async () => {
    const { d, p, mcat } = await open();
    check('SB2 setup: two sites in the catalogue', mcat.sites.length === 2, JSON.stringify(mcat.sites.map((s) => s.name)));
    const groups = await p.evaluate(() => [...document.querySelectorAll('main select')[0].querySelectorAll('optgroup')].map((g) => ({ label: g.label, n: g.children.length })));
    check('SB2 the line list is grouped by site', same(groups.map((g) => g.label), mcat.sites.map((s) => s.name)) && groups.reduce((a, g) => a + g.n, 0) === mcat.lines.length, JSON.stringify(groups));
    for (const site of mcat.sites) {
      const ln = mcat.lines.find((l) => l.siteId === site.id);
      await sel(p).nth(0).selectOption(ln.id); await p.waitForTimeout(900);
      const want = mcat.shifts.filter((x) => x.siteId === site.id).map((x) => x.id);
      check(`SB2 line of ${site.name}: only that site's shifts are offered`, same(await options(p, 2), want), `${(await options(p, 2)).length} offered / ${want.length}`);
    }
    await d.browser.close();
  }));

  // ---------------------------------------------------------------------------------------------------------- SB3
  await part('SB3 multi-site reporter, no line yet: the shift field is disabled, no lookup', multi(async () => {
    const { d, p } = await open();
    await timeInput(p).fill(await yesterdayAt(p, 10)); await p.waitForTimeout(900);
    check('SB3 the shift field is disabled before a line is chosen', await sel(p).nth(2).isDisabled());
    check('SB3 its help says to choose a line first', (await fieldText(p, 2)).includes(tr('en', 'shiftNeedsLine')), (await fieldText(p, 2)).slice(-120));
    check('SB3 no shift lookup was made without a line', d.lookups.length === 0, `${d.lookups.length} lookups`);
    await d.browser.close();
  }));

  // ------------------------------------------------------------------------------------------- SB4 SB7 SB13
  const RUNID = Date.now().toString(36).slice(-5);
  const line0 = cat.lines.find((l) => (cat.stations[l.id] ?? []).length > 0);
  const st0 = cat.stations[line0.id][0];
  const shiftAtApi = async (p, local) => (await L.api(p, 'GET', `/defects/shift-at?line=${line0.id}&at=${encodeURIComponent(await p.evaluate((x) => new Date(x).toISOString(), local))}`)).json.shiftId;
  /** Fills a routine report on line0 at yesterday hh:00; `act` may change the shift; returns the review's frozen POST body. */
  const routine = async (p, hh, text, act) => {
    await timeInput(p).fill(await yesterdayAt(p, hh)); await sel(p).nth(0).selectOption(line0.id); await p.waitForTimeout(1200);
    await sel(p).nth(1).selectOption(st0); await sel(p).nth(3).selectOption({ index: 2 });
    await p.locator('main textarea').fill(text);
    if (act) await act(p);
    await p.locator('main form button[type=submit]').click(); await p.locator('dialog[open]').waitFor();
  };
  const submitOnline = async (d, p) => {
    const n = d.posts.length;
    await p.getByRole('button', { name: /Submit report/ }).click(); await p.waitForURL(/defects\/submitted\//, { timeout: 8000 });
    return JSON.parse(d.posts[n]);
  };
  const audit = (text) => L.db('shift_audit', { text });
  await part('SB4 shiftOrigin on routine reports: DEFAULT only for the untouched time default, MANUAL when chosen', async () => {
    const cases = [
      ['untouched time default', 'DEFAULT', null],
      ['another shift chosen', 'MANUAL', async (p, a, b) => { await sel(p).nth(2).selectOption(b); }],
      ['the default chosen again after another', 'MANUAL', async (p, a, b) => { await sel(p).nth(2).selectOption(b); await p.waitForTimeout(200); await sel(p).nth(2).selectOption(a); }],
      ['the remembered hint chosen', 'MANUAL', async (p, a, b) => {
        // at 08:00 the time default is another shift, so the remembered shift is shown as a hint only
        check('SB4 setup: the remembered shift is shown as a hint, not selected', (await values(p))[2] === a && (await fieldText(p, 2)).includes(tr('en', 'shiftLastUsed').replace('{shift}', cat.shifts.find((x) => x.id === b).name)));
        await sel(p).nth(2).selectOption(b);
      }, true],
    ];
    for (const [what, want, act, hint] of cases) {
      const d = await device(); const p = d.page;
      await login(p, 'QI-0417'); await forget(p, me.id);
      const a = await shiftAtApi(p, await yesterdayAt(p, 8)); const b = await shiftAtApi(p, await yesterdayAt(p, 16));
      if (hint) await p.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [KEY(me.id), { siteId: me.site.id, lineId: line0.id, station: st0, shiftId: b }]);
      await go(p, '/defects/new');
      const text = `NF5 2b-4 ${RUNID} ${what}`;
      await routine(p, 8, text, act && ((pg) => act(pg, a, b)));
      const body = await submitOnline(d, p);
      const au = audit(text);
      check(`SB4 ${what}: POST shiftOrigin ${want}, shift as chosen; audit reported_origin ${want}`, body.shiftOrigin === want && body.shiftId === (want === 'DEFAULT' || what.includes('again') ? a : b) && au.shift?.reported_origin === want, `${body.shiftOrigin} / audit ${au.shift?.reported_origin}`);
      await d.browser.close();
    }
  });
  await part('SB7 the offline queue keeps shiftOrigin through serialization and replay', async () => {
    // (a) offline while filling: no lookup, the reporter chooses the shift -> MANUAL; the write is then lost on
    //     reconnection, so the request is queued and replayed. (A report confirmed while the browser itself is offline
    //     is queued at once since the offline submission correction; that path is tested in offline-submit.js.)
    {
      const d = await device(); const p = d.page;
      await login(p, 'QI-0417'); await forget(p, me.id); await go(p, '/defects/new');
      await d.ctx.setOffline(true); await p.waitForTimeout(400);
      const text = `NF5 2b-4 ${RUNID} offline`;
      const n0 = d.lookups.length;
      await routine(p, 8, text, async (pg) => { await sel(pg).nth(2).selectOption(cat.shifts[1].id); });
      check('SB7a offline: no lookup was made', d.lookups.length === n0);
      await L.cutWrites(p); await d.ctx.setOffline(false); await p.waitForTimeout(600);
      await p.getByRole('button', { name: /Submit report|Queue report/ }).click(); await p.waitForTimeout(1500);
      const item = JSON.stringify((await L.queue(p)).find((x) => JSON.stringify(x).includes(text)) ?? null);
      check('SB7a the queued request carries shiftOrigin MANUAL', item.includes('"shiftOrigin":"MANUAL"'), item.slice(0, 200));
      await L.restoreWrites(p); await L.reconnect(p); await p.waitForTimeout(2000);
      const sent = d.posts.map((x) => JSON.parse(x)).filter((x) => x.description === text);
      const au = audit(text);
      check('SB7a replayed: the POST and the audit say MANUAL', sent.length >= 1 && sent.every((x) => x.shiftOrigin === 'MANUAL') && au.shift?.reported_origin === 'MANUAL', `${sent.map((x) => x.shiftOrigin)} / ${au.shift?.reported_origin}`);
      await d.browser.close();
    }
    // (b) online lookup gives the default, the write is lost -> queued with DEFAULT, replayed with DEFAULT
    {
      const d = await device(); const p = d.page;
      await login(p, 'QI-0417'); await forget(p, me.id); await go(p, '/defects/new');
      const text = `NF5 2b-4 ${RUNID} lost write`;
      await routine(p, 8, text);
      await L.cutWrites(p);
      await p.getByRole('button', { name: /Submit report/ }).click(); await p.waitForTimeout(1500);
      const item = JSON.stringify((await L.queue(p)).find((x) => JSON.stringify(x).includes(text)) ?? null);
      check('SB7b lost write: the queued request carries shiftOrigin DEFAULT', item.includes('"shiftOrigin":"DEFAULT"'), item.slice(0, 200));
      await L.restoreWrites(p); await L.reconnect(p); await p.waitForTimeout(2000);
      const au = audit(text);
      check('SB7b replayed: the audit says DEFAULT, one defect', au.shift?.reported_origin === 'DEFAULT', JSON.stringify(au).slice(0, 160));
      await d.browser.close();
    }
  });
  await part('SB13 inspection-linked report: no shiftOrigin is sent', async () => {
    const d = await device(); const p = d.page;
    await login(p, 'QI-0417');
    const ins = await L.newInspection(p, `LOT-2B4-${RUNID}`);
    const ch = ins.chars[0];
    await L.api(p, 'PUT', `/inspections/${ins.ref}/results`, { unit: 1, characteristicId: ch.id, expectedVersion: 0, value: (ch.usl ?? 20.2) + 1 });
    await go(p, `/inspections/${ins.ref}/execute?unit=1`);
    await p.locator('main button', { hasText: ch.name }).first().click(); await p.waitForTimeout(300);
    await p.locator('main a, main button', { hasText: /Log defect/ }).first().click();
    await p.waitForURL(/defects\/new/); await p.waitForLoadState('networkidle'); await p.waitForTimeout(800);
    await p.getByRole('button', { name: /Review and submit/ }).click(); await p.locator('dialog[open]').waitFor();
    const n = d.posts.length;
    await p.getByRole('button', { name: /Submit report/ }).click(); await p.waitForURL(/defects\/submitted\//, { timeout: 8000 });
    const body = JSON.parse(d.posts[n]);
    const ref = decodeURIComponent(p.url().split('/defects/submitted/')[1].split(/[?#]/)[0]);
    const au = L.db('shift_audit', { ref });
    check('SB13 the request has no shiftOrigin key', body.inspectionId === ins.ref && !('shiftOrigin' in body), Object.keys(body).join(','));
    check('SB13 audit: reported_origin null, derived_origin INSPECTION', au.shift?.reported_origin === null && au.shift?.derived_origin === 'INSPECTION', JSON.stringify(au.shift).slice(0, 160));
    await d.browser.close();
  });

  // ------------------------------------------------------------------------------------------------ SB14 SB16
  // The request reaches the real backend; only the body is altered on the way where a refusal needs it (a line or
  // shift withdrawn after the form opened, a stale inspection), so every answer is a real backend refusal.
  const alter = (p, fn) => p.route(/\/api\/v1\/defects$/, async (r) => {
    if (r.request().method() !== 'POST') return r.continue();
    const b = JSON.parse(r.request().postData()); fn(b); await r.continue({ postData: JSON.stringify(b) });
  });
  const fieldOf = (p, i) => fieldText(p, i);
  const refuse = async (lang, fn, lot = '') => {
    const d = await device(lang); const p = d.page;
    await login(p, 'QI-0417'); await forget(p, me.id); await go(p, '/defects/new');
    const responses = []; p.on('response', async (r) => { if (r.request().method() === 'POST' && /\/api\/v1\/defects$/.test(new URL(r.url()).pathname)) responses.push({ status: r.status(), body: await r.text().catch(() => '') }); });
    const cats = []; p.on('request', (r) => { if (r.url().includes('/defects/catalogue')) cats.push(1); });
    if (fn) await alter(p, fn);
    if (lot) await p.locator('main input[name=lotCode]').fill(lot);
    await routine(p, 8, `NF5 2b-5 ${RUNID} ${lang}`);
    const c0 = cats.length;
    await p.locator('dialog[open] footer button, dialog[open] .modal-f button').last().click().catch(async () => { await p.locator('dialog[open] button').last().click(); });
    await p.waitForTimeout(1500);
    return { d, p, responses, refetched: cats.length > c0 };
  };
  await part('SB16 server refusals the form explains: specific field messages, never "Required"', async () => {
    const cases = [
      ['lineId withdrawn', 'lineId', 'invalid_choice', 0, 'lineNotAvailable', (b) => { b.lineId = '00000000-0000-4000-8000-000000000001'; }],
      ['station not on the line', 'station', 'invalid_choice', 1, 'stationNotForLine', (b) => { b.station = 'ZZ-NONE'; }],
      ['shift withdrawn (stale catalogue)', 'shiftId', 'invalid_choice', 2, 'shiftNotForLine', (b) => { b.shiftId = '00000000-0000-4000-8000-000000000002'; }],
      ['unknown lot code', 'lotCode', 'not_found', null, 'lotNotFound', null, `NOLOT-${RUNID}`],
      ['a code without its own message', 'detectedAt', 'invalid', null, 'invalid', (b) => { b.detectedAt = 'not-a-date'; }],
    ];
    for (const lang of ['en', 'fr', 'ar']) {
      for (const [what, field, code, idx, key, fn, lot] of cases) {
        if (lang !== 'en' && !['lineNotAvailable', 'lotNotFound'].includes(key)) continue; // fr/ar: a sample, same code path
        const { d, p, responses, refetched } = await refuse(lang, fn, lot);
        const r = responses[0]; const errs = r ? JSON.parse(r.body).errors ?? {} : {};
        const text = idx !== null ? await fieldOf(p, idx) : (await p.locator('main').innerText()).replace(/\s+/g, ' ');
        const want = tr(lang, key);
        check(`SB16 ${lang} ${what}: the backend refuses ${field}: ${code}; the form says "${want.slice(0, 40)}…", not "Required"`,
          r?.status === 400 && errs[field]?.[0] === code && text.includes(want) && (idx === null || !text.includes(tr(lang, 'required'))) && (await p.locator('dialog[open]').count()) === 0,
          `${r?.status} ${JSON.stringify(errs)}`);
        if (key === 'lineNotAvailable' && lang === 'en') check('SB16 the line refusal refreshes the catalogue', refetched);
        if (lang === 'en' && key === 'lotNotFound') await p.screenshot({ path: path.join(OUT, 'sb16-lot-not-found.png') });
        await d.browser.close();
      }
      // a refusal on a field the form does not show: the general message, not a field error
      const { d, p, responses } = await refuse(lang, (b) => { b.attachmentIds = Array.from({ length: 7 }, (_, i) => `00000000-0000-4000-8000-00000000000${i}`); });
      const errs = responses[0] ? JSON.parse(responses[0].body).errors ?? {} : {};
      const main = (await p.locator('main').innerText()).replace(/\s+/g, ' ');
      check(`SB16 ${lang} a refusal of a field the form does not show (attachments): "${tr(lang, 'submitRefused').slice(0, 40)}…"`, responses[0]?.status === 400 && Object.keys(errs).length > 0 && Object.keys(errs).every((k) => !(k in { lotCode: 1, lineId: 1, station: 1, shiftId: 1 })) && main.includes(tr(lang, 'submitRefused')), JSON.stringify(errs));
      await d.browser.close();
    }
  });
  await part('SB14 inspection-linked report refused with a mismatch: reopen-or-refresh callout, nothing substituted', async () => {
    for (const lang of ['en', 'fr', 'ar']) {
      const d = await device(lang); const p = d.page;
      await login(p, 'QI-0417');
      const ins = await L.newInspection(p, `LOT-2B5-${RUNID}-${lang}`);
      const ch = ins.chars[0];
      await L.api(p, 'PUT', `/inspections/${ins.ref}/results`, { unit: 1, characteristicId: ch.id, expectedVersion: 0, value: (ch.usl ?? 20.2) + 1 });
      const ctx = (await L.api(p, 'GET', `/defects/inspection-context?inspection=${ins.ref}&unit=1&characteristic=${ch.id}`)).json;
      const other = cat.lines.find((l) => l.id !== ctx.line.id);
      await p.goto(`${L.BASE}/defects/new?inspection=${ins.ref}&unit=1&characteristic=${ch.id}`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(800);
      // the inspection's line as the backend now sees it differs from the one the form holds (as if changed meanwhile)
      await alter(p, (b) => { b.lineId = other.id; });
      const resp = []; p.on('response', async (r) => { if (r.request().method() === 'POST' && /\/api\/v1\/defects$/.test(new URL(r.url()).pathname)) resp.push({ status: r.status(), body: await r.text().catch(() => '') }); });
      await p.locator('main form button[type=submit]').click(); await p.locator('dialog[open]').waitFor();
      await p.locator('dialog[open] footer button, dialog[open] .modal-f button').last().click().catch(async () => { await p.locator('dialog[open] button').last().click(); });
      await p.waitForTimeout(1500);
      const errs = resp[0] ? JSON.parse(resp[0].body).errors ?? {} : {};
      const main = (await p.locator('main').innerText()).replace(/\s+/g, ' ');
      check(`SB14 ${lang}: the backend refuses lineId: mismatch; the callout asks to reopen the inspection or refresh`, resp[0]?.status === 400 && errs.lineId?.[0] === 'mismatch' && main.includes(tr(lang, 'inspectionMismatchTitle')) && main.includes(tr(lang, 'inspectionMismatchBody')), JSON.stringify(errs));
      check(`SB14 ${lang}: nothing substituted (still the inspection's context, one request, no review open)`, resp.length === 1 && (await p.locator('main .ctxbar').count()) === 2 && (await p.locator('dialog[open]').count()) === 0 && !main.includes(tr(lang, 'submitRefused')));
      if (lang === 'en') await p.screenshot({ path: path.join(OUT, 'sb14-mismatch.png') });
      await d.browser.close();
    }
  });

  // ---------------------------------------------------------------------------------------------------- SB5 SB6
  const lookupCase = async (hh, mm, lineOf) => {
    const { d, p, mcat } = await open();
    await timeInput(p).fill(await yesterdayAt(p, hh, mm));
    const ln = lineOf(mcat);
    await sel(p).nth(0).selectOption(ln.id); await p.waitForTimeout(1200);
    await sel(p).nth(1).selectOption(mcat.stations[ln.id][0]); await sel(p).nth(3).selectOption({ index: 2 });
    const help = await fieldText(p, 2); const v = (await values(p))[2];
    await p.locator('main form button[type=submit]').click(); await p.waitForTimeout(600);
    const r = { help, v, dialogs: await p.locator('dialog[open]').count(), posts: d.posts.length, required: (await fieldText(p, 2)).includes(tr('en', 'required')) };
    return { d, p, r };
  };
  await part('SB5 no covering shift: its own message, nothing selected, Review refused', multi(async () => {
    // 23:30 on an Alger line: Alger shifts are 07-15 and 15-23
    const { d, p, r } = await lookupCase(23, 30, (m) => m.lines.find((l) => !cat.lines.some((x) => x.id === l.id)));
    check('SB5 nothing is selected and "No shift covers this time" is shown (not the several-shifts message)', r.v === '' && r.help.includes(tr('en', 'shiftNoneCovers')) && !r.help.includes(tr('en', 'shiftSeveralCover')), r.help.slice(-140));
    check('SB5 Review is refused ("Required"), nothing sent', r.dialogs === 0 && r.posts === 0 && r.required);
    await p.screenshot({ path: path.join(OUT, 'sb5-none-covers.png') });
    await d.browser.close();
  }));
  await part('SB6 several covering shifts: its own message, nothing selected, Review refused', async () => {
    L.db('temp_shift', { action: 'add' }); // a temporary Oran shift 10:00-11:00 overlapping Shift A
    try {
      const { d, p, r } = await lookupCase(10, 30, () => cat.lines[0]);
      check('SB6 nothing is selected and "Several shifts cover this time" is shown (not the no-shift message)', r.v === '' && r.help.includes(tr('en', 'shiftSeveralCover')) && !r.help.includes(tr('en', 'shiftNoneCovers')), r.help.slice(-140));
      check('SB6 Review is refused ("Required"), nothing sent', r.dialogs === 0 && r.posts === 0 && r.required);
      await p.screenshot({ path: path.join(OUT, 'sb6-several-cover.png') });
      // choosing a shift by hand is then accepted
      await sel(p).nth(2).selectOption(cat.shifts[0].id); await p.waitForTimeout(300);
      await p.locator('main form button[type=submit]').click(); await p.waitForTimeout(600);
      check('SB6 after choosing a shift by hand, Review opens', (await p.locator('dialog[open]').count()) === 1);
      await d.browser.close();
    } finally { L.db('temp_shift', { action: 'remove' }); }
  });
  for (const lang of ['fr', 'ar']) {
    await part(`SB5-SB6 ${lang} messages`, async () => {
      const d = await device(lang); const p = d.page;
      await login(p, 'QI-0417'); await forget(p, me.id); await go(p, '/defects/new');
      await timeInput(p).fill(await yesterdayAt(p, 10)); await sel(p).nth(0).selectOption(cat.lines[0].id);
      await p.route('**/api/v1/defects/shift-at**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ siteId: cat.lines[0].siteId, shiftId: null, candidates: [cat.shifts[0].id, cat.shifts[1].id] }) }));
      await timeInput(p).fill(await yesterdayAt(p, 10, 30)); await p.waitForTimeout(1200);
      const several = await fieldText(p, 2);
      await p.unroute('**/api/v1/defects/shift-at**');
      await p.route('**/api/v1/defects/shift-at**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ siteId: cat.lines[0].siteId, shiftId: null, candidates: [] }) }));
      await timeInput(p).fill(await yesterdayAt(p, 10, 45)); await p.waitForTimeout(1200);
      const none = await fieldText(p, 2);
      check(`SB5-SB6 ${lang}: the two messages are shown in ${lang}`, several.includes(tr(lang, 'shiftSeveralCover')) && none.includes(tr(lang, 'shiftNoneCovers')), `${several.slice(-90)} | ${none.slice(-90)}`);
      await d.browser.close();
    });
  }

  // -------------------------------------------------------------------------------------------------------- SB9
  await part('SB9 a foreign lookup answer is not applied', async () => {
    const { d, p } = await open();
    const line = cat.lines[0];
    await timeInput(p).fill(await yesterdayAt(p, 10));
    const answers = [
      ['siteId not the line\'s', { siteId: '00000000-0000-0000-0000-000000000000', shiftId: cat.shifts[0].id, candidates: [cat.shifts[0].id] }],
      ['shiftId not among candidates', { siteId: line.siteId, shiftId: cat.shifts[0].id, candidates: [] }],
    ];
    let first = true;
    for (const [what, body] of answers) {
      await p.unroute('**/api/v1/defects/shift-at**').catch(() => {});
      await p.route('**/api/v1/defects/shift-at**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) }));
      if (first) { await sel(p).nth(0).selectOption(line.id); first = false; } else await timeInput(p).fill(await yesterdayAt(p, 10, 20));
      await p.waitForTimeout(1200);
      const f = await fieldText(p, 2);
      check(`SB9 ${what}: no shift selected, "could not be checked" shown`, (await values(p))[2] === '' && f.includes(tr('en', 'shiftUnverified')), f.slice(-120));
    }
    await d.browser.close();
  });

  // --------------------------------------------------------------------------------------------------------- SB10
  await part('SB10 a cross-site shift chosen by hand: Review refused online and offline, no POST, no queue entry', multi(async () => {
    const { d, p, mcat } = await open();
    const oran = mcat.lines.find((l) => cat.lines.some((x) => x.id === l.id));
    const alg = mcat.lines.find((l) => l.siteId !== oran.siteId);
    const oranShift = mcat.shifts.find((x) => x.siteId === oran.siteId);
    await timeInput(p).fill(await yesterdayAt(p, 10));
    await sel(p).nth(0).selectOption(oran.id); await p.waitForTimeout(900);
    await sel(p).nth(2).selectOption(oranShift.id); await p.waitForTimeout(200);
    await sel(p).nth(0).selectOption(alg.id); await p.waitForTimeout(900);
    await sel(p).nth(1).selectOption(mcat.stations[alg.id][0]); await sel(p).nth(3).selectOption({ index: 2 });
    const ex = await extra(p);
    check('SB10 the hand-picked shift is kept as a disabled option (never replaced)', (await values(p))[2] === oranShift.id && ex?.value === oranShift.id && ex.disabled, JSON.stringify(ex));
    const q0 = await queueLen(p);
    await p.locator('main form button[type=submit]').click(); await p.waitForTimeout(800);
    check('SB10 online: Review does not open, nothing is sent', (await p.locator('dialog[open]').count()) === 0 && d.posts.length === 0);
    await d.ctx.setOffline(true); await p.waitForTimeout(400);
    await p.locator('main form button[type=submit]').click(); await p.waitForTimeout(800);
    check('SB10 offline: Review does not open, nothing is sent, no queue entry', (await p.locator('dialog[open]').count()) === 0 && d.posts.length === 0 && (await queueLen(p)) === q0, `queue ${q0} -> ${await queueLen(p)}`);
    check('SB10 offline: the field still shows the other-site message', (await fieldText(p, 2)).includes(stem(tr('en', 'shiftOtherSite'))));
    await p.screenshot({ path: path.join(OUT, 'sb10-cross-site-offline.png') });
    await d.browser.close();
  }));

  // --------------------------------------------------------------------------------------------------------- SB11
  await part('SB11 a time default of the previous line\'s site: explained, replaced or cleared, never sent', multi(async () => {
    const start = async (hh, mm, route) => {
      const o = await open();
      const { p, mcat } = o;
      const oran = mcat.lines.find((l) => cat.lines.some((x) => x.id === l.id));
      const alg = mcat.lines.find((l) => l.siteId !== oran.siteId);
      await timeInput(p).fill(await yesterdayAt(p, hh, mm));
      await sel(p).nth(0).selectOption(oran.id); await p.waitForTimeout(1000);
      const def = (await values(p))[2];
      if (route) await p.route('**/api/v1/defects/shift-at**', async (r) => { if (new URL(r.request().url()).searchParams.get('line') === alg.id) await route(r); else await r.continue(); });
      await sel(p).nth(0).selectOption(alg.id); await p.waitForTimeout(200);
      await sel(p).nth(1).selectOption(mcat.stations[alg.id][0]); await sel(p).nth(3).selectOption({ index: 2 });
      return { ...o, oran, alg, def };
    };
    const review = async (p) => { await p.locator('main form button[type=submit]').click(); await p.waitForTimeout(300); };
    const dialogs = (p) => p.locator('dialog[open]').count();
    const invalid = (p) => p.evaluate(() => document.querySelectorAll('main select')[2].getAttribute('aria-invalid'));

    // (a) pending, then a valid replacement
    {
      const { d, p, mcat, alg, def } = await start(10, 0, async (r) => { await new Promise((x) => setTimeout(x, 2000)); await r.continue().catch(() => {}); });
      check('SB11a setup: the Oran line gave a time default', !!def && mcat.shifts.find((x) => x.id === def)?.siteId !== alg.siteId, def);
      const f = await fieldText(p, 2);
      check('SB11a while the new lookup runs: the previous default stays, shown disabled, with the temporary explanation', (await values(p))[2] === def && (await extra(p))?.value === def && f.includes(stem(tr('en', 'shiftOtherSitePending'))) && (await invalid(p)) === 'true', f.slice(-160));
      await p.screenshot({ path: path.join(OUT, 'sb11a-pending.png') });
      await review(p);
      check('SB11a Review during the lookup: no review yet, nothing sent', (await dialogs(p)) === 0 && d.posts.length === 0);
      await p.waitForTimeout(2600);
      const v = (await values(p))[2];
      check('SB11a the answer replaces it with a shift of the line\'s site; message and disabled option gone', mcat.shifts.find((x) => x.id === v)?.siteId === alg.siteId && (await extra(p)) === null && !(await fieldText(p, 2)).includes(stem(tr('en', 'shiftOtherSite'))) && (await invalid(p)) !== 'true', v);
      check('SB11a the Review asked during the lookup then opens normally; nothing sent before confirming', (await dialogs(p)) === 1 && d.posts.length === 0);
      await d.browser.close();
    }
    // (b) the lookup settles without a single shift (23:30: Oran C covers it, no Alger shift does)
    {
      const { d, p, def } = await start(23, 30);
      await p.waitForTimeout(1200);
      const f = await fieldText(p, 2);
      check('SB11b no covering shift: the previous default is cleared with the explanation', !!def && (await values(p))[2] === '' && (await extra(p)) === null && f.includes(tr('en', 'shiftNoneCovers')), f.slice(-160));
      await review(p); await p.waitForTimeout(500);
      check('SB11b Review stays refused, nothing sent', (await dialogs(p)) === 0 && d.posts.length === 0);
      await d.browser.close();
    }
    // (c) the lookup fails
    {
      const { d, p, def } = await start(10, 0, (r) => r.abort());
      await p.waitForTimeout(1200);
      const f = await fieldText(p, 2);
      const q0 = await queueLen(p);
      check('SB11c failed lookup: the previous default is cleared with the explanation', !!def && (await values(p))[2] === '' && (await extra(p)) === null && f.includes(tr('en', 'shiftUnverified')), f.slice(-160));
      await review(p); await p.waitForTimeout(500);
      check('SB11c Review stays refused, nothing sent, no queue entry', (await dialogs(p)) === 0 && d.posts.length === 0 && (await queueLen(p)) === q0);
      await d.browser.close();
    }
  }));

  // --------------------------------------------------------------------------------------------------------- SB12
  await part('SB12 remembered selection: a remembered shift of another site than the remembered line is dropped', multi(async () => {
    const lastUsed = stem(tr('en', 'shiftLastUsed'));
    const probe = await open();
    const mcat = probe.mcat; await probe.d.browser.close();
    const alg = mcat.lines.find((l) => !cat.lines.some((x) => x.id === l.id));
    const algShift = mcat.shifts.find((x) => x.siteId === alg.siteId);
    const oranShift = mcat.shifts.find((x) => x.siteId !== alg.siteId);
    const station = mcat.stations[alg.id][0];
    const run = async (shiftId) => {
      const { d, p } = await open('en', (pg) => pg.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [KEY(me.id), { siteId: me.site.id, lineId: alg.id, station, shiftId }]));
      await p.waitForTimeout(900);
      const r = { v: await values(p), help: await fieldText(p, 2), key: await p.evaluate((k) => localStorage.getItem(k), KEY(me.id)) };
      await d.browser.close(); return r;
    };
    const same_ = await run(algShift.id);
    check('SB12 same site: line and station remembered', same_.v[0] === alg.id && same_.v[1] === station, JSON.stringify(same_.v.slice(0, 3)));
    check('SB12 same site: the shift stays a hint ("last used" shown unless the time default is that same shift)', same_.help.includes(lastUsed) || same_.v[2] === algShift.id, same_.help.slice(-120));
    const cross = await run(oranShift.id);
    check('SB12 cross site: line and station still remembered', cross.v[0] === alg.id && cross.v[1] === station, JSON.stringify(cross.v.slice(0, 3)));
    check('SB12 cross site: the shift hint is dropped (not selected, no "last used" hint)', cross.v[2] !== oranShift.id && !cross.help.includes(lastUsed), cross.help.slice(-120));
    check('SB12 the storage key is unchanged (crucible.defects.lastSelection.<user id>, site in the value)', cross.key !== null && JSON.parse(cross.key).siteId === me.site.id);
  }));

  L.summary();
})();
