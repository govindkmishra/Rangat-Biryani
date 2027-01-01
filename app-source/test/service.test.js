import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { createService } from '../server/service.js';
import { memRepo } from '../server/repo-mem.js';
import { pgRepo, pgConfig } from '../server/repo-pg.js';
import { razorpay } from '../server/razorpay.js';
import { mockRazorpay } from './mock-razorpay.js';
import { istToMs, slots, DEFAULT_SETTINGS, makeBill, kitchenStatus } from '../shared/rules.js';
import { MENU } from '../shared/menu.js';

const URL_ = process.env.TEST_DATABASE_URL || 'postgres://rangat:rangat@127.0.0.1/rangat_test';
const FRI = istToMs('2027-01-01', 19 * 60 + 30), TUE = istToMs('2027-01-05', 19 * 60 + 30);
const near = { line: 'B-12, First floor', landmark: 'Near park', area: 'Mansaram Park / Uttam Nagar East' };
let phoneN = 9000000000;
const newPhone = () => String(phoneN++);

for (const kind of ['memory', 'postgres']) describe(kind, () => {
  let repo, svc, rz, now = FRI, sent = [], admin;
  const call = async (method, path, body, token, query) => svc.handle({ method, path, body, token, query, ip: '1.1.1.1' });
  const ok = async (...a) => { const r = await call(...a); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  const no = async (status, re, ...a) => { const r = await call(...a); assert.equal(r.status, status, JSON.stringify(r.body).slice(0, 300)); if (re) assert.match(r.body.error, re); return r.body; };
  const session = async () => (await ok('POST', '/session', {})).token;
  let i = 0;
  async function order(over = {}, token) {
    token ??= await session();
    const b = { idem: `idem-${kind}-${Date.now()}-${i++}`, name: 'Asha', phone: newPhone(), address: near, payMode: 'upi', slot: null, lines: [{ item: 'solo-rangat', qty: 2 }], ...over };
    if (b.expected === undefined) { const q = await call('POST', '/quote', { lines: b.lines, place: b.address, phone: b.phone, code: b.code }); b.expected = q.body.bill?.total; }
    return { r: await call('POST', '/orders', b, token), token, b };
  }
  const placed = async (...a) => { const x = await order(...a); assert.equal(x.r.status, 200, JSON.stringify(x.r.body)); return { ...x, o: x.r.body.order, pay: x.r.body.pay }; };
  const step = (id, body) => call('POST', `/admin/orders/${id}`, body, admin);

  before(async () => {
    if (kind === 'postgres') { const c = new pg.Client(URL_); await c.connect(); await c.query('drop schema public cascade; create schema public'); await c.end(); repo = await pgRepo(URL_); } else repo = memRepo();
    rz = await mockRazorpay();
    svc = await createService({ repo, payments: razorpay(rz), clock: () => now, notify: async (o, m) => { sent.push([o, m]); }, ownerPassword: 'correct-horse-9', log: { error() {} } });
    admin = (await ok('POST', '/admin/login', { username: 'owner', password: 'correct-horse-9' })).token;
  });
  after(async () => { rz.close(); await repo.close(); });

  test('shop shows the menu and is open on a Friday evening', async () => {
    const s = await ok('GET', '/shop');
    assert.equal(s.menu.length, MENU.length); assert.equal(s.status.open, true); assert.equal(s.menu[0].id, 'nawabs-feast');
    assert.ok(!JSON.stringify(s).includes('privateKey'));
  });
  test('first order: 25% off, free delivery nearby, kitchen is told', async () => {
    sent = [];
    const { o } = await placed();
    assert.equal(o.bill.subtotal, 298); assert.equal(o.bill.discount, 75); assert.equal(o.total, 223); assert.equal(o.status, 'placed'); assert.equal(o.bill.fssai, '23326006001338');
    assert.equal(sent[0][0], 'kitchen'); assert.match(sent[0][1].title, /₹223/);
  });
  test('second order with the same number gets no first-order offer', async () => {
    const a = await placed(); const b = await placed({ phone: '+91 ' + a.b.phone });
    assert.equal(b.o.bill.discount, 0); assert.equal(b.o.total, 298);
    await no(409, /already been used|total/, 'POST', '/orders', { ...b.b, idem: 'forced-expected-1', expected: 223 }, b.token);
  });
  test('two phones racing for the offer on one number: only one wins', async () => {
    const phone = newPhone(); const r = await Promise.all([1, 2, 3, 4].map(() => order({ phone, expected: 223 })));
    assert.equal(r.filter((x) => x.r.status === 200).length, 1);
  });
  test('tapping Place order twice makes one order', async () => {
    const t = await session(), body = { idem: 'double-tap-' + kind, phone: newPhone(), expected: 223 };
    const r = await Promise.all([order(body, t), order(body, t), order(body, t)]);
    assert.deepEqual([...new Set(r.map((x) => x.r.status))], [200]); assert.equal(new Set(r.map((x) => x.r.body.order.id)).size, 1);
  });
  test('prices sent by the phone are ignored', async () => {
    await no(409, /total has changed/, 'POST', '/orders', { idem: 'cheat-001', name: 'Asha', phone: newPhone(), address: near, payMode: 'upi', lines: [{ item: 'rangat-table', qty: 1, price: 1, unit: 1 }], expected: 1 }, await session());
    for (const lines of [[{ item: 'solo-rangat', qty: -3 }], [{ item: 'solo-rangat', qty: 1.5 }], [{ item: 'nope', qty: 1 }], [], null, [{ item: 'shahi-chicken-curry', qty: 1 }], [{ item: 'solo-rangat', qty: 1, addons: [{ id: 'cold-drink', qty: -5 }] }], [{ item: 'seekh-kebab', qty: 1, addons: [{ id: 'boondi-raita', qty: 1 }] }]]) assert.equal((await call('POST', '/quote', { lines })).status, 422, JSON.stringify(lines));
  });
  test('combos never get the first-order offer, other dishes in the cart do', async () => {
    const q = async (lines) => (await ok('POST', '/quote', { lines, phone: newPhone(), place: near })).bill;
    const duo = { item: 'nawab-duo', qty: 1, choices: { drink: 'Coke' } };
    assert.equal((await q([duo])).discount, 0); assert.equal((await q([duo, { item: 'nawabs-feast', qty: 1 }])).discount, 67);
    assert.equal((await q([{ item: 'solo-rangat', qty: 1 }])).offerNote, 'Add ₹50 more to use RANGAT25.');
  });
  test('sizes and extras are priced from the menu', async () => {
    const { bill } = await ok('POST', '/quote', { code: 'NONE', lines: [{ item: 'shahi-chicken-curry', variant: 'half', qty: 2, addons: [{ id: 'butter-roti', qty: 4 }] }] });
    assert.equal(bill.subtotal, (329 + 80) * 2);
  });
  test('delivery fee follows distance; too far is refused', async () => {
    const fee = async (place) => (await ok('POST', '/quote', { lines: [{ item: 'solo-rangat', qty: 1 }], place })).bill.delivery;
    assert.equal((await fee({ area: 'Uttam Nagar West' })).fee, 35); assert.equal((await fee({ area: 'Dwarka Mor' })).fee, 35 + 2 * 9);
    assert.equal((await fee({ area: 'Vikaspuri' })).fee, 65 + 2 * 12); assert.equal((await fee({ lat: 28.6215, lng: 77.0565 })).fee, 0);
    assert.equal((await fee({ lat: 28.9, lng: 77.5 })).ok, false);
    const r = (await order({ address: { line: 'Far away', lat: 28.9, lng: 77.5 } })).r; assert.equal(r.status, 400);
  });
  test('hours: Tuesday closed, late night closed, Darbar needs 2 hours, daytime needs ₹499', async () => {
    now = TUE; let r = (await order()).r; assert.equal(r.body.code, 'closed'); assert.match(r.body.error, /tomorrow at 6 PM/);
    now = istToMs('2027-01-01', 23 * 60); assert.equal((await order()).r.body.code, 'closed');
    now = FRI; assert.equal((await order({ lines: [{ item: 'office-darbar', qty: 1 }] })).r.body.code, 'needs_slot');
    now = istToMs('2027-01-01', 11 * 60); const noon2 = istToMs('2027-01-01', 14 * 60);
    assert.equal((await order({ slot: noon2 })).r.body.code, 'advance_min');
    assert.equal((await order({ slot: noon2, lines: [{ item: 'rangat-table', qty: 1 }] })).r.status, 200);
    assert.equal((await order({ slot: istToMs('2027-01-01', 20 * 60) })).r.status, 200);
    assert.equal((await order({ slot: istToMs('2027-01-01', 12 * 60) , lines: [{ item: 'rangat-table', qty: 1 }] })).r.body.code, 'slot');
    now = FRI;
    assert.ok(slots(DEFAULT_SETTINGS, istToMs('2027-01-04', 1000)).every((s) => new Date(s + 330 * 60000).getUTCDay() !== 2));
  });
  test('kitchen moves the order along; customer sees each step; wrong jumps refused', async () => {
    const { o, token } = await placed();
    assert.equal((await step(o.id, { to: 'delivered' })).status, 409); assert.equal((await step(o.id, { to: 'cooking' })).status, 400);
    assert.equal((await step(o.id, { to: 'cooking', eta: 45 })).status, 200);
    let v = await ok('GET', `/orders/${o.id}`, {}, token); assert.equal(v.status, 'cooking'); assert.equal(v.eta, now + 45 * 60000);
    await no(409, /already started/, 'POST', `/orders/${o.id}/cancel`, {}, token);
    assert.equal((await step(o.id, { to: 'out', name: 'Raju', phone: '9811111111', link: 'javascript:alert(1)' })).status, 400);
    assert.equal((await step(o.id, { to: 'out', name: 'Raju', phone: '9811111111', link: 'https://rapido.bike/t/1' })).status, 200);
    await no(400, /once it is delivered/, 'POST', `/orders/${o.id}/rate`, { rating: 5 }, token);
    await step(o.id, { action: 'paid', payMode: 'cash' }); await step(o.id, { to: 'delivered' });
    v = await ok('POST', `/orders/${o.id}/rate`, { rating: 5, feedback: 'Lovely' }, token);
    assert.equal(v.payStatus, 'paid'); assert.equal(v.payMode, 'cash'); assert.deepEqual(v.events.map((e) => e.s), ['placed', 'cooking', 'out', 'paid', 'delivered']);
  });
  test('two staff accept the same order at once: one succeeds', async () => {
    const { o } = await placed(); const r = await Promise.all([step(o.id, { to: 'cooking', eta: 30 }), step(o.id, { to: 'cooking', eta: 45 })]);
    assert.deepEqual(r.map((x) => x.status).sort(), [200, 409]);
  });
  test('cancelled first order gives the offer back', async () => {
    const a = await placed(); await ok('POST', `/orders/${a.o.id}/cancel`, {}, a.token);
    assert.equal((await placed({ phone: a.b.phone })).o.bill.discount, 75);
  });
  test('customers cannot see or touch each other’s orders; staff routes need sign-in', async () => {
    const a = await placed(), other = await session();
    for (const [m, p] of [['GET', ''], ['POST', '/cancel'], ['POST', '/rate'], ['POST', '/verify'], ['POST', '/cash'], ['POST', '/pay']]) await no(404, null, m, `/orders/${a.o.id}${p}`, {}, other);
    for (const [m, p] of [['GET', '/admin/live'], ['GET', '/admin/settings'], ['POST', '/admin/settings'], ['GET', '/admin/report'], ['POST', `/admin/orders/${a.o.id}`], ['POST', '/admin/menu/solo-rangat'], ['POST', '/admin/phones'], ['POST', '/admin/staff'], ['GET', '/admin/menu'], ['POST', '/admin/menu'], ['POST', '/admin/push']]) { await no(401, null, m, p, {}, other); await no(401, null, m, p, {}); }
  });
  test('online payment: not sent to the kitchen until the money is confirmed', async () => {
    sent = []; const { o, pay, token } = await placed({ payMode: 'online' });
    assert.equal(o.status, 'awaiting_payment'); assert.equal(pay.amount, 22300); assert.equal(sent.length, 0);
    await no(400, /could not confirm/, 'POST', `/orders/${o.id}/verify`, { orderId: pay.orderId, paymentId: 'pay_x', signature: 'f'.repeat(64) }, token);
    const p = rz.pay(pay.orderId); const v = await ok('POST', `/orders/${o.id}/verify`, p, token);
    assert.equal(v.status, 'placed'); assert.equal(v.payStatus, 'paid'); assert.equal(sent.filter((s) => s[0] === 'kitchen').length, 1);
    const h = rz.hook(p.paymentId); assert.equal((await svc.webhook(h.raw, h.sig)).status, 200);
    assert.equal(sent.filter((s) => s[0] === 'kitchen').length, 1, 'webhook after verify must not notify twice');
  });
  test('a validly signed payment of the wrong amount is not accepted', async () => {
    const { o, pay, token } = await placed({ payMode: 'online' }); const p = rz.pay(pay.orderId, { amount: 100 });
    assert.equal((await ok('POST', `/orders/${o.id}/verify`, p, token)).status, 'awaiting_payment');
  });
  test('phone dies after paying: webhook or the next look still confirms it', async () => {
    const a = await placed({ payMode: 'online' }); const h = rz.hook(rz.pay(a.pay.orderId, { status: 'authorized' }).paymentId);
    assert.equal((await svc.webhook(h.raw, 'bad')).status, 400); await svc.webhook(h.raw, h.sig);
    assert.equal((await ok('GET', `/orders/${a.o.id}`, {}, a.token)).status, 'placed');
    const b = await placed({ payMode: 'online' }); rz.pay(b.pay.orderId);
    assert.equal((await ok('GET', `/orders/${b.o.id}`, {}, b.token)).status, 'placed');
  });
  test('unpaid order lapses after 20 minutes, offer returns, late money is refunded', async () => {
    const a = await placed({ payMode: 'online' }); now += 21 * 60000;
    rz.down = true; assert.equal((await ok('GET', `/orders/${a.o.id}`, {}, a.token)).status, 'awaiting_payment', 'never expire while the gateway is unreachable'); rz.down = false;
    assert.equal((await ok('GET', `/orders/${a.o.id}`, {}, a.token)).status, 'expired');
    const n = rz.refunds.length, h = rz.hook(rz.pay(a.pay.orderId).paymentId); await svc.webhook(h.raw, h.sig); await svc.webhook(h.raw, h.sig);
    assert.equal(rz.refunds.length, n + 1); assert.equal((await placed({ phone: a.b.phone })).o.bill.discount, 75); now = FRI;
  });
  test('gateway down: order can switch to pay on delivery', async () => {
    rz.down = true; const a = await placed({ payMode: 'online' }); assert.equal(a.pay, undefined); rz.down = false;
    const v = await ok('POST', `/orders/${a.o.id}/cash`, { payMode: 'upi' }, a.token); assert.equal(v.status, 'placed'); assert.equal(v.payMode, 'upi');
  });
  test('kitchen cancels a paid order: refunded once; failed refund can be retried', async () => {
    const mk = async () => { const a = await placed({ payMode: 'online' }); await ok('POST', `/orders/${a.o.id}/verify`, rz.pay(a.pay.orderId), a.token); return a; };
    const a = await mk(), n = rz.refunds.length; assert.equal((await step(a.o.id, { to: 'cancelled' })).status, 400);
    const r = await step(a.o.id, { to: 'cancelled', reason: 'Out of chicken' }); assert.equal(r.body.refund, 'sent'); assert.equal(rz.refunds.length, n + 1); assert.equal(rz.refunds.at(-1).amount, 22300);
    const b = await mk(); rz.down = true; assert.equal((await step(b.o.id, { to: 'cancelled', reason: 'Out of chicken' })).body.refund, 'failed');
    assert.ok((await ok('GET', '/admin/live', {}, admin)).refundsFailed.some((x) => x.id === b.o.id)); rz.down = false;
    assert.equal((await step(b.o.id, { action: 'refund' })).body.refund, 'sent'); await step(b.o.id, { action: 'refund' }); assert.equal(rz.refunds.length, n + 2);
  });
  test('sold-out dishes cannot be ordered, alone or as an extra', async () => {
    await ok('POST', '/admin/menu/boondi-raita', { available: false }, admin);
    assert.equal((await order({ lines: [{ item: 'solo-rangat', qty: 2, addons: [{ id: 'boondi-raita', qty: 1 }] }] })).r.body.code, 'sold_out');
    await ok('POST', '/admin/menu/boondi-raita', { available: true }, admin);
  });
  test('menu editing: price change, new veg dish with photo, bad files refused, delete', async () => {
    let m = (await ok('POST', '/admin/menu/solo-rangat', { price: 159 }, admin)).menu; assert.equal(m.find((x) => x.id === 'solo-rangat').price, 159); await ok('POST', '/admin/menu/solo-rangat', { price: 149 }, admin);
    const png = 'data:image/png;base64,' + Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]).toString('base64');
    const r = await ok('POST', '/admin/menu', { name: 'Shaan-e-Paneer', section: 'curry', price: 199, diet: 'veg', img: png, imgNew: true }, admin);
    assert.equal(r.id, 'shaan-e-paneer'); assert.match(r.menu.find((x) => x.id === r.id).img, kind === 'memory' ? /^data:/ : /^\/api\/images\//);
    await no(400, /not a photo/, 'POST', '/admin/menu', { name: 'Bad', section: 'curry', price: 1, diet: 'veg', img: 'data:image/png;base64,' + btoa('<script>'), imgNew: true }, admin);
    await ok('POST', `/admin/menu/${r.id}/delete`, {}, admin);
  });
  test('settings: pause stops orders, bad values refused, kitchen staff limited', async () => {
    await ok('POST', '/admin/settings', { key: 'paused', value: { on: true, message: 'Back at 9' } }, admin); assert.match((await order()).r.body.error, /Back at 9/);
    await ok('POST', '/admin/settings', { key: 'paused', value: { on: false } }, admin);
    await no(400, /14 digits/, 'POST', '/admin/settings', { key: 'business', value: { phone: '9870543242', fssai: '123' } }, admin);
    await no(400, /after opening/, 'POST', '/admin/settings', { key: 'hours', value: { ...DEFAULT_SETTINGS.hours, close: '17:00' } }, admin);
    await no(400, null, 'POST', '/admin/settings', { key: 'offers', value: [{ code: 'X1Y', value: 95 }] }, admin);
    await ok('POST', '/admin/staff', { username: 'cook', password: 'kitchen-pass-1', role: 'kitchen' }, admin);
    const t = (await ok('POST', '/admin/login', { username: 'Cook', password: 'kitchen-pass-1' })).token;
    await ok('GET', '/admin/live', {}, t); await no(403, null, 'GET', '/admin/report', {}, t, { from: 0, to: 1 }); await no(403, null, 'POST', '/admin/settings', { key: 'hours', value: {} }, t); await no(403, null, 'POST', '/admin/phones', { text: '' }, t);
    await ok('POST', '/admin/menu/solo-rangat', { price: 1, available: true }, t); assert.equal((await ok('GET', '/shop')).menu.find((x) => x.id === 'solo-rangat').price, 149);
    const c = (await ok('GET', '/admin/settings', {}, admin)).staff.find((s) => s.username === 'cook'); await ok('POST', `/admin/staff/${c.id}/delete`, {}, admin); await no(401, null, 'GET', '/admin/live', {}, t);
  });
  test('past customers imported from a pasted list do not get the first-order offer', async () => {
    const r = await ok('POST', '/admin/phones', { text: 'Prince +91 98765 43210, Sunny 09876543211; total 898 on 12-11-2026 ref 123456789012345\n9876543210' }, admin); assert.equal(r.found, 2);
    assert.equal((await ok('POST', '/quote', { lines: [{ item: 'solo-rangat', qty: 2 }], phone: '9876543210' })).bill.discount, 0);
  });
  test('saving profile, deleting my data', async () => {
    const a = await placed(); await no(409, /in progress/, 'POST', '/me/delete', {}, a.token);
    await step(a.o.id, { to: 'cooking', eta: 20 }); await step(a.o.id, { to: 'out' }); await step(a.o.id, { to: 'delivered' });
    const me = await ok('GET', '/me', {}, a.token); assert.equal(me.addresses.length, 1); assert.equal(me.first, false);
    await ok('POST', '/me/delete', {}, a.token); await no(401, null, 'GET', '/me', {}, a.token);
    const rep = (await ok('GET', '/admin/report', {}, admin, { from: FRI - 1e9, to: FRI + 1e9 })).orders.find((x) => x.id === a.o.id); assert.equal(rep.phone, ''); assert.equal(rep.address, null); assert.equal(rep.total, 223);
  });
  test('password guessing is locked out; push addresses must be real push services', async () => {
    for (let n = 0; n < 8; n++) await no(401, null, 'POST', '/admin/login', { username: 'owner2', password: 'x' }); await no(429, null, 'POST', '/admin/login', { username: 'owner2', password: 'x' });
    await no(400, null, 'POST', '/push', { endpoint: 'http://169.254.169.254/x', keys: { p256dh: 'a', auth: 'b' } }, await session());
    await no(400, null, 'POST', '/push', { endpoint: 'https://evil.com/fcm.googleapis.com', keys: { p256dh: 'a', auth: 'b' } }, await session());
  });
  test('one number cannot stack more than 3 open orders', async () => { const phone = newPhone(); for (let n = 0; n < 3; n++) await placed({ phone }); assert.equal((await order({ phone })).r.status, 429); });
});

