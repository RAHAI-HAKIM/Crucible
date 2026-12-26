// NF5 stage 1 (design revision 3.2, approved 23 Dec 2026): correctness of the routine report form, no layout change.
//   S1-T1  detection time is "now" when the form opens and when it reopens (not when the bundle loaded)
//   S1-T2  a delayed shift lookup cannot overwrite the answer for a newer line or time
//   S1-T3  the unique time-based shift takes precedence over a wrong remembered shift
//   S1-T4  a remembered shift that cannot be verified (offline, lookup over 3 s, no single shift) is not selected
//   S1-T5  a shift the reporter chose is kept when the detection time changes (a disagreeing answer is a notice)
//   S1-T6  editing the detection time runs one new lookup and moves a time default
//   S1-T7  the review payload is frozen while the review is open
//   S1-T8  the submitted request is exactly the payload shown in review
//   S1-T9  "Change shift" returns to the form with every other value kept
//   S1-T10 multi-site reporter: a lookup answer for another site's line is never applied
//   S1-T11 inspection-linked reports: unchanged (inherited shift, no lookup, no "Change shift")
//   Correction (approved 23 Dec 2026, branch fix/nf5-stage1-lookup-race):
//   S1-T12 A answered -> B delayed -> back to A: the lookup recovers, A's default is back, Review opens normally
//   S1-T13 A answered -> B times out -> back to A: A's default is back, the timeout message is gone
//   S1-T14 Review tapped during a lookup, then the time or the line changes: that Review does not open by itself
//   S1-T15 online/offline transitions never leave the lookup pending
//   S1-T16 a shift of another site than the line's (multi-site user): kept, shown disabled with its site, field
//          message in en, fr, ar, Review refused before freezing (NF5 stage 2b-2; the server contract is unchanged)
// Run: POSTGRES_DB=crucible_browser node nf5-stage1.js [T1|T2|...]
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const L = require('./lib');
const { check } = L;

const RUN = Date.now().toString(36).slice(-4).toUpperCase();
const OUT = process.env.E2E_OUT || path.resolve(__dirname, '..', 'reports', 'nf5-stage1');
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
const iso = (p, v) => p.evaluate((x) => new Date(x).toISOString(), v);
const KEY = (id) => `crucible.defects.lastSelection.${id}`;
/** Sets an input's value the way a user edit does (React sees an input event), even under an open modal. */
const setInputValue = (p, selector, value) => p.evaluate(([s, v]) => {
  const el = document.querySelector(s);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}, [selector, value]);
/** Holds shift-at answers whose `at` matches, for `ms`; others pass. */
const holdLookups = (p, match, ms) => p.route('**/api/v1/defects/shift-at**', async (route) => {
  const u = new URL(route.request().url());
  if (match(u)) await new Promise((r) => setTimeout(r, ms));
  await route.continue().catch(() => {});
});

