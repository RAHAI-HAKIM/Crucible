// F5 touch targets on an inspection-linked defect and its lot (approved 23 Dec 2026, branch
// fix/f5-inspection-touch-targets). Live mode against a scratch database.
//   TT1  every control on the defect detail page (all tabs) and the lot page is at least 44 × 44 px on touch
//        (390 px phone, 800 px and 1024 px tablets), in en, fr and ar; desktop (1440 px, mouse) keeps its sizes
//   TT2  enlarged links overlap no other control, and nothing covers them (5 points inside each control)
//   TT3  no horizontal overflow; the page layout around the links does not move (compared with E2E_BASE_BEFORE)
//   TT4  keyboard focus reaches each record link and shows a visible outline (every viewport)
//   TT5  the record links still navigate: lot page, inspection, related inspection, related defect
//   TT7  the section-header inspection link (Overview): every character of the identifier lies inside the link's
//        box and a tap anywhere over each character (its line, and 4 px inside the top and bottom of the box) reaches it; the heading beside it is not clipped and keeps its
//        height; at least 44 × 44 on touch; before/after text and box widths are saved (measurements-*.json)
//   TT6  related-defect rows (seeded data has none): a new lot with three routine defects; on the Related tab of one,
//        the two related-defect links are at least 44 × 44 on touch, do not overlap, and navigate (TT_PART=related)
// Run: POSTGRES_DB=crucible_browser node f5-touch-targets.js
//   TT_VIEWS=390,800 (optional): only these widths
//   TT_PART=related (optional): only TT6, which writes a lot and three defects to the database
//   E2E_BASE_BEFORE=http://… (optional): the unchanged frontend, for the layout comparison of TT3
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const L = require('./lib');
const { check } = L;

const OUT = process.env.E2E_OUT || path.resolve(__dirname, '..', 'reports', 'f5-touch-targets');
fs.mkdirSync(OUT, { recursive: true });
const BEFORE = process.env.E2E_BASE_BEFORE || '';
const info = (...a) => console.log('  info', ...a);

const VIEWS = [
  { name: 'phone 390', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, touch: true },
  { name: 'tablet 800', viewport: { width: 800, height: 1280 }, hasTouch: true, touch: true },
  { name: 'tablet 1024', viewport: { width: 1024, height: 768 }, hasTouch: true, touch: true },
  { name: 'desktop 1440', viewport: { width: 1440, height: 900 }, hasTouch: false, touch: false },
];
const LANGS = ['en', 'fr', 'ar'];
// TT_VIEWS=390,800 (optional): only these widths, so a run can be split into parts
const ONLY = (process.env.TT_VIEWS || '').split(',').filter(Boolean);

async function open(base, view, lang) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const { name, touch, ...opts } = view;
  const ctx = await browser.newContext({ ...opts, locale: lang });
  await ctx.addInitScript((l) => localStorage.setItem('crucible.locale', JSON.stringify(l)), lang);
  const p = await ctx.newPage();
  await p.goto(`${base}/accounts/login/`);
  await p.fill('input[name=work_id]', 'QM-0102');
  await p.fill('input[name=password]', 'demo-password-2026');
  await Promise.all([p.waitForLoadState('networkidle'), p.click('button[type=submit], input[type=submit]')]);
  await p.waitForTimeout(600);
  return { browser, p };
}
const go = async (p, base, url) => { await p.goto(base + url); await p.waitForLoadState('networkidle'); await p.waitForTimeout(700); };

