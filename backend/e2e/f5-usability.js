// F5 audit: tablet touch targets (spec NF usability, 44 px) and the clicks needed to log a defect. Prints findings; no pass/fail.
// Run: POSTGRES_DB=crucible_e2e node f5-usability.js
const L = require('./lib');
const go = async (p, path) => { await p.goto(L.BASE + path); await p.waitForLoadState('networkidle'); await p.waitForTimeout(700); };
(async () => { const d = await L.device('en'); const p = d.page; await p.setViewportSize({ width: 800, height: 1280 });
  await L.login(p, 'QI-0417');
  // touch targets on a tablet (spec NF usability: at least 44 px on tablets)
  const ins = await L.newInspection(p, 'LOT-UX-' + Date.now().toString(36).slice(-4).toUpperCase());
  const ch = ins.chars[0];
  await L.api(p, 'PUT', `/inspections/${ins.ref}/results`, { unit: 1, characteristicId: ch.id, expectedVersion: 0, value: (ch.usl ?? 20.2) + 1 });
  const small = async () => p.evaluate(() => [...document.querySelectorAll('main button, main a[href], main select, main input:not([type=hidden]), main textarea, header button, header a[href], [role=tab]')].filter((e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.opacity !== '0' && (r.width < 44 || r.height < 44); }).map((e) => `${e.tagName.toLowerCase()}:${(e.getAttribute('aria-label') || e.textContent || e.getAttribute('name') || '').trim().slice(0, 18)}:${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
  for (const path of ['/defects', '/defects/new', `/defects/${(await L.api(p, 'GET', '/defects')).json.results[0].ref}`]) { await go(p, path); const s = await small(); const real = s.filter((x) => !/:1x1$/.test(x)); console.log('TOUCH', path, real.length, real.join(' | ')); }
  // clicks to log a defect from a failed check
  let clicks = 0; const click = async (loc) => { clicks++; await loc.click(); await p.waitForTimeout(500); };
  await go(p, `/inspections/${ins.ref}/execute?unit=1`);
  await click(p.locator('main button', { hasText: ch.name }).first());
  await click(p.locator('main a, main button', { hasText: /Log defect/ }).first());
  await p.waitForURL(/defects\/new/); await p.waitForLoadState('networkidle'); await p.waitForTimeout(800);
  const empty = await p.evaluate(() => [...document.querySelectorAll('main [aria-invalid], main select, main input, main textarea')].filter((e) => (e.required || e.closest('.field')?.querySelector('.req')) && !e.value).map((e) => e.name || e.id));
  console.log('EMPTY REQUIRED AFTER PREFILL', JSON.stringify(empty));
  const title = await p.locator('input[name=title]').inputValue(); console.log('title prefilled:', JSON.stringify(title));
  if (!title) { clicks++; await p.locator('input[name=title]').fill('Cote hors tolérance'); }
  await click(p.getByRole('button', { name: /Vérifier et envoyer|Review and submit/ }));
  await click(p.getByRole('button', { name: /Envoyer la déclaration|Submit report/ }));
  await p.waitForURL(/defects\/(submitted|DEF-)/, { timeout: 8000 }).catch(() => {});
  console.log('FROM FAILED CHECK: interactions', clicks, 'url', p.url().replace(L.BASE, ''), 'ref', ((await p.locator('main').innerText()).match(/DEF-\d{4}-\d{4}/) || [])[0]);
  // routine report minimal interactions
  clicks = 0; await go(p, '/defects/new');
  const s = p.locator('main select');
  const pick = async (i) => { clicks++; await s.nth(i).selectOption({ index: 1 }); await p.waitForTimeout(250); };
  await pick(0); await pick(1); await pick(2); await pick(3);
  const t2 = await p.locator('input[name=title]').inputValue(); if (!t2) { clicks++; await p.locator('input[name=title]').fill('Rayure'); }
  await click(p.getByRole('button', { name: /Vérifier et envoyer|Review and submit/ }));
  const errs = await p.locator('main [role=alert], main .err, main .field-error').allInnerTexts().catch(() => []);
  await click(p.getByRole('button', { name: /Envoyer la déclaration|Submit report/ })).catch(() => { clicks--; });
  await p.waitForURL(/defects\/(submitted|DEF-)/, { timeout: 8000 }).catch(() => {});
  console.log('ROUTINE: interactions', clicks, 'url', p.url().replace(L.BASE, ''), 'errors', JSON.stringify(errs).slice(0, 200));
  await d.browser.close(); })();
