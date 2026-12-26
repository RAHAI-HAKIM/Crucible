// F5 browser acceptance audit, supplement to f5-browser.js: six roles and two sites (screens and backend
// enforcement), inbox filters against the database, export audit events, upload size limit, QM recurrence
// confirmation and mandatory triage fields, detail page in fr and ar, phone and tablet widths.
// Live mode against a scratch database. Run after f5-browser.js or alone.
const L = require('./lib');
const { check } = L;
const RUN = Date.now().toString(36).slice(-4).toUpperCase();
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const go = async (p, path) => { await p.goto(`${L.BASE}${path}`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(700); };
const text = async (p, sel = 'main') => (await p.locator(sel).innerText().catch(() => '')).replace(/\s+/g, ' ');
const only = process.argv[2];
const part = async (name, fn) => {
  if (only && !name.startsWith(only)) return;
  console.log(`\n## ${name}`);
  try { await fn(); } catch (e) { check(`${name}: ran to the end`, false, e.message.split('\n')[0]); }
};
const info = (...a) => console.log('  info', ...a);
const ORAN = ['DZ-ORN'];

/** Uploads one photo with the page's session; returns {status, json}. */
const upload = (p, name, bytes, type = 'image/png') => p.evaluate(async ({ name, b64, size, type }) => {
  const csrf = decodeURIComponent(document.cookie.split('; ').find((c) => c.startsWith('csrftoken='))?.split('=')[1] || '');
  const data = b64 ? Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) : new Uint8Array(size);
  if (!b64) data.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const fd = new FormData(); fd.append('file', new File([data], name, { type }));
  const r = await fetch('/api/v1/attachments', { method: 'POST', body: fd, credentials: 'include', headers: { 'X-CSRFToken': csrf } });
  let json = null; try { json = await r.json(); } catch (e) { /* */ }
  return { status: r.status, json };
}, { name, b64: typeof bytes === 'number' ? null : bytes.toString('base64'), size: typeof bytes === 'number' ? bytes : 0, type });

/** A routine defect with one photo, created through the API as the signed-in reporter. */
async function apiDefect(p, title, extra = {}) {
  const cat = (await L.api(p, 'GET', '/defects/catalogue')).json;
  const line = cat.lines[0];
  const att = await upload(p, 'evidence.png', PNG);
  const body = {
    source: 'ROUTINE_OPERATION', inspectionId: null, unit: null, characteristicId: null, lotCode: null,
    lineId: line.id, station: cat.stations[line.id][0].code ?? cat.stations[line.id][0], shiftId: cat.shifts[0].id,
    detectedAt: new Date(Date.now() - 5 * 60000).toISOString(), code: cat.codes[1].code, title,
    description: 'acceptance audit', suggestedCategoryId: cat.categories[0].id, severity: 'MAJOR', quantity: 1,
    locationZoneId: cat.partZones[0].id, attachmentIds: [att.json.id], ...extra,
  };
  const r = await L.api(p, 'POST', '/defects', body, { 'Idempotency-Key': crypto.randomUUID() });
  if (r.status !== 201) throw new Error(`create defect ${r.status} ${JSON.stringify(r.json)}`);
  const det = (await L.api(p, 'GET', `/defects/${r.json.reference}`)).json;
  return { ref: r.json.reference, photo: det.evidence[0].url, cat };
}

const ROLES = [
  // workId, label, expected rights (backend matrix, spec §5.2 as decided)
  ['QM-0102', 'quality manager', { view: true, report: true, triage: true, export: true }],
  ['QI-0417', 'inspector', { view: true, report: true, triage: false, export: false }],
  ['PS-0233', 'supervisor', { view: true, report: true, triage: false, export: true }],
  ['AU-0050', 'auditor', { view: true, report: false, triage: false, export: true }],
  ['AO-0311', 'action owner', { view: false, report: false, triage: false, export: false }],
  ['AD-0007', 'administrator', { view: false, report: false, triage: false, export: true }],
];

