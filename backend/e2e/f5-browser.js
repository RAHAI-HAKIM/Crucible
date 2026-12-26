// F5 browser checklist run (docs/f5-browser-checklist.md), live mode against a scratch database.
const L = require('./lib');
const { check } = L;
const RUN = Date.now().toString(36).slice(-4).toUpperCase();
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const png = (n) => ({ name: `photo-${n}.png`, mimeType: 'image/png', buffer: PNG });
const local = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const go = async (p, path) => { await p.goto(`${L.BASE}${path}`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(700); };
const text = async (p, sel = 'main') => (await p.locator(sel).innerText()).replace(/\s+/g, ' ');
const only = process.argv[2];
const part = async (name, fn) => {
  if (only && !name.startsWith(only)) return;
  console.log(`\n## ${name}`);
  try { await fn(); } catch (e) { check(`${name}: ran to the end`, false, e.message.split('\n')[0]); }
};

/** Fills the report form; returns the reference from the confirmation page. */
async function report(p, { line = 1, station = 1, code = 2, title, lot, severity, photos = 0, detected } = {}) {
  await go(p, '/defects/new');
  const s = p.locator('main select');
  await s.nth(0).selectOption({ index: line }); await p.waitForTimeout(250);
  await s.nth(1).selectOption({ index: station }); await s.nth(2).selectOption({ index: 1 });
  if (detected) await p.locator('input[name=detectedAt]').fill(detected);
  if (lot) await p.locator('input[name=lotCode]').fill(lot);
  await s.nth(3).selectOption({ index: code }); await p.waitForTimeout(200);
  await p.locator('input[name=title]').fill(title);
  if (severity) await p.locator('main button[role=radio]', { hasText: severity }).first().click();
  if (photos) { await p.locator('main input[type=file]').setInputFiles(Array.from({ length: photos }, (_, i) => png(i + 1))); await p.waitForTimeout(1500); }
  await p.getByRole('button', { name: 'Review and submit' }).click(); await p.waitForTimeout(600);
  await p.getByRole('button', { name: 'Submit report' }).click();
  await p.waitForURL(/\/defects\/(submitted|DEF-)/, { timeout: 10000 }); await p.waitForTimeout(800);
  return { url: p.url(), page: await text(p), ref: ((await text(p)).match(/DEF-\d{4}-\d{4}/) || [])[0] };
}

(async () => {
  const d = await L.device('en'); const p = d.page;

  await part('A report (QI-0417)', async () => {
    await L.login(p, 'QI-0417');
    const cat = (await L.api(p, 'GET', '/defects/catalogue')).json;
    await go(p, '/defects/new');
    const s = p.locator('main select');
    check('A1 lines, shifts, codes and categories listed from the catalogue',
      (await s.nth(0).locator('option').count()) - 1 === cat.lines.length && (await s.nth(2).locator('option').count()) - 1 === cat.shifts.length && (await s.nth(3).locator('option').count()) - 1 === cat.codes.length && (await s.nth(4).locator('option').count()) - 1 === cat.categories.length);
    await s.nth(0).selectOption({ index: 1 }); await p.waitForTimeout(250);
    check('A1 stations of the chosen line', (await s.nth(1).locator('option').count()) - 1 === cat.stations[cat.lines[0].id].length);
    check('A1 part zones shown', (await p.locator('main button', { hasText: cat.partZones[0].name }).count()) === 1);
    const crit = cat.codes.findIndex((c) => c.defaultSeverity === 'CRITICAL');
    await s.nth(3).selectOption({ index: crit + 1 }); await p.waitForTimeout(200);
    check('A1 choosing a code proposes its default severity', /Critical/.test(await p.locator('main button[role=radio][aria-checked=true]').innerText()));
    await p.locator('main input[type=file]').setInputFiles([1, 2, 3, 4, 5].map(png)); await p.waitForTimeout(2000);
    const before = await text(p);
    await p.locator('main input[type=file]').setInputFiles([png(6)]); await p.waitForTimeout(1000);
    check('A2 a sixth photo is refused with the maximum message', /not added: the maximum is 5|5 photos added \(maximum\)/.test(await text(p)), (await text(p)).match(/[^.]{0,40}maximum[^.]{0,30}/)?.[0]);
    await go(p, '/defects/new');
    await p.locator('main input[type=file]').setInputFiles([{ name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('plain text, not an image') }]); await p.waitForTimeout(1500);
    const ft = await text(p);
    check('A2 a renamed text file is refused with the file-type message ("Not an image")', /Not an image/.test(ft), /Upload failed/.test(ft) ? 'shows "Upload failed" instead' : '');
    await p.screenshot({ path: '/tmp/e2e-f5-filetype.png', fullPage: true });
    const future = await (async () => {
      const r = p.locator('main select');
      await r.nth(0).selectOption({ index: 1 }); await p.waitForTimeout(200); await r.nth(1).selectOption({ index: 1 }); await r.nth(2).selectOption({ index: 1 });
      await p.locator('input[name=detectedAt]').fill(local(new Date(Date.now() + 2 * 3600e3)));
      await r.nth(3).selectOption({ index: 2 }); await p.locator('input[name=title]').fill('future probe');
      await p.screenshot({ path: '/tmp/e2e-f5-future.png', fullPage: true });
      const btn = p.getByRole('button', { name: 'Review and submit' });
      if (await btn.isEnabled()) { await btn.click(); await p.waitForTimeout(600); }
      return { stayed: (await p.getByRole('button', { name: 'Submit report' }).count()) === 0, msg: /cannot be in the future/i.test(await text(p)) };
    })();
    check('A3 a detection time in the future is refused with its message', future.stayed && future.msg);
    const routine = await report(p, { title: `F5 ${RUN} routine major`, severity: 'Major', photos: 2 });
    check('A4 MAJOR routine defect without a lot is created; confirmation shows its reference', !!routine.ref, routine.ref);
    globalThis.routineRef = routine.ref;
    const lot = `LOT-F5-${RUN}`; L.db('new_lot', { code: lot, template: 'LOT-24-1189' });
    const critical = await report(p, { title: `F5 ${RUN} critical on lot`, lot, code: crit + 1, severity: 'Critical' });
    check('A5 CRITICAL defect on a lot: created, confirmation says the lot is on hold', !!critical.ref && /hold/i.test(critical.page), critical.ref);
    globalThis.critLot = lot; globalThis.critRef = critical.ref;
    // A6 from a FAIL result
    const ins = await L.newInspection(p, `LOT-F5-${RUN}-I`);
    const ch = ins.chars[0];
    await L.api(p, 'PUT', `/inspections/${ins.ref}/results`, { unit: 1, characteristicId: ch.id, expectedVersion: 0, value: (ch.usl ?? 20.2) + 1 });
    await go(p, `/inspections/${ins.ref}/execute?unit=1`);
    await p.locator('main button', { hasText: ch.name }).first().click(); await p.waitForTimeout(500); // open the failed characteristic
    const log = p.locator('main a, main button', { hasText: /Log defect|log defect/ }).first();
    check('A6 a FAIL result offers "Log defect"', (await log.count()) === 1);
    await log.click(); await p.waitForLoadState('networkidle'); await p.waitForTimeout(800);
    const form = await text(p);
    check('A6 the form is pre-filled with inspection, unit, characteristic and lot', form.includes(ins.ref) && form.includes(`LOT-F5-${RUN}-I`) && /Unit|unit/.test(form), form.slice(0, 200));
    await p.locator('input[name=title]').fill(`F5 ${RUN} from inspection`).catch(() => {});
    await p.getByRole('button', { name: 'Review and submit' }).click(); await p.waitForTimeout(600);
    await p.getByRole('button', { name: 'Submit report' }).click(); await p.waitForTimeout(1500);
    const fromIns = ((await text(p)).match(/DEF-\d{4}-\d{4}/) || [])[0];
    const mx = (await L.api(p, 'GET', `/inspections/${ins.ref}/results`)).json;
    check('A6 after saving, the result carries the defect reference', !!fromIns && mx.units[0].results[0].defectRef === fromIns, `${fromIns} / ${mx.units[0].results[0].defectRef}`);
  });

  await part('R recurrence', async () => {
    const cat = (await L.api(p, 'GET', '/defects/catalogue')).json;
    const line = cat.lines[1]; const station = cat.stations[line.id][0]; const code = cat.codes.find((c) => c.defaultSeverity === 'MINOR') || cat.codes[0];
    const body = (n) => ({ source: 'ROUTINE_OPERATION', inspectionId: null, unit: null, characteristicId: null, lotCode: null, lineId: line.id, station, shiftId: cat.shifts[0].id, detectedAt: new Date(Date.now() - 600000).toISOString(), code: code.code, title: `F5 ${RUN} recurrence ${n}`, description: '', suggestedCategoryId: code.categoryId, severity: code.defaultSeverity, quantity: 1, locationZoneId: null, attachmentIds: [] });
    const refs = [];
    for (const n of [1, 2, 3]) refs.push((await L.api(p, 'POST', '/defects', body(n), { 'Idempotency-Key': crypto.randomUUID() })).json.reference);
    const flags = [];
    for (const r of refs) flags.push((await L.api(p, 'GET', `/defects/${r}`)).json.recurrence);
    check('R three reports of one code at one station are flagged as possible recurrence', flags.every((f) => f === 'POSSIBLE'), flags.join(','));
    await go(p, `/defects/${refs[2]}`);
    check('R detail page shows "Possible recurrence"', /Possible recurrence/.test(await text(p)));
  });

  await part('B inbox (QM-0102)', async () => {
    const settled = L.listWatcher(p);
    await L.signOut(p).catch(() => {}); await L.login(p, 'QM-0102');
    await go(p, '/defects');
    const t = await text(p);
    const counter = (label) => Number((t.match(new RegExp(`${label} (\\d+)`)) || [])[1]);
    const total = async (q) => (await L.api(p, 'GET', `/defects?${q}`)).json.count;
    const pairs = [['Awaiting triage', 'preset=mine'], ['Critical · open', 'preset=critical'], ['On held lots', 'preset=held'], ['Possible recurrence', 'preset=recurrence']];
    for (const [label, q] of pairs) check(`B counter "${label}" equals its list`, counter(label) === (await total(q)), `${counter(label)} vs ${await total(q)}`);
    const rows = async () => (await p.locator('main table tbody tr').allInnerTexts()).map((x) => x.split('\t')[0].trim());
    const all = await rows();
    await p.locator('main button', { hasText: /^Critical open/ }).first().click(); await settled();
    check('B a preset changes the list', JSON.stringify(await rows()) !== JSON.stringify(all));
    await p.locator('main button', { hasText: /^All$/ }).first().click(); await settled();
    await p.locator('main input').first().fill(`F5 ${RUN} recurrence`); await settled();
    check('B search narrows the list', (await rows()).length === 3, String((await rows()).length));
    await p.locator('main input').first().fill(''); await settled();
    await p.locator('main select').nth(0).selectOption('CRITICAL'); await settled();
    check('B severity filter', (await p.locator('main table tbody tr').allInnerTexts()).every((r) => /Critical/.test(r)));
    await p.locator('main select').nth(0).selectOption({ index: 0 }); await settled();
    const before = await rows();
    await p.getByRole('button', { name: 'Reference', exact: true }).click(); await settled();
    check('B sort header changes the order', JSON.stringify(await rows()) !== JSON.stringify(before));
    const page1 = await rows();
    await p.getByRole('button', { name: 'Next page' }).click(); await settled();
    check('B paging shows another page', JSON.stringify(await rows()) !== JSON.stringify(page1));
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }), p.getByRole('button', { name: 'Export CSV' }).click()]);
    const buf = require('node:fs').readFileSync(await dl.path());
    check('B export downloads defects-YYYYMMDD-HHMM.csv', /^defects-\d{8}-\d{4}\.csv$/.test(dl.suggestedFilename()), dl.suggestedFilename());
    check('B the CSV has a UTF-8 BOM and intact accents', buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf && !buf.toString('utf8').includes('\ufffd'));
  });

  await part('C detail and triage (QM-0102)', async () => {
    const ref = globalThis.routineRef;
    await go(p, `/defects/${ref}`);
    await p.locator('main button', { hasText: /^Evidence/ }).first().click(); await p.waitForTimeout(500);
    const links = await p.locator('main img[src*="/attachments/"]').evaluateAll((ns) => ns.map((n) => n.getAttribute('src')));
    check('C detail shows the two photos, each with an open control', links.length === 2 && (await p.locator('main button[aria-label^="Open photo"]').count()) === 2, String(links.length));
    const dlRes = links[0] ? await p.evaluate(async (u) => { const r = await fetch(u, { credentials: 'include' }); return [r.status, r.headers.get('content-disposition')]; }, links[0]) : [0, null];
    check('C a photo downloads with an attachment header', dlRes[0] === 200 && /attachment/.test(dlRes[1] || ''), JSON.stringify(dlRes));
    globalThis.photo = links[0];
    await p.locator('main button', { hasText: /^Overview$/ }).first().click();
    await p.getByRole('button', { name: 'Classify', exact: true }).first().click(); await p.waitForTimeout(500);
    const f = p.locator('main select');
    await f.nth(0).selectOption({ index: 2 }); await f.nth(1).selectOption({ index: 1 });
    await p.locator('main button[role=radio]', { hasText: 'Minor' }).click();
    await f.nth(2).selectOption({ index: 1 });
    await p.locator('main button.btn.p', { hasText: 'Classify' }).last().click(); await p.waitForTimeout(1200);
    let det = (await L.api(p, 'GET', `/defects/${ref}`)).json;
    check('C triage classifies the defect', det.status === 'CLASSIFIED' && det.severity === 'MINOR', `${det.status} ${det.severity}`);
    await p.locator('main button', { hasText: /^History/ }).first().click(); await p.waitForTimeout(500);
    const hist = await text(p);
    // C1: before and after are shown with translated labels (the raw codes were the audit finding)
    check('C history shows the change with before and after', /Severity: Major → Minor/.test(hist), hist.match(/Defect classified[^|]{0,80}/)?.[0]);
    check('C history labels are localized (no raw codes such as MAJOR or RECURRENCE_FLAGGED)', !/MAJOR|MINOR|RECURRENCE_FLAGGED/.test(hist), hist.match(/(MAJOR\S* → \S+|RECURRENCE_FLAGGED)/g)?.join(', '));
    // two tabs: second save with a stale version
    const p2 = await d.ctx.newPage();
    await p2.goto(`${L.BASE}/defects/${ref}`); await p2.waitForLoadState('networkidle'); await p2.waitForTimeout(700);
    await p.goto(`${L.BASE}/defects/${ref}`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(600);
    for (const pg of [p, p2]) { await pg.locator('main [role=tab]', { hasText: /^Triage/ }).first().click(); await pg.waitForTimeout(500); }
    await p.locator('main button[role=radio]', { hasText: 'Major' }).click(); await p.locator('main button.btn.p', { hasText: /Classify|Reclassify|Save/ }).last().click(); await p.waitForTimeout(1200);
    det = (await L.api(p, 'GET', `/defects/${ref}`)).json;
    check('C reclassify works', det.severity === 'MAJOR', det.severity);
    await p2.locator('main button[role=radio]', { hasText: 'Critical' }).click(); await p2.locator('main button.btn.p', { hasText: /Classify|Reclassify|Save/ }).last().click(); await p2.waitForTimeout(1200);
    check('C second tab gets the conflict message', /changed|conflict|reload/i.test(await text(p2)), (await text(p2)).match(/[^.]{0,60}(changed|conflict)[^.]{0,60}/i)?.[0]);
    await p2.close();
    // reject
    const rej = (await L.api(p, 'POST', '/defects', { ...(await (async () => { const c = (await L.api(p, 'GET', '/defects/catalogue')).json; const ln = c.lines[0]; return { source: 'ROUTINE_OPERATION', inspectionId: null, unit: null, characteristicId: null, lotCode: null, lineId: ln.id, station: c.stations[ln.id][0], shiftId: c.shifts[0].id, detectedAt: new Date(Date.now() - 600000).toISOString(), code: c.codes[1].code, title: `F5 ${RUN} to reject`, description: '', suggestedCategoryId: null, severity: c.codes[1].defaultSeverity, quantity: 1, locationZoneId: null, attachmentIds: [] }; })()) }, { 'Idempotency-Key': crypto.randomUUID() })).json.reference;
    await go(p, `/defects/${rej}`);
    await p.getByRole('button', { name: 'Reject', exact: true }).first().click(); await p.waitForTimeout(400);
    const dlg = p.locator('dialog[open]');
    await dlg.getByRole('button', { name: 'Reject' }).click(); await p.waitForTimeout(600);
    check('C reject without a reason is refused', (await L.api(p, 'GET', `/defects/${rej}`)).json.status === 'NEW' && (await dlg.count()) === 1);
    await dlg.locator('textarea').fill('Duplicate of an earlier report'); await dlg.getByRole('button', { name: 'Reject' }).click(); await p.waitForTimeout(1200);
    check('C with a reason the defect becomes REJECTED', (await L.api(p, 'GET', `/defects/${rej}`)).json.status === 'REJECTED');
    check('C a rejected defect is read-only (no Classify or Reject)', (await p.getByRole('button', { name: 'Classify', exact: true }).count()) === 0 && (await p.getByRole('button', { name: 'Reject', exact: true }).count()) === 0);
    // raise to CRITICAL at triage on a lot
    const lot2 = `LOT-F5-${RUN}-T`; L.db('new_lot', { code: lot2, template: 'LOT-24-1189' });
    const c = (await L.api(p, 'GET', '/defects/catalogue')).json; const ln = c.lines[0]; const minor = c.codes.find((x) => x.defaultSeverity !== 'CRITICAL');
    const onLot = (await L.api(p, 'POST', '/defects', { source: 'ROUTINE_OPERATION', inspectionId: null, unit: null, characteristicId: null, lotCode: lot2, lineId: ln.id, station: c.stations[ln.id][0], shiftId: c.shifts[0].id, detectedAt: new Date(Date.now() - 600000).toISOString(), code: minor.code, title: `F5 ${RUN} raise`, description: '', suggestedCategoryId: null, severity: minor.defaultSeverity, quantity: 1, locationZoneId: null, attachmentIds: [] }, { 'Idempotency-Key': crypto.randomUUID() })).json.reference;
    await go(p, `/defects/${onLot}`);
    await p.getByRole('button', { name: 'Classify', exact: true }).first().click(); await p.waitForTimeout(400);
    await f.nth(0).selectOption({ index: 2 }); await f.nth(1).selectOption({ index: 1 });
    await p.locator('main button[role=radio]', { hasText: 'Critical' }).click();
    await p.locator('main button.btn.p', { hasText: 'Classify' }).last().click(); await p.waitForTimeout(1200);
    check('C raising a defect on a lot to CRITICAL at triage holds the lot', (await L.api(p, 'GET', `/lots/${lot2}`)).json.status === 'HELD');
    check('C "Initiate NCR" is unavailable', !(await p.getByRole('button', { name: /Initiate NCR/ }).isEnabled().catch(() => false)));
  });

  await part('D lot page (QM-0102)', async () => {
    await go(p, `/lots/${globalThis.critLot}`);
    const t = await text(p);
    check('D lot HELD with the critical-defect reason and the defect in the chain', /Held|HELD|hold/i.test(t) && t.includes(globalThis.critRef), t.slice(0, 160));
    const rel = p.getByRole('button', { name: /Release/ }).first();
    await rel.click(); await p.waitForTimeout(400);
    const dlg = p.locator('dialog[open]');
    await dlg.locator('textarea').fill('Parts sorted and verified'); await dlg.locator('input[type=checkbox]').check().catch(() => {}); await dlg.getByRole('button', { name: /Release lot/ }).click(); await p.waitForTimeout(1200);
    check('D the QM releases it with a reason', (await L.api(p, 'GET', `/lots/${globalThis.critLot}`)).json.status !== 'HELD');
  });

  await part('E roles and sites', async () => {
    await L.signOut(p); await L.login(p, 'QI-0417');
    await go(p, `/defects/${globalThis.routineRef}`);
    check('E the inspector is offered no triage or reject', (await p.getByRole('button', { name: 'Classify', exact: true }).count()) === 0 && (await p.getByRole('button', { name: 'Reject', exact: true }).count()) === 0);
    await go(p, '/defects');
    check('E the inspector has no Export button', (await p.getByRole('button', { name: 'Export CSV' }).count()) === 0);
    await L.signOut(p); await L.login(p, 'AU-0050');
    await go(p, '/defects');
    check('E the auditor reads the inbox, with no Report button', (await p.locator('main table tbody tr').count()) > 0 && (await p.locator('a[href="/defects/new"]').count()) === 0);
    await go(p, `/defects/${globalThis.routineRef}`);
    check('E the auditor reads the detail, with no triage', (await text(p)).includes(globalThis.routineRef) && (await p.getByRole('button', { name: 'Classify', exact: true }).count()) === 0);
    await L.signOut(p); await L.login(p, 'QM-2001');
    await go(p, '/defects');
    check('E another site does not list Oran defects', !(await text(p)).includes(globalThis.routineRef));
    await go(p, `/defects/${globalThis.routineRef}`);
    check('E another site opening an Oran defect URL gets not found', /not found|404|introuvable/i.test(await text(p)));
    if (!globalThis.photo) throw new Error('no photo URL from part C');
    const ph = await p.evaluate(async (u) => (await fetch(u, { credentials: 'include' })).status, globalThis.photo);
    check('E another site cannot download an Oran photo', ph === 404 || ph === 403, String(ph));
    const csv = (await L.api(p, 'GET', '/defects/export')).json.content;
    check('E another site export has no Oran rows', !csv.includes(globalThis.routineRef));
    await L.signOut(p);
  });

  await part('M languages and phone layout', async () => {
    for (const [loc, words] of [['fr', /Signaler un défaut|Déclarer/], ['ar', /عيب/]]) {
      const dd = await L.device(loc); const q = dd.page;
      await q.setViewportSize({ width: 390, height: 844 });
      await L.login(q, 'QI-0417');
      for (const path of ['/defects/new', '/defects']) {
        await go(q, path);
        const over = await q.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        check(`M ${loc} 390 px ${path}: no horizontal scroll`, over <= 1, `${over}px`);
        check(`M ${loc} ${path}: translated`, words.test(await text(q)));
        if (loc === 'ar') check(`M ar ${path}: right to left`, (await q.evaluate(() => document.documentElement.dir)) === 'rtl');
        const small = await q.locator('main button:visible, main a:visible').evaluateAll((ns) => ns.filter((n) => { const r = n.getBoundingClientRect(); return r.height > 0 && r.height < 44 && r.width < 44; }).length);
        console.log(`  info ${loc} ${path}: ${small} visible controls smaller than 44x44 px`);
        await q.screenshot({ path: `/tmp/e2e-f5-${loc}-${path.replace(/\W/g, '')}.png`, fullPage: true });
      }
      await dd.browser.close();
    }
  });

  await d.browser.close();
  L.summary();
})();
