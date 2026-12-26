// Stage 6.2 B and D: auditor schedule filters; dashboard heading and breadcrumb follow the site filter.
// Needs AD-0007 and AU-2090 on two sites, QM-0102 and AU-0050 on one (see README).
const L = require('./lib');
const { check } = L;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;
const ALL = { en: 'All assigned sites', fr: 'Tous les sites affectés', ar: 'كل المواقع المسندة' };

(async () => {
  // B. auditor schedule
  for (const who of ['AU-0050', 'QI-0417']) {
    const d = await L.device('en'); const p = d.page; const bad = [];
    p.on('response', (r) => { if (r.status() >= 400 && r.url().includes('/api/v1/')) bad.push(`${r.status()} ${new URL(r.url()).pathname}`); });
    await L.login(p, who);
    await p.goto(`${L.BASE}/inspections`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(800);
    const selects = p.locator('main select');
    const lineOpts = await selects.nth(0).locator('option').count();
    const shiftOpts = await selects.nth(2).locator('option').count().catch(() => 0);
    check(`B ${who}: schedule loads without any 4xx`, bad.length === 0, bad.join(', '));
    check(`B ${who}: line filter has options`, lineOpts > 1, String(lineOpts - 1));
    check(`B ${who}: shift filter has options`, shiftOpts > 1, String(shiftOpts - 1));
    if (who === 'AU-0050') check('B AU-0050: start-context still refused', (await L.api(p, 'GET', '/inspections/start-context')).status === 403);
    await p.screenshot({ path: `/tmp/e2e-schedule-${who}.png`, fullPage: true });
    await d.browser.close();
  }
  // D. dashboard heading
  for (const loc of ['en', 'fr', 'ar']) {
    for (const [who, multi] of [['AD-0007', true], ['AU-2090', true], ['QM-0102', false]]) {
      const d = await L.device(loc); const p = d.page;
      await L.login(p, who);
      await p.goto(`${L.BASE}/dashboard`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(900);
      const crumb = async () => (await p.locator('nav.crumb').innerText()).replace(/\s+/g, ' ');
      const eyebrow = async () => (await p.locator('.mast .eyebrow').first().innerText()).replace(/\s+/g, ' ');
      const opts = await p.locator('.dfilters select').first().locator('option').evaluateAll((ns) => ns.map((n) => [n.value, n.textContent]));
      const main = await p.locator('main').innerText();
      check(`D ${loc} ${who}: no site id anywhere on the page`, !UUID.test(main) && !UUID.test(await crumb()));
      if (multi) {
        check(`D ${loc} ${who}: all sites → heading and breadcrumb say "${ALL[loc]}"`, (await crumb()).includes(ALL[loc]) && (await eyebrow()).includes(ALL[loc]), `${await crumb()} | ${await eyebrow()}`);
        const [val, name] = opts[1];
        await p.locator('.dfilters select').first().selectOption(val); await p.waitForLoadState('networkidle'); await p.waitForTimeout(700);
        check(`D ${loc} ${who}: one site selected → heading and breadcrumb name it`, (await crumb()).includes(name) && (await eyebrow()).includes(name) && !(await crumb()).includes(ALL[loc]), `${await crumb()} | ${await eyebrow()}`);
      } else {
        const name = opts[1][1];
        check(`D ${loc} ${who}: single site keeps the site name`, (await crumb()).includes(name) && (await eyebrow()).includes(name), `${await crumb()} | ${await eyebrow()}`);
      }
      if (loc === 'ar') check(`D ar ${who}: right to left`, (await p.evaluate(() => document.documentElement.dir)) === 'rtl');
      await p.screenshot({ path: `/tmp/e2e-dash-${loc}-${who}.png` });
      await d.browser.close();
    }
  }
  L.summary();
})();