test('menu integrity: every price, photo and extra lines up', () => {
  const ids = new Set(MENU.map((m) => m.id)); assert.equal(ids.size, MENU.length);
  for (const m of MENU) { assert.ok(m.price > 0); for (const a of m.addons) { const x = MENU.find((y) => y.id === a); assert.ok(x && !x.variants.length && !x.choices.length, `${m.id} -> ${a}`); } }
  assert.deepEqual(MENU.find((m) => m.id === 'shahi-chicken-curry').variants.map((v) => v.price), [179, 329, 629], 'the one-piece curry is on request only');
  assert.ok(!MENU.find((m) => m.id === 'seekh-kebab').addons.includes('boondi-raita'), 'raita never goes with kebab');
});
test('closed date skips to the next open evening', () => {
  const s = { ...DEFAULT_SETTINGS, hours: { ...DEFAULT_SETTINGS.hours, closedDates: ['2027-01-04'] } };
  assert.match(kitchenStatus(s, istToMs('2027-01-04', 1200)).text, /Wednesday at 6 PM/);
});
test('hosted database addresses are read correctly and always use verified TLS', () => {
  const c = pgConfig('postgresql://u:p%40ss@ep-x.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require');
  assert.equal(c.connectionString, 'postgresql://u:p%40ss@ep-x.ap-southeast-1.aws.neon.tech/neondb'); assert.deepEqual(c.ssl, { rejectUnauthorized: true }); assert.equal(pgConfig(URL_).ssl, false);
});
