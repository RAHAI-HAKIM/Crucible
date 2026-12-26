// F5 corrections C1–C3 (after the F5 acceptance audit). Live mode against a scratch database.
//   C1  defect history in en, fr and ar: event names, severity, category, process area, recurrence; no raw codes
//   C2  44 px hit areas on F5 screens at tablet width and on touch screens; no overlap or overflow; desktop
//       and phone layouts; F4 pages unchanged at desktop. Optional: E2E_BASE_PRE = the pre-change frontend.
//   C3  actions to log a defect from a failed check and in routine operation; remembered line, station and
//       shift per user (line change, site change, sign-out, user switch, first use, tampered storage)
// Run: POSTGRES_DB=crucible_e2e node f5-corrections.js [C1|C2|C3]
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const L = require('./lib');
const { check } = L;

const RUN = Date.now().toString(36).slice(-4).toUpperCase();
const PRE = process.env.E2E_BASE_PRE || '';
const OUT = process.env.E2E_OUT || path.resolve(__dirname, '..', 'reports', 'f5-corrections');
fs.mkdirSync(OUT, { recursive: true });
const only = process.argv[2];
const info = (...a) => console.log('  info', ...a);
const go = async (p, url, base = L.BASE) => { await p.goto(base + url); await p.waitForLoadState('networkidle'); await p.waitForTimeout(700); };
const text = async (p, sel = 'main') => (await p.locator(sel).innerText().catch(() => '')).replace(/\s+/g, ' ');
const part = async (name, fn) => {
  if (only && !name.startsWith(only)) return;
  console.log(`\n## ${name}`);
  try { await fn(); } catch (e) { check(`${name}: ran to the end`, false, e.message.split('\n')[0]); }
};

// translations straight from the locale files, so the checks follow the real dictionaries
const FE = process.env.CRUCIBLE_FRONTEND_DIR || '/mnt/project-files/crucible/frontend';
const LOC = Object.fromEntries(['en', 'fr', 'ar'].map((l) => [l, fs.readFileSync(path.join(FE, 'src/i18n/locales', `${l}.ts`), 'utf8')]));
const tr = (l, block, k) => {
  const src = LOC[l];
  const i = src.indexOf(`${block}: {`);
  const m = src.slice(i).match(new RegExp(`\\b${k}: (['"])(.*?)\\1`));
  if (i < 0 || !m) throw new Error(`no ${l} ${block}.${k}`);
  return m[2];
};

async function device(locale, opts = {}) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ locale, viewport: { width: 800, height: 1280 }, ...opts });
  await ctx.addInitScript((l) => { if (!localStorage.getItem('crucible.locale')) localStorage.setItem('crucible.locale', JSON.stringify(l)); }, locale);
  const page = await ctx.newPage();
  return { browser, ctx, page };
}
const setLocale = async (p, l) => { await p.evaluate((x) => localStorage.setItem('crucible.locale', JSON.stringify(x)), l); };
async function login(p, workId, base = L.BASE) {
  await p.goto(`${base}/accounts/login/`);
  await p.fill('input[name=work_id]', workId);
  await p.fill('input[name=password]', 'demo-password-2026');
  await Promise.all([p.waitForLoadState('networkidle'), p.click('button[type=submit], input[type=submit]')]);
  await p.waitForTimeout(800);
}

async function apiDefect(p, title, pick = {}) {
  const cat = (await L.api(p, 'GET', '/defects/catalogue')).json;
  const line = pick.line ?? cat.lines[0];
  const body = {
    source: 'ROUTINE_OPERATION', inspectionId: null, unit: null, characteristicId: null, lotCode: null,
    lineId: line.id, station: cat.stations[line.id][0], shiftId: cat.shifts[0].id,
    detectedAt: new Date(Date.now() - 5 * 60000).toISOString(), code: pick.code ?? cat.codes[1].code, title,
    description: 'C1 history', suggestedCategoryId: null, severity: 'MAJOR', quantity: 1, locationZoneId: null, attachmentIds: [],
  };
  const r = await L.api(p, 'POST', '/defects', body, { 'Idempotency-Key': crypto.randomUUID() });
  if (r.status !== 201) throw new Error(`create defect ${r.status} ${JSON.stringify(r.json)}`);
  return { ref: r.json.reference, cat };
}