(async () => {
  const setup = await device(); const sp = setup.page;
  await login(sp, 'QI-0417');
  const me = (await L.api(sp, 'GET', '/auth/me')).json;
  const cat = (await L.api(sp, 'GET', '/defects/catalogue')).json;
  const line = cat.lines.find((l) => (cat.stations[l.id] ?? []).length > 1) ?? cat.lines[0];
  const station = cat.stations[line.id][0];
  const byCode = (c) => cat.shifts.find((s) => s.name.includes(c) || s.id === c);
  const serverShift = async (lineId, local) => (await L.api(sp, 'GET', `/defects/shift-at?line=${lineId}&at=${encodeURIComponent(await iso(sp, local))}`)).json.shiftId;
  const name = (id) => cat.shifts.find((x) => x.id === id)?.name ?? '';
  const t08 = await yesterdayAt(sp, 8); const t16 = await yesterdayAt(sp, 16);
  const shiftA = await serverShift(line.id, t08); const shiftB = await serverShift(line.id, t16);
  info(`line ${line.name}, station ${station}; server: 08:00 → ${name(shiftA)}, 16:00 → ${name(shiftB)}`);
  check('setup: the server gives one shift at 08:00 and another at 16:00 on this line', !!shiftA && !!shiftB && shiftA !== shiftB);
  await setup.browser.close();
  const remember = (p, shiftId) => p.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [KEY(me.id), { siteId: me.site.id, lineId: line.id, station, shiftId }]);
  const forget = (p) => p.evaluate((k) => localStorage.removeItem(k), KEY(me.id));

  // ---------------------------------------------------------------------------------------------------------- T1
  await part('T1 detection time when the form opens and reopens', async () => {
    const d = await device(); const p = d.page;
    await d.ctx.clock.install({ time: new Date() });
    await login(p, 'QI-0417'); await forget(p);
    await go(p, '/defects');
    await p.locator('main a[href="/defects/new"]').first().click(); await p.waitForURL(/defects\/new/); await p.waitForTimeout(500);
    const first = await timeInput(p).inputValue();
    const nowLocal = await p.evaluate(() => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); });
    check('T1 the detection time is "now" when the form opens', first === nowLocal, `${first} / now ${nowLocal}`);
    // leave in the app (same loaded bundle), let 7 minutes pass, open the form again
    await p.locator('nav a[href="/defects"], header a[href="/defects"], main a[href="/defects"]').first().click().catch(async () => { await p.goBack(); });
    await p.waitForURL(/\/defects$/); await p.waitForTimeout(300);
    await p.clock.fastForward('07:00');
    await p.locator('main a[href="/defects/new"]').first().click(); await p.waitForURL(/defects\/new/); await p.waitForTimeout(500);
    const second = await timeInput(p).inputValue();
    const now2 = await p.evaluate(() => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); });
    const gap = (new Date(second) - new Date(first)) / 60000;
    check('T1 reopening the form 7 minutes later in the same page load gives a fresh detection time', second === now2 && gap >= 7, `${first} → ${second} (${gap} min), now ${now2}`);
    await d.browser.close();
  });

  // ---------------------------------------------------------------------------------------------------------- T2
  await part('T2 a delayed lookup cannot overwrite a newer one', async () => {
    const d = await device(); const p = d.page;
    await login(p, 'QI-0417'); await forget(p);
    const a08 = await iso(p, t08);
    await holdLookups(p, (u) => u.searchParams.get('at') === a08, 2000); // the 08:00 answer comes 2 s late
    await go(p, '/defects/new');
    await timeInput(p).fill(t08); await sel(p).nth(0).selectOption(line.id);
    await p.waitForTimeout(500); // the 08:00 request is out, held
    await timeInput(p).fill(t16); // newer key
    await p.waitForTimeout(900);
    const mid = (await values(p))[2];
    await p.waitForTimeout(2200); // the stale 08:00 answer has now arrived
    const end = (await values(p))[2];
    const a16 = await iso(p, t16);
    check('T2 both lookups were sent (08:00 held, then 16:00)', d.lookups.some((x) => x.at === a08) && d.lookups.some((x) => x.at === a16), `${d.lookups.length} lookups`);
    check('T2 the newer answer (16:00) is applied', mid === shiftB, name(mid));
    check('T2 the late answer for 08:00 does not overwrite it', end === shiftB && (await tag(p, 'timeDefault')) === 1, `${name(end)}`);
    await d.browser.close();
  });

  // ---------------------------------------------------------------------------------------------------------- T3
  await part('T3 the unique time-based shift takes precedence over a wrong remembered shift', async () => {
    for (const lang of ['en', 'fr', 'ar']) {
      const d = await device(lang); const p = d.page;
      await login(p, 'QI-0417');
      await remember(p, shiftA); // remembered A
      await go(p, '/defects/new');
      await timeInput(p).fill(t16); await p.waitForTimeout(900); // B covers 16:00
      const v = await values(p);
      const help = await shiftHelp(p);
      check(`T3 ${lang}: remembered line and station are kept`, v[0] === line.id && v[1] === station && (await tag(p, 'remembered')) === 2, JSON.stringify(v.slice(0, 2)));
      check(`T3 ${lang}: the time default (${name(shiftB)}) is selected, not the remembered ${name(shiftA)}`, v[2] === shiftB && (await tag(p, 'timeDefault')) === 1, name(v[2]));
      check(`T3 ${lang}: the remembered shift is shown as a hint only`, help.includes(stem(tr(lang, 'shiftLastUsed'))) && help.includes(name(shiftA).split(' ').slice(1).join(' ')), help);
      if (lang === 'ar') await p.screenshot({ path: path.join(OUT, 't3-remembered-hint-ar.png') });
      if (lang === 'en') await p.screenshot({ path: path.join(OUT, 't3-remembered-hint-en.png') });
      await d.browser.close();
    }
  });

  // ---------------------------------------------------------------------------------------------------------- T4
  await part('T4 an unverifiable remembered shift is not selected', async () => {
    // (a) lookup over the 3 s limit
    let d = await device(); let p = d.page;
    await login(p, 'QI-0417'); await remember(p, shiftA);
    await holdLookups(p, () => true, 5000);
    // the page records, with its own clock, when the shift help text changes (Playwright polling would add delay)
    await d.ctx.addInitScript(() => {
      window.__help = [];
      new MutationObserver(() => {
        const h = document.querySelector('main [data-shift-help]');
        const txt = h ? h.textContent : '';
        if (window.__help[window.__help.length - 1]?.[1] !== txt) window.__help.push([performance.now(), txt]);
      }).observe(document, { subtree: true, childList: true, characterData: true });
    });
    await p.goto(L.BASE + '/defects/new'); // no wait for network idle: the held request would delay it
    await p.locator('main [data-shift-help]').filter({ hasText: stem(tr('en', 'shiftUnverified')) }).waitFor({ timeout: 6000 });
    const help = await p.evaluate(() => window.__help);
    const tChecking = help.find((x) => x[1].includes('Checking'))?.[0];
    const tStop = help.find((x) => x[1].includes('could not be checked'))?.[0];
    const waited = Math.round(tStop - tChecking);
    check('T4 lookup over 3 s: the form stops waiting at the 3 s limit and leaves the shift empty', (await values(p))[2] === '' && waited >= 2900 && waited <= 3300, `"Checking" shown for ${waited} ms (limit 3000 ms)`);
    check('T4 lookup over 3 s: the reason and the remembered hint are shown', (await shiftHelp(p)).includes(stem(tr('en', 'shiftLastUsed'))), await shiftHelp(p));
    await p.waitForTimeout(3000); // the held answer arrives now
    check('T4 the answer that arrives after the limit is ignored', (await values(p))[2] === '' && (await tag(p, 'timeDefault')) === 0, name((await values(p))[2]) || 'empty');
    // the review waits while a lookup is pending, never more than the limit
    await p.unrouteAll({ behavior: 'ignoreErrors' });
    await holdLookups(p, () => true, 1500);
    await timeInput(p).fill(t16); await p.waitForTimeout(50);
    await sel(p).nth(3).selectOption({ index: 2 });
    const r0 = Date.now();
    await p.getByRole('button', { name: /Review and submit/ }).click();
    await p.locator('dialog[open]').waitFor({ timeout: 4000 });
    const rw = Date.now() - r0;
    const shown = await p.locator('dialog[open] [data-review-shift]').getAttribute('data-review-shift');
    check('T4 "Review" tapped during a lookup waits for its answer, then opens with that shift', shown === shiftB && rw >= 1000 && rw < 3800, `${rw} ms, ${name(shown)}`);
    await d.browser.close();

    // (b) offline, with the catalogue in memory
    d = await device(); p = d.page;
    await login(p, 'QI-0417'); await remember(p, shiftA);
    await go(p, '/defects/new'); // catalogue loaded and cached in memory
    await p.locator('main a[href="/defects"]').first().click().catch(() => {}); await p.waitForTimeout(300);
    if (!/\/defects$/.test(p.url())) { await p.evaluate(() => history.back()); await p.waitForTimeout(300); }
    await d.ctx.setOffline(true); await p.waitForTimeout(400);
    const n0 = d.lookups.length;
    await p.locator('main a[href="/defects/new"]').first().click(); await p.waitForURL(/defects\/new/); await p.waitForTimeout(1200);
    const v = await values(p);
    check('T4 offline: remembered line and station kept, shift not selected', v[0] === line.id && v[1] === station && v[2] === '', JSON.stringify(v.slice(0, 3)));
    check('T4 offline: no lookup is attempted and the reason is shown at once', d.lookups.length === n0 && (await shiftHelp(p)).includes(stem(tr('en', 'shiftUnverified'))), await shiftHelp(p));
    await p.screenshot({ path: path.join(OUT, 't4-offline-unverified-en.png') });
    await d.ctx.setOffline(false);
    await d.browser.close();

    // (c) no single shift: a temporary overlapping shift at Oran (10:00-11:00)
    L.db('temp_shift', { action: 'add' });
    try {
      d = await device(); p = d.page;
      await login(p, 'QI-0417'); await remember(p, shiftA);
      await go(p, '/defects/new');
      await timeInput(p).fill(await yesterdayAt(p, 10, 30)); await p.waitForTimeout(1000);
      check('T4 overlap: no shift is selected; "several shifts cover" and the hint are shown', (await values(p))[2] === '' && (await shiftHelp(p)).includes(stem(tr('en', 'shiftSeveralCover'))) && (await shiftHelp(p)).includes(stem(tr('en', 'shiftLastUsed'))), await shiftHelp(p));
      await sel(p).nth(3).selectOption({ index: 2 });
      await p.getByRole('button', { name: /Review and submit/ }).click(); await p.waitForTimeout(600);
      check('T4 overlap: the report cannot be reviewed without a shift (still required)', (await p.locator('dialog[open]').count()) === 0 && (await sel(p).nth(2).getAttribute('aria-invalid')) === 'true');
      await d.browser.close();
    } finally { L.db('temp_shift', { action: 'remove' }); }
  });

  // ------------------------------------------------------------------------------------------------------ T5, T6
  await part('T5 manual selection kept; T6 time edits re-run the lookup', async () => {
    const d = await device(); const p = d.page;
    await login(p, 'QI-0417'); await forget(p);
    await go(p, '/defects/new');
    check('T6 no lookup before a line is chosen (no line is inferred)', d.lookups.length === 0, `${d.lookups.length}`);
    await timeInput(p).fill(t08); await sel(p).nth(0).selectOption(line.id); await p.waitForTimeout(900);
    const n1 = d.lookups.length;
    check('T6 choosing the line runs one lookup for that line and time', n1 === 1 && d.lookups[0].line === line.id && (await values(p))[2] === shiftA, `${n1} lookups, ${name((await values(p))[2])}`);
    await timeInput(p).fill(t16); await p.waitForTimeout(900);
    check('T6 editing the time runs one new lookup and moves the time default', d.lookups.length === n1 + 1 && (await values(p))[2] === shiftB && (await tag(p, 'timeDefault')) === 1, `${d.lookups.length - n1} new, ${name((await values(p))[2])}`);
    // T5: the reporter chooses A, then moves the time back into B
    await sel(p).nth(2).selectOption(shiftA); await p.waitForTimeout(200);
    await timeInput(p).fill(await yesterdayAt(p, 17)); await p.waitForTimeout(900);
    const help = await shiftHelp(p);
    check('T5 the reporter\'s shift is kept after a time edit', (await values(p))[2] === shiftA && (await tag(p, 'timeDefault')) === 0, name((await values(p))[2]));
    check('T5 the disagreeing answer is shown as a notice, not applied', help.includes(stem(tr('en', 'shiftDisagree'))) && help.includes(name(shiftB)), help);
    await p.screenshot({ path: path.join(OUT, 't5-manual-kept-notice-en.png') });
    await d.browser.close();
  });

  // ------------------------------------------------------------------------------------------------- T7, T8, T9
  await part('T7 frozen review; T8 request equals review; T9 Change shift', async () => {
    const d = await device(); const p = d.page;
    await login(p, 'QI-0417'); await forget(p);
    await go(p, '/defects/new');
    await timeInput(p).fill(t16); await sel(p).nth(0).selectOption(line.id); await p.waitForTimeout(900);
    await sel(p).nth(1).selectOption(station);
    await sel(p).nth(3).selectOption({ index: 3 });
    await p.locator('main textarea').fill(`NF5 stage 1 ${RUN}`);
    await p.getByRole('button', { name: /Increase quantity/ }).click();
    await p.locator('main [role=radio]').nth(1).click(); // severity chosen by hand
    const snapshot = async () => p.evaluate(() => ({
      selects: [...document.querySelectorAll('main select')].map((s) => s.value),
      time: document.querySelector('main input[type=datetime-local]').value,
      text: [...document.querySelectorAll('main input:not([type=file]):not([type=datetime-local]), main textarea')].map((i) => i.value),
      sev: [...document.querySelectorAll('main [role=radio]')].map((r) => r.getAttribute('aria-checked')).join(','),
    }));
    const before = await snapshot();
    await p.getByRole('button', { name: /Review and submit/ }).click(); await p.locator('dialog[open]').waitFor();
    const reviewText = await p.locator('dialog[open]').innerText();
    const reviewedShift = await p.locator('dialog[open] [data-review-shift]').getAttribute('data-review-shift');
    // T9: Change shift
    await p.getByRole('button', { name: /^Change shift$/ }).click(); await p.waitForTimeout(400);
    const focused = await p.evaluate(() => document.activeElement?.getAttribute('name'));
    const after = await snapshot();
    check('T9 "Change shift" closes the review and moves focus to the shift field', (await p.locator('dialog[open]').count()) === 0 && focused === 'shiftId', `focus ${focused}`);
    check('T9 every other value is kept (line, station, shift, code, category, time, lot, title, description, quantity, severity)', JSON.stringify(before) === JSON.stringify(after), JSON.stringify(after).slice(0, 160));
    await sel(p).nth(2).selectOption(shiftA); await p.waitForTimeout(300);
    await p.getByRole('button', { name: /Review and submit/ }).click(); await p.locator('dialog[open]').waitFor();
    const reviewed2 = await p.locator('dialog[open] [data-review-shift]').getAttribute('data-review-shift');
    check('T9 after changing the shift, the review shows the new shift', reviewedShift === shiftB && reviewed2 === shiftA, `${name(reviewedShift)} → ${name(reviewed2)}`);
    // T7: change the form behind the open review (as a late update would); the review and the payload must not move
    const frozenText = await p.locator('dialog[open]').innerText();
    await setInputValue(p, 'main input[type=datetime-local]', await yesterdayAt(p, 9));
    await p.evaluate(() => { const s = document.querySelectorAll('main select')[2]; s.value = s.options[1].value; s.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.waitForTimeout(900);
    const behind = await values(p);
    check('T7 setup: the form behind the review did change', behind[2] !== shiftA || (await timeInput(p).inputValue()) !== t16, `${name(behind[2])} ${await timeInput(p).inputValue()}`);
    check('T7 the open review does not change', (await p.locator('dialog[open]').innerText()) === frozenText);
    const n = d.posts.length;
    await p.getByRole('button', { name: /Submit report/ }).click();
    await p.waitForURL(/defects\/submitted\//, { timeout: 8000 });
    const body = JSON.parse(d.posts[n]);
    check('T8 the request carries the reviewed shift', body.shiftId === shiftA, name(body.shiftId));
    check('T8 the request carries the reviewed detection time, not the later edit', body.detectedAt === (await iso(p, t16)), body.detectedAt);
    check('T8 the request carries the reviewed line, station, code, quantity and description', body.lineId === line.id && body.station === station && frozenText.includes(body.code) && body.quantity === 2 && body.description === `NF5 stage 1 ${RUN}`, `${body.station} ${body.code} ${body.quantity}`);
    const ref = (p.url().match(/DEF-\d{4}-\d{4}/) || [])[0];
    const det = (await L.api(p, 'GET', `/defects/${ref}`)).json;
    check('T8 the saved defect has the reviewed shift and time', det.shift?.id === shiftA && det.detectedAt?.slice(0, 16) === body.detectedAt.slice(0, 16), `${ref} ${det.shift?.name} ${det.detectedAt}`);
    info('first review text', reviewText.replace(/\s+/g, ' ').slice(0, 200));
    await d.browser.close();
  });

  // --------------------------------------------------------------------------------------------------------- T10
  await part('T10 multi-site reporter: never another site\'s shift', async () => {
    const old = L.db('set_sites', { workId: 'QI-0417', sites: ['DZ-ORN', 'DZ-ALG'] });
    try {
      const d = await device(); const p = d.page;
      await login(p, 'QI-0417'); await forget(p);
      const mcat = (await L.api(p, 'GET', '/defects/catalogue')).json;
      const oran = mcat.lines.find((l) => l.id === line.id);
      const alg = mcat.lines.find((l) => /SMT|TEST|THT/.test(l.name) || !cat.lines.some((x) => x.id === l.id));
      check('T10 setup: the catalogue holds lines of both sites', !!oran && !!alg, `${mcat.lines.length} lines`);
      const t02 = await yesterdayAt(p, 2);
      const a02 = await iso(p, t02);
      const oranAt02 = (await L.api(p, 'GET', `/defects/shift-at?line=${oran.id}&at=${encodeURIComponent(a02)}`)).json.shiftId;
      const algAt02 = (await L.api(p, 'GET', `/defects/shift-at?line=${alg.id}&at=${encodeURIComponent(a02)}`)).json.shiftId;
      check('T10 setup: at 02:00 Oran has one shift and Alger none', !!oranAt02 && algAt02 === null, `${oranAt02} / ${algAt02}`);
      const n0 = d.lookups.length;
      await holdLookups(p, (u) => u.searchParams.get('line') === oran.id, 2000); // the Oran answer is late
      await go(p, '/defects/new');
      await timeInput(p).fill(t02);
      await sel(p).nth(0).selectOption(oran.id); await p.waitForTimeout(500);
      await sel(p).nth(0).selectOption(alg.id); await p.waitForTimeout(900);
      const mid = (await values(p))[2];
      await p.waitForTimeout(2200); // the Oran answer arrives
      const end = (await values(p))[2];
      const sent = d.lookups.slice(n0).map((x) => x.line);
      check('T10 each lookup names the line the reporter chose, in order (no inferred line)', sent.length === 2 && sent[0] === oran.id && sent[1] === alg.id, JSON.stringify(sent.map((x) => mcat.lines.find((l) => l.id === x)?.name)));
      check('T10 on the Alger line at 02:00, no shift is selected ("no shift covers")', mid === '' && (await shiftHelp(p)).includes(stem(tr('en', 'shiftNoneCovers'))), mid || 'empty');
      check('T10 the late Oran answer is not applied to the Alger line', end === '' && end !== oranAt02, end || 'empty');
      await d.browser.close();
    } finally { L.db('set_sites', { workId: 'QI-0417', sites: old.sites, default: old.default }); }
  });

  // --------------------------------------------------------------------------------------------------------- T11
  await part('T11 inspection-linked reports are unchanged', async () => {
    const d = await device(); const p = d.page;
    await login(p, 'QI-0417');
    const ins = await L.newInspection(p, `LOT-NF5-${RUN}`);
    const ch = ins.chars[0];
    const r = await L.api(p, 'PUT', `/inspections/${ins.ref}/results`, { unit: 1, characteristicId: ch.id, expectedVersion: 0, value: (ch.usl ?? 20.2) + 1 });
    check('T11 setup: a failed result', r.status < 300, String(r.status));
    const ctx = (await L.api(p, 'GET', `/defects/inspection-context?inspection=${ins.ref}&unit=1&characteristic=${ch.id}`)).json;
    await go(p, `/inspections/${ins.ref}/execute?unit=1`);
    await p.locator('main button', { hasText: ch.name }).first().click(); await p.waitForTimeout(300);
    await p.locator('main a, main button', { hasText: /Log defect/ }).first().click();
    await p.waitForURL(/defects\/new/); await p.waitForLoadState('networkidle'); await p.waitForTimeout(800);
    check('T11 no shift lookup on an inspection-linked report', d.lookups.length === 0, `${d.lookups.length}`);
    check('T11 the inherited context is shown read-only (no line, station or shift selects)', (await p.locator('main select').count()) >= 1 && (await p.locator('main .ctxbar').count()) === 2);
    await p.getByRole('button', { name: /Review and submit/ }).click(); await p.locator('dialog[open]').waitFor();
    check('T11 the review shows the inspection\'s shift, and has no "Change shift"', (await p.locator('dialog[open] [data-review-shift]').getAttribute('data-review-shift')) === ctx.shift.id && (await p.getByRole('button', { name: /^Change shift$/ }).count()) === 0);
    const n = d.posts.length;
    await p.getByRole('button', { name: /Submit report/ }).click(); await p.waitForURL(/defects\/submitted\//, { timeout: 8000 });
    const body = JSON.parse(d.posts[n]);
    check('T11 the request carries the inspection link and its shift', body.inspectionId === ins.ref && body.shiftId === ctx.shift.id && body.source === 'INSPECTION', `${body.inspectionId} ${body.source}`);
    await d.browser.close();
  });

  // ------------------------------------------------------------------------------------------- T12, T13, T14
  const pendingGone = async (p) => !(await shiftHelp(p)).includes(stem(tr('en', 'shiftChecking')));
  await part('T12 A answered, B delayed, back to A', async () => {
    const d = await device(); const p = d.page;
    await login(p, 'QI-0417'); await forget(p);
    const a16 = await iso(p, t16);
    await holdLookups(p, (u) => u.searchParams.get('at') === a16, 6000);
    await go(p, '/defects/new');
    await timeInput(p).fill(t08); await sel(p).nth(0).selectOption(line.id); await p.waitForTimeout(900);
    check('T12 setup: A (08:00) answered, its default selected', (await values(p))[2] === shiftA && (await tag(p, 'timeDefault')) === 1);
    await timeInput(p).fill(t16); await p.waitForTimeout(700);
    check('T12 setup: B (16:00) is being checked', (await shiftHelp(p)).includes(stem(tr('en', 'shiftChecking'))));
    const n = d.lookups.length;
    await timeInput(p).fill(t08); await p.waitForTimeout(900);
    check('T12 back to A: A is asked again and the "checking" state ends', d.lookups.length === n + 1 && (await pendingGone(p)), `${d.lookups.length - n} new lookup(s); help "${await shiftHelp(p)}"`);
    check('T12 back to A: A\'s default is selected', (await values(p))[2] === shiftA && (await tag(p, 'timeDefault')) === 1, name((await values(p))[2]));
    await sel(p).nth(1).selectOption(station); await sel(p).nth(3).selectOption({ index: 2 });
    const r0 = Date.now();
    await p.getByRole('button', { name: /Review and submit/ }).click();
    const opened = await p.locator('dialog[open]').waitFor({ timeout: 3500 }).then(() => true).catch(() => false);
    check('T12 Review opens normally (well within the 3 s limit), with A\'s shift', opened && (await p.locator('dialog[open] [data-review-shift]').getAttribute('data-review-shift')) === shiftA, `${opened ? Date.now() - r0 : 'not opened'} ms`);
    await p.waitForTimeout(5500); // B's held answer arrives now, while the review is open
    check('T12 B\'s late answer changes nothing (review still shows A)', (await p.locator('dialog[open] [data-review-shift]').getAttribute('data-review-shift')) === shiftA);
    await p.getByRole('button', { name: /Back to edit/ }).click(); await p.waitForTimeout(900);
    check('T12 after the review closes: still A, nothing pending', (await values(p))[2] === shiftA && (await pendingGone(p)));
    await d.browser.close();
  });

  await part('T13 A answered, B times out, back to A', async () => {
    const d = await device(); const p = d.page;
    await login(p, 'QI-0417'); await forget(p);
    const a16 = await iso(p, t16);
    await holdLookups(p, (u) => u.searchParams.get('at') === a16, 6000);
    await go(p, '/defects/new');
    await timeInput(p).fill(t08); await sel(p).nth(0).selectOption(line.id); await p.waitForTimeout(900);
    await timeInput(p).fill(t16); await p.waitForTimeout(3600);
    check('T13 setup: B timed out, the default is cleared with the timeout message', (await values(p))[2] === '' && (await shiftHelp(p)).includes(stem(tr('en', 'shiftUnverified'))), await shiftHelp(p));
    await timeInput(p).fill(t08); await p.waitForTimeout(900);
    check('T13 back to A: A\'s default is restored', (await values(p))[2] === shiftA && (await tag(p, 'timeDefault')) === 1, name((await values(p))[2]) || 'empty');
    check('T13 back to A: the stale timeout message is gone, nothing pending', !(await shiftHelp(p)).includes(stem(tr('en', 'shiftUnverified'))) && (await pendingGone(p)), `help "${await shiftHelp(p)}"`);
    await d.browser.close();
  });

  await part('T14 a pending Review is cancelled when the time or the line changes', async () => {
    for (const what of ['time', 'line']) {
      const d = await device(); const p = d.page;
      await login(p, 'QI-0417'); await forget(p);
      await holdLookups(p, () => true, 2000); // every answer takes 2 s
      await go(p, '/defects/new');
      await timeInput(p).fill(t08); await sel(p).nth(0).selectOption(line.id); await p.waitForTimeout(2600);
      await sel(p).nth(1).selectOption(station); await sel(p).nth(3).selectOption({ index: 2 });
      await timeInput(p).fill(t16); await p.waitForTimeout(500); // a lookup is pending
      await p.getByRole('button', { name: /Review and submit/ }).click(); await p.waitForTimeout(300);
      const waiting = await p.locator('main form button[type=submit] .spin').count();
      const other = cat.lines.find((l) => l.id !== line.id && (cat.stations[l.id] ?? []).length);
      if (what === 'time') await timeInput(p).fill(await yesterdayAt(p, 17));
      else await sel(p).nth(0).selectOption(other.id);
      await p.waitForTimeout(4500); // longer than the lookup and the limit
      check(`T14 ${what} changed while Review waited: the review does not open by itself`, waiting === 1 && (await p.locator('dialog[open]').count()) === 0, `waiting spinner ${waiting}, dialog ${await p.locator('dialog[open]').count()}`);
      check(`T14 ${what}: the Review button is no longer waiting, and nothing is pending`, (await p.locator('main form button[type=submit] .spin').count()) === 0 && (await pendingGone(p)));
      if (what === 'time') {
        await p.getByRole('button', { name: /Review and submit/ }).click();
        const ok = await p.locator('dialog[open]').waitFor({ timeout: 3500 }).then(() => true).catch(() => false);
        check('T14 a new Review tap opens the review for the current values', ok && (await p.locator('dialog[open] [data-review-shift]').getAttribute('data-review-shift')) === (await values(p))[2]);
      }
      await d.browser.close();
    }
  });

  // --------------------------------------------------------------------------------------------------------- T15
  await part('T15 online and offline transitions never leave the lookup pending', async () => {
    const d = await device(); const p = d.page;
    await login(p, 'QI-0417'); await forget(p);
    await go(p, '/defects/new');
    await timeInput(p).fill(t08); await sel(p).nth(0).selectOption(line.id); await p.waitForTimeout(900);
    const n0 = d.lookups.length;
    await d.ctx.setOffline(true); await p.waitForTimeout(800);
    check('T15 going offline after the answer: the verified default stays, nothing pending, no new request', (await values(p))[2] === shiftA && (await pendingGone(p)) && d.lookups.length === n0, `${name((await values(p))[2])}`);
    await timeInput(p).fill(t16); await p.waitForTimeout(800);
    check('T15 offline time edit: no request, default cleared, "could not be checked", not pending', d.lookups.length === n0 && (await values(p))[2] === '' && (await shiftHelp(p)).includes(stem(tr('en', 'shiftUnverified'))) && (await pendingGone(p)));
    await d.ctx.setOffline(false); await p.waitForTimeout(1200);
    check('T15 back online: the current time is asked again and its default is set', d.lookups.length === n0 + 1 && (await values(p))[2] === shiftB && (await pendingGone(p)), name((await values(p))[2]) || 'empty');
    // offline while a lookup is in flight
    await p.unrouteAll({ behavior: 'ignoreErrors' });
    await holdLookups(p, () => true, 5000);
    await timeInput(p).fill(t08); await p.waitForTimeout(500);
    await d.ctx.setOffline(true); await p.waitForTimeout(800);
    check('T15 offline during a lookup: it stops at once (not pending), the reporter chooses', (await pendingGone(p)) && (await values(p))[2] === '', `help "${await shiftHelp(p)}"`);
    await p.waitForTimeout(5000);
    check('T15 the in-flight answer arriving later changes nothing', (await values(p))[2] === '' && (await pendingGone(p)));
    await d.ctx.setOffline(false); await p.waitForTimeout(400);
    await p.unrouteAll({ behavior: 'ignoreErrors' }); await p.waitForTimeout(1200);
    check('T15 never pending at the end', await pendingGone(p), `help "${await shiftHelp(p)}"`);
    await d.browser.close();
  });

  // --------------------------------------------------------------------------------------------------------- T16
  await part('T16 a shift of another site than the line\'s: kept, shown disabled, Review refused', async () => {
    const old = L.db('set_sites', { workId: 'QI-0417', sites: ['DZ-ORN', 'DZ-ALG'] });
    try {
      for (const lang of ['en', 'fr', 'ar']) {
        const d = await device(lang); const p = d.page;
        await login(p, 'QI-0417'); await forget(p);
        const mcat = (await L.api(p, 'GET', '/defects/catalogue')).json;
        const alg = mcat.lines.find((l) => !cat.lines.some((x) => x.id === l.id));
        await go(p, '/defects/new');
        await timeInput(p).fill(await yesterdayAt(p, 10));
        await sel(p).nth(0).selectOption(line.id); await p.waitForTimeout(900);
        await sel(p).nth(2).selectOption(shiftA); await p.waitForTimeout(200); // Oran shift, chosen by hand
        await sel(p).nth(0).selectOption(alg.id); await p.waitForTimeout(900); // Alger line: the shift is kept (D35)
        await sel(p).nth(1).selectOption(mcat.stations[alg.id][0]); await sel(p).nth(3).selectOption({ index: 2 });
        const fieldText = () => p.evaluate(() => { const s = document.querySelectorAll('main select')[2]; let f = s.parentElement; while (f && !f.querySelector('label')) f = f.parentElement; return f.innerText.replace(/\s+/g, ' '); });
        const extra = () => p.evaluate(() => { const o = document.querySelectorAll('main select')[2].querySelector('option[data-other-site]'); return o ? { value: o.value, disabled: o.disabled, text: o.textContent } : null; });
        const invalid = () => p.evaluate(() => document.querySelectorAll('main select')[2].getAttribute('aria-invalid'));
        const dialogOpen = () => p.locator('dialog[open]').count();
        const oranSite = mcat.sites.find((x) => x.id === mcat.shifts.find((y) => y.id === shiftA).siteId).name;
        const shiftAName = mcat.shifts.find((y) => y.id === shiftA).name;
        const want = tr(lang, 'shiftOtherSite').replace('{site}', oranSite);
        // 1. the Oran shift is still the value, shown as a disabled option labelled with its site
        const kept = (await values(p))[2] === shiftA;
        const ex = await extra();
        check(`T16 ${lang}: the cross-site shift stays selected, shown as a disabled option labelled with its site`, kept && ex && ex.value === shiftA && ex.disabled && ex.text === tr(lang, 'shiftOtherSiteOption').replace('{shift}', shiftAName).replace('{site}', oranSite), JSON.stringify(ex));
        // 2. the field says why (not "Required") and is marked invalid
        const field = await fieldText();
        check(`T16 ${lang}: the shift field shows the other-site message, not "Required", and is aria-invalid`, field.includes(want) && !field.includes(tr(lang, 'required')) && (await invalid()) === 'true', field.slice(-180));
        await p.screenshot({ path: path.join(OUT, `t16-wrong-site-message-${lang}.png`) });
        // 3. Review is refused before anything is frozen: no review, no POST
        await p.locator('main form button[type=submit]').click(); await p.waitForTimeout(800);
        check(`T16 ${lang}: Review does not open and nothing is sent`, (await dialogOpen()) === 0 && d.posts.length === 0, `dialog ${await dialogOpen()}, posts ${d.posts.length}`);
        // 5. back to the Oran line: the error clears and the value is unchanged
        await sel(p).nth(0).selectOption(line.id); await p.waitForTimeout(900);
        const back = await values(p);
        check(`T16 ${lang}: back on the shift's own site, the error clears and the shift is unchanged`, back[2] === shiftA && !(await fieldText()).includes(want) && (await extra()) === null && (await invalid()) !== 'true', JSON.stringify(back.slice(0, 3)));
        // 4. on the Alger line, choosing an Alger shift removes the error and the disabled option; Review opens
        await sel(p).nth(0).selectOption(alg.id); await p.waitForTimeout(900);
        await sel(p).nth(1).selectOption(mcat.stations[alg.id][0]);
        const algShift = mcat.shifts.find((x) => x.siteId === alg.siteId);
        await sel(p).nth(2).selectOption(algShift.id); await p.waitForTimeout(400);
        check(`T16 ${lang}: choosing a shift of the line's site removes the message and the disabled option`, !(await fieldText()).includes(want) && (await extra()) === null && (await invalid()) !== 'true');
        await p.locator('main form button[type=submit]').click(); await p.waitForTimeout(800);
        check(`T16 ${lang}: Review then opens`, (await dialogOpen()) === 1);
        await d.browser.close();
      }
      // the server contract is unchanged: a cross-site pair sent directly is refused with invalid_choice
      {
        const d = await device('en'); const p = d.page;
        await login(p, 'QI-0417');
        const mcat = (await L.api(p, 'GET', '/defects/catalogue')).json;
        const alg = mcat.lines.find((l) => !cat.lines.some((x) => x.id === l.id));
        const r = await L.api(p, 'POST', '/defects', { source: 'ROUTINE_OPERATION', inspectionId: null, unit: null, characteristicId: null, lotCode: null, lineId: alg.id, station: mcat.stations[alg.id][0], shiftId: shiftA, detectedAt: new Date(Date.now() - 3600e3).toISOString(), code: cat.codes[0].code, title: 'x', description: '', suggestedCategoryId: null, severity: 'MINOR', quantity: 1, locationZoneId: null, attachmentIds: [] }, { 'Idempotency-Key': crypto.randomUUID() });
        check('T16 contract: the server answers 400 with errors.shiftId = ["invalid_choice"]', r.status === 400 && r.json.errors?.shiftId?.[0] === 'invalid_choice', JSON.stringify(r.json));
        await d.browser.close();
      }
      // a missing shift still says "Required" (the mapping is for invalid_choice only)
      const d = await device('en'); const p = d.page;
      await login(p, 'QI-0417'); await forget(p);
      const r = await L.api(p, 'POST', '/defects', { source: 'ROUTINE_OPERATION', inspectionId: null, unit: null, characteristicId: null, lotCode: null, lineId: line.id, station, shiftId: '', detectedAt: new Date(Date.now() - 3600e3).toISOString(), code: cat.codes[0].code, title: 'x', description: '', suggestedCategoryId: null, severity: 'MINOR', quantity: 1, locationZoneId: null, attachmentIds: [] }, { 'Idempotency-Key': crypto.randomUUID() });
      check('T16 a missing shift is still the server code "required" (unchanged)', r.status === 400 && r.json.errors?.shiftId?.[0] === 'required', JSON.stringify(r.json.errors));
      await d.browser.close();
    } finally { L.db('set_sites', { workId: 'QI-0417', sites: old.sites, default: old.default }); }
  });

  L.summary();
})();