(async () => {
  // fixture: one Oran defect with a photo, reported by the inspector
  const d0 = await L.device('en'); const p0 = d0.page;
  await L.login(p0, 'QI-0417');
  const oran = await apiDefect(p0, `F5A ${RUN} oran evidence`);
  await d0.browser.close();
  info('fixture', oran.ref, oran.photo);

  await part('P roles: screens and backend enforcement (Oran)', async () => {
    for (const [who, label, can] of ROLES) {
      const d = await L.device('en'); const p = d.page;
      await L.login(p, who);
      await go(p, '/dashboard');
      const nav = await p.locator('a[href="/defects"]').count();
      check(`P ${label}: "Defects" in the navigation only with defect.view`, (nav > 0) === can.view, `${nav} links`);
      await go(p, '/defects');
      const table = await p.locator('main table tbody tr').count();
      const pageText = await text(p);
      check(`P ${label}: /defects ${can.view ? 'lists defects' : 'is refused on screen'}`, can.view ? table > 0 : table === 0 && /not allowed|permission|access|autoris/i.test(pageText), can.view ? `${table} rows` : pageText.slice(0, 90));
      if (can.view) {
        const rep = await p.locator('main a[href="/defects/new"]').count();
        check(`P ${label}: "Report a defect" only with defect.report`, (rep > 0) === can.report, `${rep}`);
        const exp = await p.getByRole('button', { name: 'Export CSV' }).count();
        check(`P ${label}: "Export CSV" only with defect.export`, (exp > 0) === can.export, `${exp}`);
        await go(p, `/defects/${oran.ref}`);
        const triageUi = await p.locator('main [role=tab]', { hasText: /^Triage/ }).count() + await p.getByRole('button', { name: /^Classify$/ }).count();
        await p.locator('main [role=tab]', { hasText: /^Triage/ }).first().click().catch(() => {});
        await p.waitForTimeout(300);
        const classify = await p.getByRole('button', { name: /^Classify$/ }).count();
        check(`P ${label}: Classify offered only to the quality manager`, (classify > 0) === can.triage, `${classify} (triage tab ${triageUi})`);
      }
      await go(p, '/defects/new');
      const formShown = (await p.locator('main input[name=title]').count()) > 0;
      check(`P ${label}: report form ${can.report ? 'opens' : 'is refused'}`, formShown === can.report);
      // backend, whatever the screen shows
      const st = async (m, path, body, h) => (await L.api(p, m, path, body, h)).status;
      const list = await st('GET', '/defects');
      const det = await st('GET', `/defects/${oran.ref}`);
      const catS = await st('GET', '/defects/catalogue');
      const post = await st('POST', '/defects', {}, { 'Idempotency-Key': crypto.randomUUID() });
      const att = (await upload(p, 'x.png', PNG)).status;
      const tri = await st('POST', `/defects/${oran.ref}/triage`, {}, { 'If-Match': '"0"' });
      const rej = await st('POST', `/defects/${oran.ref}/reject`, {});
      const exp = await st('GET', '/defects/export');
      const ph = await p.evaluate(async (u) => (await fetch(u, { credentials: 'include' })).status, oran.photo);
      const ok = (code) => code < 400 || code === 400 || code === 409 || code === 428; // reached the handler (validation or state)
      const row = { list, det, catS, post, att, tri, rej, exp, ph };
      info(label, JSON.stringify(row));
      check(`P ${label}: API list/detail ${can.view ? 'allowed' : 'refused'}`, can.view ? list === 200 && det === 200 : list === 403 && [403, 404].includes(det));
      check(`P ${label}: API catalogue ${can.view || can.report ? 'allowed' : 'refused'} (decision 26)`, (catS === 200) === (can.view || can.report) && (catS === 200 || catS === 403));
      check(`P ${label}: API report and photo upload ${can.report ? 'reach validation' : 'refused 403'}`, can.report ? ok(post) && post !== 403 && ok(att) && att !== 403 : post === 403 && att === 403);
      check(`P ${label}: API triage and reject ${can.triage ? 'reach validation' : 'refused'}`, can.triage ? tri !== 403 && rej !== 403 : [403, 404].includes(tri) && [403, 404].includes(rej));
      check(`P ${label}: API export ${can.export ? 'allowed' : 'refused 403'}`, can.export ? exp === 200 : exp === 403);
      check(`P ${label}: photo download ${can.view || can.export ? 'allowed' : 'not found'} (decision on photo rights)`, (can.view || can.export) ? ph === 200 : ph === 404);
      await d.browser.close();
    }
  });

  await part('S site isolation (Alger users)', async () => {
    for (const who of ['QM-2001', 'QI-2014', 'PS-2030', 'AU-2090']) {
      const d = await L.device('en'); const p = d.page;
      await L.login(p, who);
      const list = (await L.api(p, 'GET', `/defects?q=${encodeURIComponent(oran.ref)}`)).json;
      const det = (await L.api(p, 'GET', `/defects/${oran.ref}`)).status;
      const ph = await p.evaluate(async (u) => (await fetch(u, { credentials: 'include' })).status, oran.photo);
      const tri = (await L.api(p, 'POST', `/defects/${oran.ref}/triage`, {}, { 'If-Match': '"0"' })).status;
      const exp = await L.api(p, 'GET', `/defects/export?q=${encodeURIComponent(oran.ref)}`);
      await go(p, `/defects/${oran.ref}`);
      const screen = await text(p);
      check(`S ${who}: Oran defect not listed, detail 404, photo 404, triage refused, export has no Oran row`,
        (list?.count ?? 0) === 0 && det === 404 && ph === 404 && [403, 404].includes(tri) && (exp.status === 403 || !exp.json.content.includes(oran.ref)),
        JSON.stringify({ list: list?.count, det, ph, tri, exp: exp.status }));
      check(`S ${who}: the Oran defect URL shows "not found" on screen, no Oran data`, /not found|introuvable|404/i.test(screen) && !screen.includes('Oran'), screen.slice(0, 80));
      await d.browser.close();
    }
  });

  await part('X export: rows, filters, audit events', async () => {
    const d = await L.device('en'); const p = d.page;
    await L.login(p, 'QM-0102');
    await go(p, '/defects');
    await p.locator('select[aria-label="Severity"]').selectOption('CRITICAL'); await p.waitForTimeout(900);
    const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Export CSV' }).click()]);
    const csv = (await require('node:fs').promises.readFile(await dl.path(), 'utf8')).replace(/^\uFEFF/, '');
    const lines = csv.trim().split(/\r?\n/); const rows = lines.length - 1;
    const sevCol = lines[0].split(',').findIndex((h) => /severity|gravit/i.test(h));
    check('X the CSV follows the on-screen filter (every row CRITICAL)', rows > 0 && lines.slice(1).every((l) => /CRITICAL|Critical|Critique/.test(l)), `${rows} rows, severity column ${sevCol}`);
    const expected = L.db('defect_count', { sites: ORAN, filters: { severity: 'CRITICAL' } }).count;
    check('X the CSV has every matching Oran defect', rows === expected, `${rows} vs ${expected} in the database`);
    const [ev] = L.db('export_events', { last: 1 });
    const events = L.db('export_events', { exportId: ev.exportId });
    check('X one EXPORT audit event for the QM\'s site, with the row count and the filters', events.length === 1 && events[0].actor === 'QM-0102' && events[0].site === 'DZ-ORN' && events[0].rows === rows && JSON.stringify(events[0].filters).includes('CRITICAL'), JSON.stringify(events));
    await d.browser.close();
    // administrator: export API only (decision 23), audited per site, same export id
    const d2 = await L.device('en'); const p2 = d2.page;
    await L.login(p2, 'AD-0007');
    const r = await L.api(p2, 'GET', '/defects/export');
    const adRows = r.json.content.replace(/^\uFEFF/, '').trim().split(/\r?\n/).length - 1;
    const [last] = L.db('export_events', { last: 1 });
    const adEvents = L.db('export_events', { exportId: last.exportId });
    const both = L.db('defect_count', { sites: ['DZ-ORN', 'DZ-ALG'] }).count;
    check('X administrator export: both sites\' defects', r.status === 200 && adRows === both, `${adRows} vs ${both}`);
    check('X administrator export: one audit event per site, same export id, rows add up', adEvents.length === 2 && new Set(adEvents.map((e) => e.site)).size === 2 && adEvents.reduce((a, e) => a + e.rows, 0) === adRows, JSON.stringify(adEvents.map((e) => [e.site, e.rows])));
    await go(p2, '/defects');
    check('X administrator has no export screen (decision 23, open F11 item)', (await p2.getByRole('button', { name: 'Export CSV' }).count()) === 0);
    await d2.browser.close();
  });

  await part('F inbox filters against the database (QM-0102, Oran)', async () => {
    const d = await L.device('en'); const p = d.page;
    const settled = L.listWatcher(p);
    await L.login(p, 'QM-0102');
    await go(p, '/defects');
    const cat = (await L.api(p, 'GET', '/defects/catalogue')).json;
    const shown = async () => Number(((await text(p)).match(/\d+ \/ (\d+)/) || [])[1]);
    const reset = async () => { await go(p, '/defects'); };
    const cases = [
      ['Severity', 'MAJOR', { severity: 'MAJOR' }],
      ['Status', 'CLASSIFIED', { status: 'CLASSIFIED' }],
      ['Status', 'REJECTED', { status: 'REJECTED' }],
      ['Category', cat.categories[0].id, { category: cat.categories[0].id }],
      ['Line', cat.lines[0].id, { line: cat.lines[0].id }],
      ['Shift', cat.shifts[0].id, { shift: cat.shifts[0].id }],
      ['Period', '24h', { hours: 24 }],
    ];
    for (const [label, value, f] of cases) {
      await reset();
      const sel = p.locator(`select[aria-label="${label}"]`);
      if (!(await sel.count())) { check(`F filter "${label}" present`, false); continue; }
      await sel.selectOption(value); await settled();
      const ui = await shown();
      const db = L.db('defect_count', { sites: ORAN, filters: f }).count;
      check(`F filter ${label}=${String(value).slice(0, 12)}: on-screen count equals the database`, ui === db, `${ui} vs ${db}`);
    }
    await reset();
    await p.locator('main input[type=search]').first().fill(`F5A ${RUN}`); await settled();
    check('F search: on-screen count equals the database', (await shown()) === L.db('defect_count', { sites: ORAN, filters: { q: `F5A ${RUN}` } }).count);
    // combined filters
    await reset();
    await p.locator('select[aria-label="Severity"]').selectOption('MAJOR'); await settled();
    await p.locator('select[aria-label="Status"]').selectOption('NEW'); await settled();
    check('F combined severity + status equals the database', (await shown()) === L.db('defect_count', { sites: ORAN, filters: { severity: 'MAJOR', status: 'NEW' } }).count);
    // presets: tab counts equal list counts (each tab)
    await reset();
    const dbOf = { All: {}, 'From inspection': { source: 'INSPECTION' }, Routine: { source: 'ROUTINE_OPERATION' } };
    for (const tab of ['All', 'Awaiting triage', 'Critical', 'On held lots', 'From inspection', 'Routine', 'Recurrence']) {
      const t = p.locator('main [role=tab]', { hasText: new RegExp(`^${tab}`) }).first();
      if (!(await t.count())) { check(`F preset tab "${tab}" present`, false); continue; }
      const badge = Number(((await t.innerText()).match(/(\d+)\s*$/) || [])[1]);
      await t.click(); await settled();
      const n = await shown();
      const expected = dbOf[tab] ? L.db('defect_count', { sites: ORAN, filters: dbOf[tab] }).count : badge;
      check(`F preset "${tab}": list count equals ${dbOf[tab] ? 'the database' : 'its tab count'}`, n === expected, `${n} vs ${expected}`);
    }
    // sorting: each sortable header, both directions, against the API order
    await reset();
    const keyOf = { Reference: 'ref', Severity: 'severity', Status: 'status', Lot: 'lot', Detected: 'detectedAt', Qty: 'quantity' };
    for (const [h, key] of Object.entries(keyOf)) {
      await reset();
      const th = p.locator('main table thead th', { hasText: new RegExp(`^${h}`) }).first();
      if (!(await th.count())) { check(`F sortable header ${h} present`, false); continue; }
      for (const click of [1, 2]) {
        await th.locator('button').first().click().catch(() => th.click()); await settled();
        const refs = (await p.locator('main table tbody tr').allInnerTexts()).map((r) => r.match(/DEF-\d{4}-\d{4}/)?.[0]);
        const asc = (await L.api(p, 'GET', `/defects?ordering=${key}`)).json.results.map((r) => r.ref);
        const desc = (await L.api(p, 'GET', `/defects?ordering=-${key}`)).json.results.map((r) => r.ref);
        const same = (a) => a.length === refs.length && a.every((x, i) => x === refs[i]);
        check(`F sort by ${h} (click ${click}): the page order equals the server's ${same(asc) ? 'ascending' : 'descending'} order`, same(asc) || same(desc), refs.slice(0, 3).join(','));
      }
    }
    // the URL keeps the filters on reload
    await reset();
    await p.locator('select[aria-label="Severity"]').selectOption('MINOR'); await settled();
    await p.reload(); await p.waitForLoadState('networkidle'); await p.waitForTimeout(700);
    info('filters after a reload (not a requirement; observed only):', await p.locator('select[aria-label="Severity"]').inputValue());
    await d.browser.close();
  });

  await part('U photo upload limits', async () => {
    const d = await L.device('en'); const p = d.page;
    await L.login(p, 'QI-0417');
    const big = await upload(p, 'big.png', 10 * 1024 * 1024 + 1);
    check('U a photo over 10 MB is refused by the server (errors.file size)', big.status === 400 && JSON.stringify(big.json).includes('size'), JSON.stringify(big.json));
    const exact = await upload(p, 'exact.png', 10 * 1024 * 1024);
    info('upload of exactly 10 MB of PNG header + zeros', exact.status, JSON.stringify(exact.json).slice(0, 80));
    const fake = await upload(p, 'fake.png', Buffer.from('hello world, not an image'), 'image/png');
    check('U a renamed text file is refused by content (errors.file type)', fake.status === 400 && JSON.stringify(fake.json).includes('type'), JSON.stringify(fake.json));
    // the form's own message for an oversized file
    await go(p, '/defects/new');
    const buf = Buffer.alloc(10 * 1024 * 1024 + 1); PNG.copy(buf);
    await p.locator('main input[type=file]').setInputFiles([{ name: 'big.png', mimeType: 'image/png', buffer: buf }]);
    await p.waitForTimeout(2500);
    const msg = await text(p);
    check('U the form shows a size message for a photo over 10 MB', /10 MB|too large|trop|size/i.test(msg) && !/1 photo added|1 photo/i.test(msg.match(/Evidence.{0,120}/)?.[0] || ''), msg.match(/Evidence.{0,160}/)?.[0]);
    const six = []; for (let i = 0; i < 6; i++) six.push((await upload(p, `p${i}.png`, PNG)).json?.id);
    const cat = (await L.api(p, 'GET', '/defects/catalogue')).json;
    const r = await L.api(p, 'POST', '/defects', { source: 'ROUTINE_OPERATION', inspectionId: null, unit: null, characteristicId: null, lotCode: null, lineId: cat.lines[0].id, station: cat.stations[cat.lines[0].id][0].code ?? cat.stations[cat.lines[0].id][0], shiftId: cat.shifts[0].id, detectedAt: new Date(Date.now() - 60000).toISOString(), code: cat.codes[1].code, title: `F5A ${RUN} six`, description: '', suggestedCategoryId: cat.categories[0].id, severity: 'MINOR', quantity: 1, locationZoneId: cat.partZones[0].id, attachmentIds: six }, { 'Idempotency-Key': crypto.randomUUID() });
    check('U the server refuses six photos on one defect (max5), even bypassing the form', r.status === 400 && JSON.stringify(r.json).includes('max5'), JSON.stringify(r.json).slice(0, 120));
    await d.browser.close();
  });

  await part('T triage: mandatory fields, QM recurrence confirmation, lock conflict via API', async () => {
    const d = await L.device('en'); const p = d.page;
    await L.login(p, 'QI-0417');
    const x = await apiDefect(p, `F5A ${RUN} triage`);
    await L.signOut(p); await L.login(p, 'QM-0102');
    await go(p, `/defects/${x.ref}`);
    await p.locator('main [role=tab]', { hasText: /^Triage/ }).first().click(); await p.waitForTimeout(400);
    const form = p.locator('main form').last();
    const selects = form.locator('select');
    for (let i = 0; i < await selects.count(); i++) await selects.nth(i).selectOption('').catch(() => {});
    await p.locator('main button.btn.p', { hasText: /^Classify$/ }).last().click(); await p.waitForTimeout(800);
    check('T Classify without category and process area is refused, the defect stays NEW', (await L.api(p, 'GET', `/defects/${x.ref}`)).json.status === 'NEW' && /required|Required/.test(await text(p)));
    const api0 = await L.api(p, 'POST', `/defects/${x.ref}/triage`, { severity: 'MAJOR' }, { 'If-Match': `"${(await L.api(p, 'GET', `/defects/${x.ref}`)).json.version}"` });
    check('T the server refuses a triage without its mandatory fields too (400)', api0.status === 400, `${api0.status} ${JSON.stringify(api0.json?.errors)}`);
    await go(p, `/defects/${x.ref}`);
    await p.locator('main [role=tab]', { hasText: /^Triage/ }).first().click(); await p.waitForTimeout(400);
    const f2 = p.locator('main form').last().locator('select');
    for (let i = 0; i < await f2.count(); i++) {
      const opts = await f2.nth(i).locator('option').evaluateAll((o) => o.map((e) => e.value).filter(Boolean));
      if (opts.includes('CONFIRMED')) await f2.nth(i).selectOption('CONFIRMED'); else if (opts.length) await f2.nth(i).selectOption(opts[0]);
    }
    await p.locator('main button.btn.p', { hasText: /^Classify$/ }).last().click(); await p.waitForTimeout(1200);
    const det = (await L.api(p, 'GET', `/defects/${x.ref}`)).json;
    check('T the QM confirms recurrence at triage; the detail shows it', det.status === 'CLASSIFIED' && det.recurrence === 'CONFIRMED' && /Confirmed recurrence|Recurrence confirmed|Confirmed/.test(await text(p)), `${det.status} ${det.recurrence}`);
    await go(p, '/defects?preset=recurrence');
    check('T a confirmed recurrence is in the "Possible recurrence" preset', (await text(p)).includes(x.ref) || ((await L.api(p, 'GET', `/defects?preset=recurrence&q=${x.ref}`)).json.count === 1));
    const stale = await L.api(p, 'POST', `/defects/${x.ref}/triage`, { severity: 'MINOR', categoryId: det.category?.id, processAreaId: det.processArea?.id ?? det.line?.id, recurrence: 'NONE' }, { 'If-Match': '"1"' });
    check('T a stale version is refused with 409 version_conflict (optimistic lock)', stale.status === 409 && stale.json?.code === 'version_conflict', `${stale.status} ${stale.json?.code}`);
    const noLock = await L.api(p, 'POST', `/defects/${x.ref}/triage`, { severity: 'MINOR' });
    check('T a triage without a version is refused (428 version_required)', noLock.status === 428, String(noLock.status));
    const cur = (await L.api(p, 'GET', `/defects/${x.ref}`)).json.version;
    const rej = await L.api(p, 'POST', `/defects/${x.ref}/reject`, { reason: 'x' }, { 'If-Match': `"${cur}"` });
    check('T a classified defect cannot be rejected (only from NEW)', rej.status === 409, `${rej.status} ${rej.json?.code}`);
    const vis = await text(p);
    info('integration notes visible on the detail page', (await p.locator('.iq, [data-integration], .integration').count()));
    await go(p, `/defects/${x.ref}`);
    const detailText = await text(p);
    check('T no prototype "open decision" notes shown to users on the defect detail', !/open decision|still to be confirmed|INTEGRATION/i.test(detailText), (detailText.match(/[^.]{0,60}(open decision|still to be confirmed)[^.]{0,40}/i) || [''])[0]);
    void vis;
    await d.browser.close();
  });

  await part('I languages and layouts', async () => {
    for (const loc of ['fr', 'ar']) {
      const d = await L.device(loc); const p = d.page;
      await L.login(p, 'QM-0102');
      await go(p, `/defects/${oran.ref}`);
      const t = await text(p);
      const untranslated = ['Severity', 'Reported by', 'Evidence', 'History', 'Overview'].filter((w) => t.includes(w));
      check(`I ${loc} detail page translated (no English labels)`, untranslated.length === 0, untranslated.join(','));
      if (loc === 'ar') check('I ar detail page is right to left', (await p.evaluate(() => document.documentElement.dir)) === 'rtl');
      await p.locator('main [role=tab]').nth(1).click().catch(() => {}); await p.waitForTimeout(300);
      await d.browser.close();
    }
    for (const [w, h, name] of [[390, 844, 'phone'], [768, 1024, 'tablet']]) {
      const d = await L.device('fr'); const p = d.page; await p.setViewportSize({ width: w, height: h });
      await L.login(p, 'QI-0417');
      for (const path of ['/defects', '/defects/new', `/defects/${oran.ref}`]) {
        await go(p, path);
        const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        check(`I ${name} ${w}px ${path.replace(oran.ref, '{ref}')}: no horizontal scroll`, over <= 1, `${over}px`);
      }
      await d.browser.close();
    }
  });

  L.summary();
})();