/** Every visible control in main: box, coverage (points not hitting it), and whether it is a record link. */
const CONTROLS = 'main button, main a[href], main select, main input:not([type=hidden]), main textarea, [role=tab]';
const measure = (p) => p.evaluate(async (sel) => {
  const frame = () => new Promise((res) => requestAnimationFrame(res));
  window.scrollTo(0, 0); await frame();
  // boxes first, all in one state (scrolling one control into view can scroll the tab bar and move others)
  const els = [...document.querySelectorAll(sel)].filter((e) => {
    const s = getComputedStyle(e); const r = e.getBoundingClientRect();
    if (r.width <= 2 || r.height <= 2 || s.visibility === 'hidden' || s.display === 'none' || e.closest('[aria-hidden=true],[hidden],[inert]')) return false;
    return !(e.matches('input[type=file]') && (s.opacity === '0' || r.width < 4));
  });
  const out = els.map((e) => {
    const r = e.getBoundingClientRect();
    const name = (e.getAttribute('aria-label') || e.textContent || e.getAttribute('name') || '').replace(/\s+/g, ' ').trim().slice(0, 24);
    return { tag: e.tagName.toLowerCase(), name, record: e.matches('a.id'), href: e.getAttribute('href') || '', x: r.left + scrollX, y: r.top + scrollY, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, misses: 99 };
  });
  // then: is each control what a tap at 5 points inside it reaches (nothing on top of it)?
  for (let i = 0; i < els.length; i++) {
    const e = els[i];
    for (const block of ['center', 'start', 'end']) {
      e.scrollIntoView({ block, inline: 'nearest' }); await frame();
      const r = e.getBoundingClientRect();
      const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
      const pts = [[cx, cy], [r.left + 4, cy], [r.right - 4, cy], [cx, r.top + 4], [cx, r.bottom - 4]];
      out[i].misses = Math.min(out[i].misses, pts.filter(([x, y]) => { const h = document.elementFromPoint(x, y); return !(h && (h === e || e.contains(h))); }).length);
      if (!out[i].misses) break;
    }
  }
  for (const t of document.querySelectorAll('[role=tablist]')) t.scrollLeft = 0;
  window.scrollTo(0, 0); await frame();
  return out;
}, CONTROLS);
const overflow = (p) => p.evaluate(() => ({ doc: document.documentElement.scrollWidth - window.innerWidth, main: (() => { const m = document.querySelector('main'); return m ? m.scrollWidth - m.clientWidth : 0; })() }));
/** Pairs of controls whose boxes intersect by more than 1 px in both directions (one inside the other excluded). */
const overlaps = (list) => {
  const res = [];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i]; const b = list[j];
    const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    const inside = (u, v) => u.x >= v.x - 0.5 && u.y >= v.y - 0.5 && u.x + u.w <= v.x + v.w + 0.5 && u.y + u.h <= v.y + v.h + 0.5;
    if (ix > 1 && iy > 1 && !inside(a, b) && !inside(b, a)) res.push(`${a.name} × ${b.name} (${ix.toFixed(1)}×${iy.toFixed(1)})`);
  }
  return res;
};
/** Positions of the text blocks of main (headings, labels, values): a layout shift moves them. */
const textLayout = (p) => p.evaluate(async () => {
  // scrolled through once first, so lazily loaded content is in place on both pages
  window.scrollTo(0, document.documentElement.scrollHeight); await new Promise((r) => setTimeout(r, 600));
  window.scrollTo(0, 0); await new Promise((r) => setTimeout(r, 300));
  const rtl = document.documentElement.dir === 'rtl';
  return [...document.querySelectorAll('main :is(h1,h2,h3,dt,dd,p,th,td,.card-h,.tagrow)')].map((e) => {
    const r = e.getBoundingClientRect();
    // the heading beside a header record link gives up the link's room (TT7): its start edge, top and height must
    // not move, its width may shrink (its wrapping is checked by TT7)
    if (e.matches('.card-h:has(> .id-t) > h2')) return `${e.tagName}:start ${Math.round(rtl ? r.right : r.left)},${Math.round(r.top + scrollY)},h ${Math.round(r.height)}`;
    return `${e.tagName}:${Math.round(r.left + scrollX)},${Math.round(r.top + scrollY)},${Math.round(r.width)},${Math.round(r.height)}`;
  });
});