// ------------------------------------------------------------------------------------------------- C2 helpers
const CONTROLS = 'main button, main a[href], main select, main input:not([type=hidden]), main textarea, header button, header a[href], [role=tab]';
/** Every visible control: its box, and whether 5 points inside its box hit the control itself. */
const measure = (p, scope = null) => p.evaluate(async ([sel, scope]) => {
  const out = [];
  for (const e of document.querySelectorAll(scope ? `${scope} :is(button, a[href], select, input:not([type=hidden]), textarea)` : sel)) {
    const s = getComputedStyle(e);
    let r = e.getBoundingClientRect();
    if (r.width <= 2 || r.height <= 2 || s.visibility === 'hidden' || s.display === 'none' || e.closest('[aria-hidden=true],[hidden],[inert]')) continue;
    if (e.matches('input[type=file]') && (s.opacity === '0' || r.width < 4)) continue;
    // a sticky header or a floating button may pass over a control while the page scrolls; a control counts as
    // covered only when no scroll position (centre, top, bottom) leaves all its points free
    let misses = 99;
    for (const block of ['center', 'start', 'end']) {
      e.scrollIntoView({ block, inline: 'center' });
      await new Promise((res) => requestAnimationFrame(res));
      r = e.getBoundingClientRect();
      // centre and the middle of each edge, 4 px inside (corners are rounded, and hit testing follows the rounding)
      const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
      const pts = [[cx, cy], [r.left + 4, cy], [r.right - 4, cy], [cx, r.top + 4], [cx, r.bottom - 4]];
      misses = Math.min(misses, pts.filter(([x, y]) => { const h = document.elementFromPoint(x, y); return !(h && (h === e || e.contains(h))); }).length);
      if (!misses) break;
    }
    const name = (e.getAttribute('aria-label') || e.textContent || e.getAttribute('name') || e.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim().slice(0, 22);
    out.push({ tag: e.tagName.toLowerCase(), name, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, misses });
  }
  window.scrollTo(0, 0);
  return out;
}, [CONTROLS, scope]);
const overflow = (p) => p.evaluate(() => ({ doc: document.documentElement.scrollWidth - window.innerWidth, main: (() => { const m = document.querySelector('main'); return m ? m.scrollWidth - m.clientWidth : 0; })() }));
const small = (list) => list.filter((c) => c.w < 44 || c.h < 44);
const fmt = (list) => list.slice(0, 8).map((c) => `${c.tag}:${c.name}:${c.w}x${c.h}`).join(' | ');

async function failedResult(p) {
  const ins = await L.newInspection(p, `LOT-C3-${RUN}${Math.floor(Math.random() * 90 + 10)}`);
  const ch = ins.chars[0];
  const r = await L.api(p, 'PUT', `/inspections/${ins.ref}/results`, { unit: 1, characteristicId: ch.id, expectedVersion: 0, value: (ch.usl ?? 20.2) + 1 });
  if (r.status >= 300) throw new Error(`failed result ${r.status}`);
  return { ins, ch };
}

(async () => {
  // ------------------------------------------------------------------------------------------------------ C1
  await part('C1 defect history in en, fr and ar', async () => {
    const d = await device('en'); const p = d.page;
    await login(p, 'QI-0417');
    const cat0 = (await L.api(p, 'GET', '/defects/catalogue')).json;
    // three reports of one code at one station: the third is flagged (spec F9 rule)
    let x;
    for (let i = 0; i < 3; i++) x = await apiDefect(p, `C1 ${RUN} ${i}`);
    const flagged = (await L.api(p, 'GET', `/defects/${x.ref}`)).json;
    check('C1 setup: the defect is flagged as a possible recurrence', flagged.recurrence === 'POSSIBLE', flagged.recurrence);
    await L.signOut(p); await login(p, 'QM-0102');
    const lines = cat0.lines;
    const area = lines[1] ?? lines[0];
    const dim = cat0.categories[0]; const other = cat0.categories[1];
    let det = (await L.api(p, 'GET', `/defects/${x.ref}`)).json;
    let r = await L.api(p, 'POST', `/defects/${x.ref}/triage`, { severity: 'MINOR', categoryId: dim.id, processAreaId: area.id, recurrence: 'CONFIRMED', note: 'C1 first' }, { 'If-Match': `"${det.version}"` });
    check('C1 setup: QM classifies (severity, category, process area, recurrence)', r.status === 200, String(r.status));
    det = r.json;
    r = await L.api(p, 'POST', `/defects/${x.ref}/triage`, { severity: 'CRITICAL', categoryId: other.id, processAreaId: lines[0].id, recurrence: 'NONE', note: 'C1 second' }, { 'If-Match': `"${det.version}"` });
    check('C1 setup: QM reclassifies', r.status === 200, String(r.status));
    const hist = r.json.history;
    const classified = hist.filter((h) => h.action === 'DEFECT_CLASSIFIED');
    check('C1 the API keeps the stored before/after text unchanged (codes)', classified.length === 2 && /^[A-Z]+\/[\w-]+$/.test(classified[0].after) && /^[A-Z]+\/(—|[\w-]+)$/.test(classified[1].before) && classified[1].before.endsWith('/—'), `${classified[1]?.before} → ${classified[1]?.after}`);
    check('C1 the API adds structured changes for classification and recurrence events', classified.every((h) => Array.isArray(h.changes)) && hist.some((h) => h.action === 'RECURRENCE_FLAGGED' && h.changes?.[0]?.after === 'POSSIBLE'));

    const RAW = /RECURRENCE_FLAGGED|DEFECT_CLASSIFIED|DEFECT_REPORTED|NOT_ASSESSED|\bPOSSIBLE\b|\bCONFIRMED\b|\bCRITICAL\b|\bMAJOR\b|\bMINOR\b|\bNONE\b|[A-Z]{3,}\/(—|[A-Z])/;
    for (const l of ['en', 'fr', 'ar']) {
      await setLocale(p, l);
      await go(p, `/defects/${x.ref}`);
      await p.locator('main [role=tab]').last().click(); await p.waitForTimeout(500);
      const feed = p.locator('main ul.feed.tl').first();
      const t = (await feed.innerText()).replace(/\s+/g, ' ');
      await feed.screenshot({ path: path.join(OUT, `c1-history-${l}.png`) });
      // master-data names come localised from the server (Accept-Language), as everywhere else on screen
      const lc = (await L.api(p, 'GET', '/defects/catalogue', undefined, { 'Accept-Language': l })).json;
      const nm = (list, id) => list.find((x) => x.id === id).name;
      const want = [
        tr(l, 'audit', 'RECURRENCE_FLAGGED'), tr(l, 'audit', 'DEFECT_CLASSIFIED'), tr(l, 'audit', 'DEFECT_REPORTED'),
        tr(l, 'severity', 'MAJOR'), tr(l, 'severity', 'MINOR'), tr(l, 'severity', 'CRITICAL'),
        tr(l, 'recurrence', 'POSSIBLE'), tr(l, 'recurrence', 'CONFIRMED'), tr(l, 'recurrence', 'NONE'), tr(l, 'recurrence', 'NOT_ASSESSED'),
        nm(lc.categories, dim.id), nm(lc.categories, other.id), nm(lc.lines, area.id), nm(lc.lines, lines[0].id),
      ];
      const missing = want.filter((w) => !t.includes(w));
      check(`C1 ${l}: event names, severities, recurrence values, category and process-area names are shown`, missing.length === 0, missing.length ? `missing ${missing.join(', ')}` : '');
      const raw = t.match(RAW);
      check(`C1 ${l}: no raw audit code is shown in the history`, !raw, raw ? `found "${raw[0]}"` : '');
      const fields = await feed.locator('[data-change]').evaluateAll((n) => n.map((e) => e.getAttribute('data-change')));
      check(`C1 ${l}: the classification entries list severity, category, process area and recurrence`, ['severity', 'category', 'processArea', 'recurrence'].every((f) => fields.filter((x) => x === f).length >= 2), fields.join(','));
      const arrows = await feed.locator('[data-change]').evaluateAll((n) => n.map((e) => e.textContent));
      if (l === 'ar') check('C1 ar: right to left, and before/after reads right to left (←)', (await p.evaluate(() => document.documentElement.dir)) === 'rtl' && arrows.some((a) => a.includes('←')) && !arrows.some((a) => a.includes('→')));
      else check(`C1 ${l}: before/after arrow points forward (→)`, arrows.some((a) => a.includes('→')));
      info(l, t.slice(0, 400));
    }
    await setLocale(p, 'en');
    // the inspection history (F4) still renders through the same component
    await d.browser.close();
  });

  // ------------------------------------------------------------------------------------------------------ C2
  await part('C2 touch targets and layouts', async () => {
    const pages = async (p, role) => {
      const cat = (await L.api(p, 'GET', '/defects/catalogue')).json;
      const ref = (await L.api(p, 'GET', '/defects?status=NEW')).json.results[0]?.ref ?? (await L.api(p, 'GET', '/defects')).json.results[0].ref;
      // a classified defect too: its "Reported vs classified" table is the widest content on the detail page
      const classified = (await L.api(p, 'GET', '/defects?status=CLASSIFIED')).json.results[0]?.ref;
      const list = [['/defects', null], ['/defects/new', null], [`/defects/${ref}`, null], ...(classified ? [[`/defects/${classified}`, null]] : [])];
      if (role === 'QM') list.push([`/defects/${ref}`, 'triage']);
      list.push(['/defects/new', 'review']);
      return { list, cat };
    };
    const open = async (p, url, extra, cat) => {
      await go(p, url);
      if (extra === 'triage') { await p.locator('main [role=tab]', { hasText: /^Triage/ }).first().click(); await p.waitForTimeout(400); }
      if (extra === 'review') {
        const s = p.locator('main select');
        await s.nth(0).selectOption(cat.lines[0].id); await s.nth(1).selectOption({ index: 1 }); await s.nth(2).selectOption({ index: 1 }); await s.nth(3).selectOption({ index: 2 });
        await p.getByRole('button', { name: /Review and submit/ }).click(); await p.locator('dialog[open]').waitFor(); await p.waitForTimeout(300);
      }
    };
    const modes = [
      ['tablet portrait 800 px', { viewport: { width: 800, height: 1280 } }],
      ['tablet landscape 1280 px, touch', { viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true }],
      ['tablet 768 px, touch', { viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true }],
    ];
    for (const [label, opts] of modes) {
      for (const [who, role] of [['QI-0417', 'QI'], ['QM-0102', 'QM']]) {
        const d = await device('en', opts); const p = d.page;
        await login(p, who);
        const { list, cat } = await pages(p, role);
        for (const [url, extra] of list) {
          await open(p, url, extra, cat);
          const m = await measure(p, extra === 'review' ? 'dialog[open]' : null);
          const under = small(m); const stolen = m.filter((c) => c.misses > 0); const of = await overflow(p);
          const where = `${label} ${role} ${url}${extra ? ` (${extra})` : ''}`;
          check(`C2 ${where}: every control is at least 44 × 44 px (${m.length} controls)`, under.length === 0, fmt(under));
          check(`C2 ${where}: no control is covered by another (5 points each)`, stolen.length === 0, fmt(stolen));
          check(`C2 ${where}: no horizontal overflow`, of.doc <= 1 && of.main <= 1, JSON.stringify(of));
          if (url === '/defects') {
            const hidden = await p.evaluate(async () => { window.scrollTo(0, 1e6); await new Promise((r) => setTimeout(r, 300)); return [...document.querySelectorAll('.pager .pn')].filter((e) => { const b = e.getBoundingClientRect(); const h = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !(h === e || e.contains(h)); }).length; });
            check(`C2 ${where}: at the end of the page no pager button is under the floating report button`, hidden === 0, `${hidden} covered`);
          }
          if (label.startsWith('tablet portrait') && role === 'QM') await p.screenshot({ path: path.join(OUT, `c2-tablet-${url.split('/').pop() || 'inbox'}${extra ? `-${extra}` : ''}.png`) });
        }
        await d.browser.close();
      }
    }
    // phone (touch) and desktop: no overflow; at desktop the rule does not apply (sizes as before)
    for (const [label, opts] of [['phone 390 px, touch', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ['desktop 1440 px', { viewport: { width: 1440, height: 900 } }]]) {
      const d = await device('en', opts); const p = d.page;
      await login(p, 'QM-0102');
      const { list, cat } = await pages(p, 'QM');
      for (const [url, extra] of list) {
        await open(p, url, extra, cat);
        const of = await overflow(p); const m = await measure(p, extra === 'review' ? 'dialog[open]' : null);
        check(`C2 ${label} ${url}${extra ? ` (${extra})` : ''}: no horizontal overflow, no covered control`, of.doc <= 1 && of.main <= 1 && m.every((c) => c.misses === 0), `${JSON.stringify(of)} ${fmt(m.filter((c) => c.misses))}`);
        if (label.startsWith('phone')) check(`C2 phone ${url}${extra ? ` (${extra})` : ''}: controls at least 44 px on a touch phone`, small(m).length === 0, fmt(small(m)));
      }
      if (label.startsWith('desktop')) {
        await go(p, '/defects');
        const sizes = await p.evaluate(() => ({ btn: document.querySelector('.ph-a .btn')?.getBoundingClientRect().height, seg: document.querySelector('.seg button')?.getBoundingClientRect().height, pn: document.querySelector('.pager .pn')?.getBoundingClientRect().height }));
        check('C2 desktop with a mouse: control sizes unchanged (button 40, tabs 32, pager 32)', sizes.btn === 40 && sizes.seg === 32 && sizes.pn === 32, JSON.stringify(sizes));
        await p.screenshot({ path: path.join(OUT, 'c2-desktop-inbox.png') });
      } else await p.screenshot({ path: path.join(OUT, 'c2-phone-report.png') });
      await d.browser.close();
    }
    // F4 pages: identical layout at desktop compared with the pre-change frontend; at tablet only shared controls grow
    if (PRE) {
      const boxes = (p) => p.evaluate(() => [...document.querySelectorAll('main *:not(svg *)')].slice(0, 1500).map((e) => { const r = e.getBoundingClientRect(); return `${e.tagName}:${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}`; }));
      const d = await device('en', { viewport: { width: 1440, height: 900 } }); const p = d.page;
      await login(p, 'QI-0417');
      const ins = await L.newInspection(p, `LOT-C2-${RUN}`);
      const pre = await d.browser.newContext({ locale: 'en', viewport: { width: 1440, height: 900 } });
      await pre.addInitScript(() => localStorage.setItem('crucible.locale', JSON.stringify('en')));
      const q = await pre.newPage(); await login(q, 'QI-0417', PRE);
      for (const url of [`/inspections/${ins.ref}/execute?unit=1`, '/inspections', '/dashboard']) {
        await go(p, url); await go(q, url, PRE);
        const a = await boxes(p); const b = await boxes(q);
        const diff = a.filter((x, i) => x !== b[i]).length + Math.abs(a.length - b.length);
        if (diff) info('differing boxes', a.filter((x, i) => x !== b[i]).slice(0, 4).join(' '), 'vs', b.filter((x, i) => x !== a[i]).slice(0, 4).join(' '));
        check(`C2 F4/shared ${url} at desktop: layout identical to the pre-change frontend`, diff === 0, `${diff} boxes differ of ${a.length}`);
      }
      for (const [w, h] of [[800, 1280]]) {
        await p.setViewportSize({ width: w, height: h }); await q.setViewportSize({ width: w, height: h });
        await go(p, `/inspections/${ins.ref}/execute?unit=1`); await go(q, `/inspections/${ins.ref}/execute?unit=1`, PRE);
        const of = await overflow(p);
        const a = small(await measure(p)); const b = small(await measure(q));
        check(`C2 F4 execution page at ${w} px: no horizontal overflow`, of.doc <= 1 && of.main <= 1, JSON.stringify(of));
        info(`F4 execution page at ${w} px: controls under 44 px before ${b.length}, after ${a.length} (separate F4 issue, not corrected here)`, fmt(a));
        await p.screenshot({ path: path.join(OUT, 'c2-f4-execute-tablet-after.png') }); await q.screenshot({ path: path.join(OUT, 'c2-f4-execute-tablet-before.png') });
      }
      await d.browser.close();
    } else info('E2E_BASE_PRE not set: F4 before/after comparison skipped');
  });

  // ------------------------------------------------------------------------------------------------------ C3
  await part('C3 five actions and remembered selections', async () => {
    const d = await device('en', { viewport: { width: 800, height: 1280 }, timezoneId: 'Africa/Algiers' }); const p = d.page;
    await login(p, 'QI-0417');
    const me = (await L.api(p, 'GET', '/auth/me')).json;
    const KEY = (id) => `crucible.defects.lastSelection.${id}`;
    await p.evaluate((k) => localStorage.removeItem(k), KEY(me.id));
    const cat = (await L.api(p, 'GET', '/defects/catalogue')).json;
    let actions = 0;
    const act = async (fn) => { actions++; await fn(); await p.waitForTimeout(300); };
    const sel = () => p.locator('main select');
    const values = () => p.evaluate(() => [...document.querySelectorAll('main select')].slice(0, 3).map((s) => s.value));
    const submit = async () => {
      await act(() => p.getByRole('button', { name: /Review and submit/ }).click());
      await act(() => p.getByRole('button', { name: /Submit report/ }).click());
      await p.waitForURL(/defects\/submitted\//, { timeout: 8000 });
      return (p.url().match(/DEF-\d{4}-\d{4}/) || [])[0];
    };

    // failed inspection result
    const { ins, ch } = await failedResult(p);
    actions = 0;
    await go(p, `/inspections/${ins.ref}/execute?unit=1`);
    await act(() => p.locator('main button', { hasText: ch.name }).first().click());
    await act(() => p.locator('main a, main button', { hasText: /Log defect/ }).first().click());
    await p.waitForURL(/defects\/new/); await p.waitForLoadState('networkidle'); await p.waitForTimeout(600);
    const fromCheck = await submit();
    check('C3 from a failed inspection result: logged in 5 actions or fewer', !!fromCheck && actions <= 5, `${actions} actions, ${fromCheck}`);

    // first routine report of this user (nothing remembered)
    actions = 0;
    await go(p, '/defects/new');
    const first = await values();
    check('C3 first use: line, station and shift start empty (nothing remembered yet)', first.every((v) => v === ''), JSON.stringify(first));
    const line = cat.lines.find((l) => (cat.stations[l.id] ?? []).length > 1) ?? cat.lines[0];
    const station = cat.stations[line.id][1] ?? cat.stations[line.id][0];
    const timeInput = () => p.locator('main input[type=datetime-local]');
    const shiftTag = () => p.locator('main .origin[data-origin=timeDefault]').count();
    // datetime-local values are read in the browser's zone (set to the site's zone), never in this Node process
    const shiftLocal = (v, hours) => p.evaluate(([v, h]) => { const d = new Date(new Date(v).getTime() + h * 3600e3); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }, [v, hours]);
    const atHour = (v, hh, mm) => `${v.slice(0, 10)}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    const serverShift = async (lineId, v) => { const iso = await p.evaluate((x) => new Date(x).toISOString(), v); return (await L.api(p, 'GET', `/defects/shift-at?line=${lineId}&at=${encodeURIComponent(iso)}`)).json.shiftId; };
    const name = (id) => cat.shifts.find((x) => x.id === id)?.name;

    // decision 35 (a): choosing the line defaults the shift active at the detection time, marked Default
    await sel().nth(0).selectOption(line.id); await p.waitForTimeout(700);
    let t0 = await timeInput().inputValue();
    let want = await serverShift(line.id, t0);
    check('D35 first use: after the line, the shift active at the detection time is selected and marked Default', !!want && (await values())[2] === want && (await shiftTag()) === 1, `${name(want)} / ${name((await values())[2])}`);
    // (b) a detection time in another shift moves the default
    const other = await shiftLocal(t0, -8);
    await timeInput().fill(other); await p.waitForTimeout(800);
    const want2 = await serverShift(line.id, other);
    check('D35 changing the detection time recalculates the default shift', !!want2 && want2 !== want && (await values())[2] === want2 && (await shiftTag()) === 1, `${name(want)} → ${name((await values())[2])} (server ${name(want2)})`);
    // (c) a shift the reporter picks is kept when the time changes, and through review
    const manual = cat.shifts.find((x) => x.id !== want2).id;
    await sel().nth(2).selectOption(manual); await p.waitForTimeout(200);
    await timeInput().fill(t0); await p.waitForTimeout(800);
    check('D35 a shift chosen by the reporter is not overwritten when the detection time changes', (await values())[2] === manual && (await shiftTag()) === 0, name((await values())[2]));
    await sel().nth(1).selectOption(station); await sel().nth(3).selectOption({ index: 2 });
    await p.getByRole('button', { name: /Review and submit/ }).click(); await p.locator('dialog[open]').waitFor();
    check('D35 the chosen shift is the one shown in review', (await p.locator('dialog[open]').innerText()).includes(name(manual)));
    await go(p, '/defects/new');

    // (d) no single shift applies: nothing is selected; the reporter must choose; the server validates
    L.db('temp_shift', { action: 'add' });
    try {
      const cat2 = (await L.api(p, 'GET', '/defects/catalogue')).json;
      await go(p, '/defects/new');
      const overlap = atHour(await timeInput().inputValue(), 10, 30);
      await timeInput().fill(overlap); await sel().nth(0).selectOption(line.id); await p.waitForTimeout(800);
      check('D35 when two shifts contain the detection time, no shift is selected', (await values())[2] === '' && (await shiftTag()) === 0 && (await serverShift(line.id, overlap)) === null, name((await values())[2]) || 'empty');
      await sel().nth(1).selectOption(station); await sel().nth(3).selectOption({ index: 2 });
      await p.getByRole('button', { name: /Review and submit/ }).click(); await p.waitForTimeout(500);
      check('D35 without a shift the report cannot be reviewed (shift required)', (await p.locator('dialog[open]').count()) === 0 && (await p.locator('main select').nth(2).getAttribute('aria-invalid')) === 'true');
      const manual2 = cat2.shifts.find((x) => x.name === name(cat.shifts[0].id))?.id ?? cat2.shifts[0].id;
      await sel().nth(2).selectOption(manual2);
      const ref = await submit();
      const det = (await L.api(p, 'GET', `/defects/${ref}`)).json;
      check('D35 a manually chosen shift is accepted and saved', det.shift?.id === manual2, det.shift?.name);
    } finally {
      L.db('temp_shift', { action: 'remove' });
      await p.evaluate((k) => localStorage.removeItem(k), KEY(me.id)); // back to a first-time user
    }

    // first routine report of this user, unique shift: line, station, code, review, submit
    actions = 0;
    await go(p, '/defects/new');
    check('C3 first use again: line, station and shift empty before the line is chosen', (await values()).every((v) => v === ''));
    await act(() => sel().nth(0).selectOption(line.id)); await p.waitForTimeout(500);
    await act(() => sel().nth(1).selectOption(station));
    const defaulted = (await values())[2];
    if (!defaulted) await act(() => sel().nth(2).selectOption(cat.shifts[0].id));
    await act(() => sel().nth(3).selectOption({ index: 2 }));
    const firstRef = await submit();
    check('C3 first routine report (unique shift, nothing remembered): 5 actions or fewer', !!defaulted && actions <= 5, `${actions} actions (${firstRef}), shift ${defaulted ? 'defaulted' : 'not defaulted'}`);
    const shift = cat.shifts.find((x) => x.id === defaulted) ?? cat.shifts[0];
    info('action counts: unique shift = 5 (line, station, code, review, submit); no single shift = 6 (shift chosen by hand)');
    const stored = await p.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), KEY(me.id));
    check('C3 the selection is stored under this user only, with the current site', stored && stored.lineId === line.id && stored.station === station && stored.shiftId === shift.id && stored.siteId === me.site.id, JSON.stringify(stored));

    // second routine report: remembered values
    actions = 0;
    await go(p, '/defects/new');
    // NF5 stage 1 (approved 23 Dec 2026, design rev. 3.2): the line and station are remembered; the shift is never
    // taken from memory: it is the time default when exactly one shift covers the detection time
    await p.waitForTimeout(500);
    const t1 = await timeInput().inputValue();
    const now1 = await serverShift(line.id, t1);
    check('C3 next report: the last line and station are filled in and marked "Last used"; the shift is the time default', JSON.stringify(await values()) === JSON.stringify([line.id, station, now1]) && (await p.locator('main .origin[data-origin=remembered]').count()) === 2 && (await shiftTag()) === 1, JSON.stringify(await values()));
    const later = await shiftLocal(t1, -8);
    await timeInput().fill(later); await p.waitForTimeout(800);
    const want3 = await serverShift(line.id, later);
    check('D35 (NF5 stage 1) the time default takes precedence over the remembered shift', !!want3 && want3 !== shift.id && (await values())[2] === want3 && (await shiftTag()) === 1, `${name(shift.id)} remembered → ${name((await values())[2])}`);
    await timeInput().fill(t1); await p.waitForTimeout(300);
    await act(() => sel().nth(3).selectOption({ index: 2 }));
    const secondRef = await submit();
    const sd = (await L.api(p, 'GET', `/defects/${secondRef}`)).json;
    check('C3 routine report with remembered values: 5 actions or fewer, saved with those values', actions <= 5 && sd.line?.id === line.id && sd.station === station && sd.shift?.id === shift.id, `${actions} actions, ${secondRef} ${sd.line?.name} ${sd.station} ${sd.shift?.name}`);

    // line change clears the station
    await go(p, '/defects/new');
    const otherLine = cat.lines.find((l) => l.id !== line.id);
    if (otherLine) {
      await sel().nth(0).selectOption(otherLine.id); await p.waitForTimeout(200);
      const v = await values();
      check('C3 changing the line clears the remembered station', v[0] === otherLine.id && v[1] === '', JSON.stringify(v));
    } else info('only one line: line change not testable');
    await go(p, '/defects'); // leave without saving: nothing changes
    check('C3 leaving a form without submitting keeps the stored selection', JSON.stringify(await p.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), KEY(me.id))) === JSON.stringify(stored));

    // tampered or stale values are dropped
    const tamper = async (val) => { await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY(me.id), val]); await go(p, '/defects/new'); return values(); };
    const wrongStation = otherLine ? cat.stations[otherLine.id].find((s) => !cat.stations[line.id].includes(s)) : null;
    if (wrongStation) {
      const v = await tamper(JSON.stringify({ ...stored, station: wrongStation }));
      check('C3 a remembered station that is not on the remembered line is not used', v[0] === line.id && v[1] === '' && v[2] === shift.id, JSON.stringify(v));
    }
    let v = await tamper(JSON.stringify({ ...stored, siteId: 'another-site' }));
    check('C3 a selection stored for another site is not used', v.every((x) => x === ''), JSON.stringify(v));
    v = await tamper(JSON.stringify({ ...stored, lineId: '00000000-0000-0000-0000-000000000000' }));
    check('C3 an unknown line is not used (nor its station)', v[0] === '' && v[1] === '', JSON.stringify(v));
    v = await tamper('{not json');
    check('C3 unreadable storage gives empty defaults and the form still works', v.every((x) => x === '') && (await p.getByRole('button', { name: /Review and submit/ }).count()) === 1, JSON.stringify(v));
    await p.evaluate(([k, s]) => localStorage.setItem(k, s), [KEY(me.id), JSON.stringify(stored)]);

    // sign-out and user switch on the same device
    await L.signOut(p);
    const kept = await p.evaluate((k) => localStorage.getItem(k), KEY(me.id));
    check('C3 after sign-out the selection stays stored for that user only (keyed by user id)', !!kept);
    await login(p, 'PS-0233');
    const ps = (await L.api(p, 'GET', '/auth/me')).json;
    await p.evaluate((k) => localStorage.removeItem(k), KEY(ps.id));
    await go(p, '/defects/new');
    v = await values();
    check('C3 another user on the same device does not get the previous user\'s selection', v.every((x) => x === '') && (await p.locator('main .origin[data-origin=remembered]').count()) === 0, JSON.stringify(v));
    const psLine = otherLine ?? line;
    await sel().nth(0).selectOption(psLine.id); await sel().nth(1).selectOption(cat.stations[psLine.id][0]); await sel().nth(2).selectOption(cat.shifts[0].id); await sel().nth(3).selectOption({ index: 3 });
    const psRef = await submit();
    check('C3 the second user reports with their own values', !!psRef);
    await L.signOut(p); await login(p, 'QI-0417');
    await go(p, '/defects/new');
    check('C3 back to the first user: their own last selection, not the second user\'s', JSON.stringify(await values()) === JSON.stringify([line.id, station, shift.id]), JSON.stringify(await values()));

    // an Alger user on the same device
    await L.signOut(p); await login(p, 'QI-2014');
    await go(p, '/defects/new');
    v = await values();
    check('C3 a user of another site on the same device starts empty', v.every((x) => x === ''), JSON.stringify(v));
    await L.signOut(p);

    // site change of the same user: the stored Oran selection must not be used on Alger
    const old = L.db('set_sites', { workId: 'QI-0417', sites: ['DZ-ALG'] });
    try {
      await login(p, 'QI-0417');
      await go(p, '/defects/new');
      v = await values();
      const algCat = (await L.api(p, 'GET', '/defects/catalogue')).json;
      check('C3 after the user\'s site changes, the old site\'s selection is not used', v.every((x) => x === '') && !algCat.lines.some((l) => l.id === line.id), JSON.stringify(v));
      await L.signOut(p);
    } finally {
      L.db('set_sites', { workId: 'QI-0417', sites: old.sites, default: old.default });
    }
    await login(p, 'QI-0417');
    await go(p, '/defects/new');
    check('C3 back on the original site: the selection is valid again', JSON.stringify(await values()) === JSON.stringify([line.id, station, shift.id]), JSON.stringify(await values()));

    // the server still validates: a forged mismatched report is refused
    const forged = await L.api(p, 'POST', '/defects', { source: 'ROUTINE_OPERATION', inspectionId: null, unit: null, characteristicId: null, lotCode: null, lineId: line.id, station: 'NO-SUCH', shiftId: shift.id, detectedAt: new Date().toISOString(), code: cat.codes[0].code, title: 'x', description: '', suggestedCategoryId: null, severity: 'MINOR', quantity: 1, locationZoneId: null, attachmentIds: [] }, { 'Idempotency-Key': crypto.randomUUID() });
    check('C3 the server still refuses a station that is not on the line (400)', forged.status === 400, String(forged.status));
    await d.browser.close();
  });

  L.summary();
})();
