// Stage 6.2 A: offline queue identity and replay safety on a shared device (decision 30).
// A = QI-0417 (inspector), B = PS-0233 (supervisor, same site: B may write results, so only the owner rule stops B).
const L = require('./lib');
const { check } = L;
const A = 'QI-0417', B = 'PS-0233';
const RUN = Date.now().toString(36).slice(-4).toUpperCase();
const lot = (n) => `LOT-E2E-${RUN}-${n}`;
const byWho = (rows) => rows.map((r) => r.by).join(',');
const only = process.argv[2];
const scenario = async (name, fn) => {
  if (only && !name.startsWith(only)) return;
  console.log(`\n## ${name}`);
  try { await fn(); } catch (e) { check(`${name}: ran to the end`, false, e.message.split('\n')[0]); }
};

(async () => {
  await scenario('S1 same user reconnects', async () => {
    const d = await L.device(); const p = d.page;
    await L.login(p, A);
    const ins = await L.newInspection(p, lot(1));
    await L.cutWrites(p);
    await L.enterValue(p, ins.ref, '20.01');
    const q = await L.queue(p);
    check('S1 item queued with its owner and a signed token', q.length === 1 && q[0].owner?.userId && q[0].owner?.token, JSON.stringify(q[0]?.owner ? { ...q[0].owner, token: '…' } : null));
    await L.restoreWrites(p); await L.reconnect(p);
    check('S1 sent once and synced', (await L.queue(p))[0].status === 'synced');
    check('S1 recorded by A', byWho(L.db('results', { ref: ins.ref })) === A);
    const sent = d.writes.filter((w) => w.key === q[0].id);
    check('S1 replay carried the owner token', sent.some((w) => w.owner));
    check('S1 one idempotency record, owned by A', JSON.stringify(L.db('keys', { keys: [q[0].id] })) === JSON.stringify([{ key: q[0].id, user: A }]));
    await d.browser.close();
  });

  await scenario('S2 different user after sign-out', async () => {
    const d = await L.device(); const p = d.page;
    await L.login(p, A);
    const ins = await L.newInspection(p, lot(2));
    await L.cutWrites(p);
    await L.enterValue(p, ins.ref, '20.02');
    const [item] = await L.queue(p);
    await L.restoreWrites(p);
    await L.signOut(p);
    check('S2 sign-out keeps the pending item', (await L.queue(p)).find((i) => i.id === item.id)?.status === 'queued');
    const before = d.writes.length;
    await L.login(p, B); await L.reconnect(p);
    check('S2 nothing of A sent under B', !d.writes.slice(before).some((w) => w.key === item.id));
    check('S2 database unchanged', L.db('results', { ref: ins.ref }).length === 0);
    await p.goto(`${L.BASE}/inspections/sync`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(600);
    const text = await p.locator('main').innerText();
    check('S2 B sees an aggregate count only', /1 item\(s\) captured in another session/.test(text));
    check('S2 B sees no owner, label or value', !text.includes(ins.ref) && !text.includes(A) && !text.includes('20.02') && !text.includes('Samir'));
    check('S2 B has no retry or discard for it', (await p.locator('main table').count()) === 0);
    await L.signOut(p); await L.login(p, A); await L.reconnect(p);
    check('S2 A signs in again: sent, recorded by A', byWho(L.db('results', { ref: ins.ref })) === A);
    await d.browser.close();
  });

  await scenario('S3 session expiry during replay', async () => {
    const d = await L.device(); const p = d.page;
    await L.login(p, A);
    const ins = await L.newInspection(p, lot(3));
    await L.cutWrites(p);
    await L.enterValue(p, ins.ref, '20.03');
    const [item] = await L.queue(p);
    await d.ctx.clearCookies({ name: 'sessionid' }); // the server session is gone
    await L.restoreWrites(p); await L.reconnect(p);
    const after = (await L.queue(p)).find((i) => i.id === item.id);
    check('S3 replay refused with 401 keeps the item (blocked_auth)', after?.status === 'blocked_auth', after?.status);
    check('S3 session dialog shown', (await p.locator('dialog[open]').count()) === 1);
    check('S3 nothing written', L.db('results', { ref: ins.ref }).length === 0);
    await L.login(p, A);
    check('S3 owner signs in again: sent, recorded by A', byWho(L.db('results', { ref: ins.ref })) === A);
    await d.browser.close();
  });

  await scenario('S4 sign-out while a replay is in flight', async () => {
    const d = await L.device(); const p = d.page;
    await L.login(p, A);
    const ins = await L.newInspection(p, lot(4));
    await L.cutWrites(p);
    await L.enterValue(p, ins.ref, '20.04');
    const [item] = await L.queue(p);
    await L.restoreWrites(p);
    // A request still in flight when A signs out reaches the server after the logout, carrying A's old session
    // cookie. Browsers cancel fetches on navigation, so the late request is re-sent byte for byte from Node with
    // the cookies A had when it left.
    const oldCookies = await d.ctx.cookies();
    const cookie = oldCookies.map((c) => `${c.name}=${c.value}`).join('; ');
    const csrf = oldCookies.find((c) => c.name === 'csrftoken')?.value;
    await L.signOut(p);
    const late = await fetch(`${L.BASE}/api/v1/inspections/${ins.ref}/results`, { method: 'PUT', headers: { Cookie: cookie, 'X-CSRFToken': csrf, 'Content-Type': 'application/json', Referer: `${L.BASE}/`, 'Idempotency-Key': item.id, 'X-Crucible-Queue-Owner': item.owner.token }, body: JSON.stringify(item.payload.payload) });
    check('S4 the late in-flight request reached the server and got 401', late.status === 401, String(late.status));
    check('S4 the in-flight request wrote nothing', L.db('results', { ref: ins.ref }).length === 0);
    check('S4 no idempotency record', L.db('keys', { keys: [item.id] }).length === 0);
    // B signs in; even a deliberate replay of A's operation with A's token under B's session is refused
    await L.login(p, B);
    const forced = await L.api(p, 'PUT', `/inspections/${ins.ref}/results`, item.payload.payload, { 'Idempotency-Key': item.id, 'X-Crucible-Queue-Owner': item.owner.token });
    check('S4 A\'s operation under B\'s session: 409 queue_owner_mismatch', forced.status === 409 && forced.json?.code === 'queue_owner_mismatch', `${forced.status} ${forced.json?.code}`);
    const tampered = await L.api(p, 'PUT', `/inspections/${ins.ref}/results`, item.payload.payload, { 'Idempotency-Key': item.id, 'X-Crucible-Queue-Owner': item.owner.token.slice(0, -3) + 'abc' });
    check('S4 edited token: 409 queue_owner_invalid', tampered.status === 409 && tampered.json?.code === 'queue_owner_invalid', `${tampered.status}`);
    check('S4 still nothing written', L.db('results', { ref: ins.ref }).length === 0);
    check('S4 refusals audited without a site', L.db('refusals', { keys: [item.id] }).every((e) => e.site === null && e.actor === B) && L.db('refusals', { keys: [item.id] }).length === 2);
    await L.signOut(p); await L.login(p, A); await L.reconnect(p);
    check('S4 A signs in again: sent once, recorded by A', byWho(L.db('results', { ref: ins.ref })) === A);
    await d.browser.close();
  });

  await scenario('S5 network cut during replay (response lost)', async () => {
    const d = await L.device(); const p = d.page;
    await L.login(p, A);
    const ins = await L.newInspection(p, lot(5));
    await L.cutWrites(p);
    await L.enterValue(p, ins.ref, '20.05');
    const [item] = await L.queue(p);
    await L.restoreWrites(p);
    let first = true;
    await p.route(/\/results$/, async (r) => {
      if (r.request().method() === 'PUT' && first) { first = false; await r.fetch(); return r.abort('internetdisconnected'); } // server commits, client never hears
      return r.continue();
    });
    await L.reconnect(p);
    check('S5 item back in the queue after the lost response', (await L.queue(p)).find((i) => i.id === item.id)?.status === 'queued');
    check('S5 server already committed once', L.db('results', { ref: ins.ref }).length === 1);
    await L.reconnect(p);
    check('S5 retransmission answered from the idempotency record; synced', (await L.queue(p)).find((i) => i.id === item.id)?.status === 'synced');
    check('S5 still exactly one committed effect', L.db('results', { ref: ins.ref }).length === 1 && L.db('keys', { keys: [item.id] }).length === 1);
    await d.browser.close();
  });

  await scenario('S6 duplicate replay by another user (defect)', async () => {
    const d = await L.device(); const p = d.page;
    await L.login(p, A);
    const cat = (await L.api(p, 'GET', '/defects/catalogue')).json;
    const line = cat.lines[0]; const code = cat.codes.find((c) => c.defaultSeverity !== 'CRITICAL');
    const title = `E2E ${RUN} duplicate probe`;
    const body = { source: 'ROUTINE_OPERATION', inspectionId: null, unit: null, characteristicId: null, lotCode: null, lineId: line.id, station: cat.stations[line.id][0], shiftId: cat.shifts[0].id, detectedAt: new Date(Date.now() - 300000).toISOString(), code: code.code, title, description: '', suggestedCategoryId: code.categoryId, severity: code.defaultSeverity, quantity: 1, locationZoneId: null, attachmentIds: [] };
    const key = crypto.randomUUID();
    const me = (await L.api(p, 'GET', '/auth/me')).json;
    const a1 = await L.api(p, 'POST', '/defects', body, { 'Idempotency-Key': key, 'X-Crucible-Queue-Owner': me.queueOwnerToken });
    const a2 = await L.api(p, 'POST', '/defects', body, { 'Idempotency-Key': key, 'X-Crucible-Queue-Owner': me.queueOwnerToken });
    check('S6 owner retransmission: same reference', a1.status === 201 && a2.status === 201 && a1.json.reference === a2.json.reference);
    await L.signOut(p); await L.login(p, B);
    const b1 = await L.api(p, 'POST', '/defects', body, { 'Idempotency-Key': key }); // header stripped
    const meB = (await L.api(p, 'GET', '/auth/me')).json;
    const b2 = await L.api(p, 'POST', '/defects', body, { 'Idempotency-Key': key, 'X-Crucible-Queue-Owner': meB.queueOwnerToken });
    check('S6 same operation key from B refused (stripped or own token)', b1.status === 409 && b2.status === 409, `${b1.status} ${b2.status}`);
    const rows = L.db('defects', { title });
    check('S6 one defect, reported by A', rows.length === 1 && rows[0].by === A, JSON.stringify(rows));
    await d.browser.close();
  });

  await scenario('S7 two users sharing one device', async () => {
    const d = await L.device(); const p = d.page;
    await L.login(p, A);
    const insA = await L.newInspection(p, lot(7));
    await L.cutWrites(p); await L.enterValue(p, insA.ref, '20.07'); await L.restoreWrites(p);
    await L.signOut(p);
    await L.login(p, B);
    const insB = await L.newInspection(p, lot(8));
    await L.cutWrites(p); await L.enterValue(p, insB.ref, '20.08'); await L.restoreWrites(p);
    await L.reconnect(p);
    check('S7 B\'s own item sent under B', byWho(L.db('results', { ref: insB.ref })) === B);
    check('S7 A\'s item not sent under B', L.db('results', { ref: insA.ref }).length === 0);
    const owners = (await L.queue(p)).filter((i) => [insA.ref, insB.ref].includes(i.recordRef)).map((i) => i.status).sort();
    check('S7 both items kept apart on the device', owners.length === 2, owners.join(','));
    await L.signOut(p); await L.login(p, A); await L.reconnect(p);
    check('S7 A\'s item sent under A', byWho(L.db('results', { ref: insA.ref })) === A);
    await d.browser.close();
  });

  await scenario('S8 recovery after a failed sync', async () => {
    const d = await L.device(); const p = d.page;
    await L.login(p, A);
    const ins = await L.newInspection(p, lot(9));
    await L.cutWrites(p); await L.enterValue(p, ins.ref, '20.09'); await L.restoreWrites(p);
    const [item] = await L.queue(p);
    await p.route(/\/results$/, (r) => (r.request().method() === 'PUT' ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"detail":"server error"}' }) : r.continue()));
    await L.reconnect(p);
    await p.unrouteAll({ behavior: 'ignoreErrors' });
    check('S8 item failed and kept', (await L.queue(p)).find((i) => i.id === item.id)?.status === 'failed');
    await L.signOut(p); await L.login(p, B);
    await p.goto(`${L.BASE}/inspections/sync`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(500);
    check('S8 B cannot retry or discard it (no rows, count only)', (await p.locator('main table').count()) === 0 && /captured in another session/.test(await p.locator('main').innerText()));
    await L.signOut(p); await L.login(p, A);
    await p.goto(`${L.BASE}/inspections/sync`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(500);
    await p.getByRole('button', { name: 'Retry' }).first().click(); await p.waitForTimeout(1500);
    check('S8 owner retries: synced, recorded by A', (await L.queue(p)).find((i) => i.id === item.id)?.status === 'synced' && byWho(L.db('results', { ref: ins.ref })) === A);
    await d.browser.close();
  });

  await scenario('S9 legacy unowned item', async () => {
    const d = await L.device(); const p = d.page;
    await L.login(p, A);
    const ins = await L.newInspection(p, lot(10));
    const legacy = { id: crypto.randomUUID(), kind: 'inspection.result', label: `${ins.ref} · Unit 01 · C-01`, recordRef: ins.ref, payload: { inspectionId: ins.ref, payload: { unit: 1, characteristicId: ins.chars[0].id, expectedVersion: 0, value: 20.1 } }, createdAt: new Date().toISOString(), status: 'queued', attempts: 0 };
    await p.evaluate((x) => localStorage.setItem('crucible.syncQueue.v1', JSON.stringify([x])), legacy);
    await p.reload(); await p.waitForLoadState('networkidle'); await L.reconnect(p);
    check('S9 never sent', !d.writes.some((w) => w.key === legacy.id) && L.db('results', { ref: ins.ref }).length === 0);
    await p.goto(`${L.BASE}/inspections/sync`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(500);
    check('S9 shown only as a count, no discard', (await p.locator('main table').count()) === 0 && /1 item\(s\) captured in another session/.test(await p.locator('main').innerText()));
    check('S9 kept in storage (v1 untouched, copied to v2)', await p.evaluate((id) => !!localStorage.getItem('crucible.syncQueue.v1') && JSON.parse(localStorage.getItem('crucible.syncQueue.v2')).some((i) => i.id === id && i.owner === null), legacy.id));
    await d.browser.close();
  });

  L.summary();
})();