/** An inspection-linked defect with a lot, preferring one with related defects (seeded data; read only). */
async function setup() {
  const { browser, p } = await open(L.BASE, VIEWS[3], 'en');
  let data = null; let fallback = null;
  for (let pg = 1; pg <= 20 && !data; pg++) {
    const list = (await L.api(p, 'GET', `/defects?page=${pg}`)).json?.results ?? [];
    if (!list.length) break;
    for (const r of list.filter((x) => x.source === 'INSPECTION' && x.lot)) {
      const d = (await L.api(p, 'GET', `/defects/${r.ref}`)).json;
      if (!d?.inspectionContext?.inspectionId) continue;
      const hit = { ref: r.ref, lot: d.lot.code, inspection: d.inspectionContext.inspectionId, relDefects: d.related.defects.length, relInspections: d.related.inspections.length };
      if (hit.relDefects > 0 && hit.relInspections > 0) { data = hit; break; }
      fallback ??= hit;
    }
  }
  data ??= fallback;
  await browser.close();
  if (!data) throw new Error('no inspection-linked defect with a lot in the database');
  return data;
}

/** TT6: a fresh lot (Oran, QI-0417) with three routine defects reported on it; returns the first one's reference. */
async function setupRelated() {
  const d = await L.device('en'); const p = d.page;
  await L.login(p, 'QI-0417');
  const code = `LOT-TT-${Date.now().toString(36).slice(-4).toUpperCase()}`;
  await L.newInspection(p, code);
  const lot = (await L.api(p, 'GET', `/lots/${code}`)).json;
  const c = (await L.api(p, 'GET', '/defects/catalogue')).json;
  const st = c.stations[lot.line.id][0];
  const refs = [];
  for (let i = 0; i < 3; i++) {
    const r = await L.api(p, 'POST', '/defects', { source: 'ROUTINE_OPERATION', inspectionId: null, unit: null, characteristicId: null, lotCode: code, lineId: lot.line.id, station: st.code ?? st, shiftId: c.shifts[0].id, detectedAt: new Date(Date.now() - (i + 1) * 60000).toISOString(), code: c.codes[1].code, title: `TT related ${code} ${i}`, description: '', suggestedCategoryId: null, severity: c.codes[1].defaultSeverity, quantity: 1, locationZoneId: null, attachmentIds: [] }, { 'Idempotency-Key': crypto.randomUUID() });
    if (r.status !== 201) throw new Error(`defect ${r.status} ${JSON.stringify(r.json)}`);
    refs.push(r.json.reference);
  }
  await d.browser.close();
  return { lot: code, refs };
}

async function related() {
  const data = await setupRelated();
  info('lot', data.lot, 'defects', data.refs.join(' '));
  for (const view of VIEWS.filter((v) => !ONLY.length || ONLY.includes(String(v.viewport.width)))) {
    for (const lang of LANGS) {
      const tag = `${view.name} ${lang}`;
      const { browser, p } = await open(L.BASE, view, lang);
      await go(p, L.BASE, `/defects/${data.refs[0]}`);
      const tabs = await p.locator('[role=tab]').count();
      await p.locator('[role=tab]').nth(tabs - 2).click(); await p.waitForTimeout(500);
      const m = await measure(p);
      const rows = m.filter((c) => c.record && c.href.startsWith('/defects/'));
      check(`TT6 ${tag}: the Related tab lists the two other defects of the lot`, rows.length === 2, rows.map((c) => c.name).join(' '));
      if (view.touch) {
        const under = m.filter((c) => c.w < 44 || c.h < 44);
        check(`TT6 ${tag}: related-defect links and every other control at least 44 × 44 px`, under.length === 0, under.map((c) => `${c.tag}:${c.name}:${c.w}x${c.h}`).join(' | '));
      } else info(`${tag} related-defect links ${rows.map((c) => `${c.name} ${c.w}x${c.h}`).join(', ')}`);
      const ov = overlaps(m);
      check(`TT6 ${tag}: no two controls overlap`, ov.length === 0, ov.slice(0, 4).join(' | '));
      const covered = m.filter((c) => c.misses > 0);
      check(`TT6 ${tag}: no control is covered by another`, covered.length === 0, covered.map((c) => `${c.name}:${c.misses}`).join(' | '));
      const of = await overflow(p);
      check(`TT6 ${tag}: no horizontal overflow`, of.doc <= 1 && of.main <= 1, JSON.stringify(of));
      if (lang !== 'fr') await p.screenshot({ path: path.join(OUT, `${view.name.replace(' ', '-')}-${lang}-related-defects.png`), fullPage: true });
      if (lang === 'en') {
        await p.locator(`main .rel-row a.id[href="/defects/${data.refs[1]}"]`).click(); await p.waitForURL(new RegExp(`/defects/${data.refs[1]}$`), { timeout: 8000 });
        check(`TT5 ${tag}: a related-defect link opens that defect`, p.url().endsWith(`/defects/${data.refs[1]}`));
      }
      await browser.close();
    }
  }
  L.summary();
}

(async () => {
  if (process.env.TT_PART === 'related') return related();
  const data = await setup();
  info('defect', data.ref, 'lot', data.lot, 'inspection', data.inspection, 'related defects', data.relDefects, 'related inspections', data.relInspections);
  const record = { data, runs: [] };
  for (const view of VIEWS.filter((v) => !ONLY.length || ONLY.includes(String(v.viewport.width)))) {
    for (const lang of LANGS) {
      const tag = `${view.name} ${lang}`;
      const a = await open(L.BASE, view, lang); const p = a.p;
      const b = BEFORE ? await open(BEFORE, view, lang) : null;
      await go(p, L.BASE, `/defects/${data.ref}`);
      const tabs = await p.locator('[role=tab]').count();
      check(`${tag}: the inspection-linked defect page shows its tabs`, tabs >= 5, `${tabs} tabs`);
      for (let t = 0; t < tabs; t++) {
        await p.locator('[role=tab]').nth(t).click(); await p.waitForTimeout(500);
        const tabName = (await p.locator('[role=tab]').nth(t).innerText()).replace(/\s+/g, ' ').trim();
        if (b) {
          // TT3 layout: compared first, both pages untouched apart from the tab click
          await go(b.p, BEFORE, `/defects/${data.ref}`);
          await b.p.locator('[role=tab]').nth(t).click(); await b.p.waitForTimeout(500);
          const [x, y] = [await textLayout(p), await textLayout(b.p)];
          const moved = x.filter((v, i) => v !== y[i]);
          const diff = moved.length + Math.abs(x.length - y.length);
          const relatedTab = !!(await p.locator('main .rel-row').count());
          if (view.touch && relatedTab) info(`${tag} "${tabName}": ${diff} of ${x.length} text blocks moved (related rows made 44 px apart, by design)`);
          else check(`TT3 ${tag} defect "${tabName}": the layout is identical to the unchanged frontend`, diff === 0, `${diff} of ${x.length} moved: ${moved.slice(0, 3).join(' ')}`);
        }
        const m = await measure(p);
        const recs = m.filter((c) => c.record);
        const under = m.filter((c) => c.w < 44 || c.h < 44);
        record.runs.push({ view: view.name, lang, page: `defect/${tabName}`, records: recs.map(({ name, href, w, h }) => ({ name, href, w, h })) });
        if (view.touch) check(`TT1 ${tag} defect "${tabName}": every control at least 44 × 44 px (${m.length} controls, ${recs.length} record links)`, under.length === 0, under.map((c) => `${c.tag}:${c.name}:${c.w}x${c.h}`).join(' | '));
        else info(`${tag} defect "${tabName}": record links ${recs.map((c) => `${c.name} ${c.w}x${c.h}`).join(', ')}`);
        const covered = m.filter((c) => c.misses > 0);
        check(`TT2 ${tag} defect "${tabName}": no control is covered by another`, covered.length === 0, covered.map((c) => `${c.name}:${c.misses}`).join(' | '));
        const ov = overlaps(m);
        check(`TT2 ${tag} defect "${tabName}": no two controls overlap`, ov.length === 0, ov.slice(0, 4).join(' | '));
        const of = await overflow(p);
        check(`TT3 ${tag} defect "${tabName}": no horizontal overflow`, of.doc <= 1 && of.main <= 1, JSON.stringify(of));
        if (lang === 'ar' || (lang === 'en' && t === 0)) await p.screenshot({ path: path.join(OUT, `${view.name.replace(' ', '-')}-${lang}-defect-tab${t}.png`), fullPage: true });
      }
      // TT7 the section-header inspection link: the whole identifier is inside its box
      await p.locator('[role=tab]').first().click(); await p.waitForTimeout(400);
      const hl = await p.evaluate(() => {
        window.scrollTo(0, 0);
        const a = document.querySelector('main .card-h > a.id'); if (!a) return null;
        a.scrollIntoView({ block: 'center' });
        const b = a.getBoundingClientRect(); const node = [...a.childNodes].find((n) => n.nodeType === 3) || a.firstChild;
        const rg = document.createRange(); rg.selectNodeContents(a); const t = rg.getBoundingClientRect();
        const chars = []; const len = node.textContent.length;
        for (let i = 0; i < len; i++) { const c = document.createRange(); c.setStart(node, i); c.setEnd(node, i + 1); const r = c.getBoundingClientRect(); chars.push([r.left, r.right, r.top, r.bottom]); }
        const outside = chars.filter(([l, r, tp, bt]) => l < b.left - 0.5 || r > b.right + 0.5 || tp < b.top - 0.5 || bt > b.bottom + 0.5).length;
        // a tap anywhere in the 44 px column of a character: its centre line, and 4 px inside the box's top and bottom
        // (overflowing text is hit only on its own line, so the top and bottom points tell whether it is in the box)
        const column = ([l, r, tp, bt]) => [(tp + bt) / 2, b.top + 4, b.bottom - 4].every((y) => { const h = document.elementFromPoint((l + r) / 2, y); return !!h && (h === a || a.contains(h)); });
        const hit = column(chars[chars.length - 1]); const hitFirst = column(chars[0]);
        const columnsMissed = chars.filter((c) => !column(c)).length;
        const h2 = a.parentElement.querySelector(':scope > h2'); const hh = h2.getBoundingClientRect(); const card = a.parentElement;
        const ix = Math.min(hh.right, b.right) - Math.max(hh.left, b.left);
        return { text: a.textContent, textW: +t.width.toFixed(1), boxW: +b.width.toFixed(1), boxH: +b.height.toFixed(1), outside, lastHit: hit, firstHit: hitFirst, columnsMissed, headingW: +hh.width.toFixed(1), headingH: +hh.height.toFixed(1), headingClipped: h2.scrollWidth > h2.clientWidth + 1, headerOverflow: card.scrollWidth > card.clientWidth + 1, overlapX: +ix.toFixed(1) };
      });
      record.header = record.header || []; record.header.push({ view: view.name, lang, ...hl });
      check(`TT7 ${tag}: the section-header inspection link is present`, !!hl);
      if (hl) {
        check(`TT7 ${tag}: every character of ${hl.text} lies inside the link's box (text ${hl.textW} px, box ${hl.boxW} px)`, hl.outside === 0 && hl.boxW + 0.5 >= hl.textW, `${hl.outside} characters outside`);
        check(`TT7 ${tag}: a tap anywhere over each character (its line, and the top and bottom of the 44 px box) reaches the link`, hl.columnsMissed === 0 && hl.firstHit && hl.lastHit, JSON.stringify({ charactersMissed: hl.columnsMissed, first: hl.firstHit, last: hl.lastHit }));
        if (view.touch) check(`TT7 ${tag}: the link is at least 44 × 44 px`, hl.boxW >= 44 && hl.boxH >= 44, `${hl.boxW}x${hl.boxH}`);
        check(`TT7 ${tag}: the heading beside it is not clipped and does not overlap the link; the header does not overflow`, !hl.headingClipped && !hl.headerOverflow && hl.overlapX <= 0, JSON.stringify({ clipped: hl.headingClipped, overflow: hl.headerOverflow, overlapX: hl.overlapX, headingW: hl.headingW, headingH: hl.headingH }));
      }
      // TT4 keyboard focus and outline on each record link of the Overview and Related tabs
      for (const t of [0, tabs - 2]) {
        await p.locator('[role=tab]').nth(t).click(); await p.waitForTimeout(300);
        const res = await p.evaluate(() => [...document.querySelectorAll('main a.id')].filter((a) => a.getBoundingClientRect().width > 2).map((a) => { a.focus({ focusVisible: true }); const s = getComputedStyle(a); return { name: a.textContent, focused: document.activeElement === a, outline: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 1, label: a.textContent.trim().length > 0 }; }));
        // focus() from script may not trigger :focus-visible; a real Tab press does
        await p.keyboard.press('Tab'); await p.keyboard.press('Shift+Tab');
        let shown = 0;
        for (let k = 0; k < 60 && shown < res.length; k++) {
          await p.keyboard.press('Tab');
          const f = await p.evaluate(() => { const a = document.activeElement; if (!a || !a.matches('main a.id')) return null; const s = getComputedStyle(a); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 1; });
          if (f === true) shown++;
        }
        check(`TT4 ${tag} tab ${t}: every record link takes keyboard focus with a visible outline and has a name`, res.length > 0 && res.every((r) => r.focused && r.label) && shown >= res.length, `${shown}/${res.length} outlined by Tab`);
      }
      // the lot page
      await go(p, L.BASE, `/lots/${data.lot}`);
      const lm = await measure(p);
      const lunder = lm.filter((c) => c.w < 44 || c.h < 44);
      record.runs.push({ view: view.name, lang, page: 'lot', records: lm.filter((c) => c.record).map(({ name, href, w, h }) => ({ name, href, w, h })) });
      if (view.touch) check(`TT1 ${tag} lot page: every control at least 44 × 44 px (${lm.length} controls)`, lunder.length === 0, lunder.map((c) => `${c.tag}:${c.name}:${c.w}x${c.h}`).join(' | '));
      const lof = await overflow(p);
      check(`TT3 ${tag} lot page: no horizontal overflow`, lof.doc <= 1 && lof.main <= 1, JSON.stringify(lof));
      // TT5 navigation (once per view, in en)
      if (lang === 'en') {
        await go(p, L.BASE, `/defects/${data.ref}`);
        await p.locator(`main a.id[href="/lots/${data.lot}"]`).first().click(); await p.waitForURL(new RegExp(`/lots/${data.lot}`), { timeout: 8000 });
        check(`TT5 ${tag}: the lot link opens the lot page`, p.url().includes(`/lots/${data.lot}`));
        await go(p, L.BASE, `/defects/${data.ref}`);
        await p.locator(`main a.id[href="/inspections/${data.inspection}"]`).first().click(); await p.waitForURL(new RegExp(`/inspections/${data.inspection}`), { timeout: 8000 });
        check(`TT5 ${tag}: the inspection link opens the inspection`, p.url().includes(`/inspections/${data.inspection}`));
        await go(p, L.BASE, `/defects/${data.ref}`);
        await p.locator('[role=tab]').nth(tabs - 2).click(); await p.waitForTimeout(400);
        if (data.relDefects) {
          const relDefect = await p.locator('main .rel-row a.id[href^="/defects/"]').first().getAttribute('href');
          await p.locator('main .rel-row a.id[href^="/defects/"]').first().click(); await p.waitForURL(new RegExp(relDefect), { timeout: 8000 });
          check(`TT5 ${tag}: a related-defect link opens that defect`, p.url().endsWith(relDefect), relDefect);
        } else info('no related defect on this defect: related-defect navigation not exercised');
        await go(p, L.BASE, `/defects/${data.ref}`);
        await p.locator('[role=tab]').nth(tabs - 2).click(); await p.waitForTimeout(400);
        await p.locator('main .rel-row a.id[href^="/inspections/"]').first().click(); await p.waitForURL(/\/inspections\//, { timeout: 8000 });
        check(`TT5 ${tag}: a related-inspection link opens the inspection`, /\/inspections\/INS-/.test(p.url()));
      }
      await a.browser.close(); if (b) await b.browser.close();
    }
  }
  fs.writeFileSync(path.join(OUT, `measurements-${process.env.TT_LABEL || 'run'}.json`), JSON.stringify(record, null, 1));
  L.summary();
})();
