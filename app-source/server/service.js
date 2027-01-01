// The whole backend, independent of web framework and database.
// handle({method, path, body, token, ip}) -> {status, body}
import * as R from '../shared/rules.js';
import { MENU, SECTIONS } from '../shared/menu.js';
import { same } from './razorpay.js';

const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const secret = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const uid = () => crypto.randomUUID();
async function pbkdf(pw, salt, n) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: n }, k, 256));
}
const ITER = 310000;
export async function hashPassword(pw) { const s = secret().slice(0, 32); return `${ITER}:${s}:${await pbkdf(pw, s, ITER)}`; }
async function checkPassword(pw, stored) { const [n, s, h] = stored.split(':'); return same(await pbkdf(pw, s, Number(n)), h); }

class Http extends Error { constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; } }
const bad = (m, x) => new Http(400, m, x);
const PAY_WINDOW = 20 * 60000;
const ETAS = [20, 30, 45, 60, 90, 120, 150];

export async function createService({ repo, payments = null, notify = async () => {}, clock = Date.now, ownerPassword = null, pushKey = null, log = console }) {
  /* ---------- first run ---------- */
  for (const [k, v] of Object.entries(R.DEFAULT_SETTINGS)) await repo.initSetting(k, v);
  await repo.initSetting('sections', SECTIONS);
  if (!(await repo.getSetting('seeded'))) {
    for (const [i, m] of MENU.entries()) await repo.saveItem({ ...m, sort: i * 10 });
    await repo.setSetting('seeded', true);
  }
  if (ownerPassword && !(await repo.staff()).length) {
    if (ownerPassword.length < 10) throw new Error('OWNER_PASSWORD must be at least 10 characters.');
    await repo.saveStaff({ id: uid(), username: 'owner', name: 'Owner', role: 'owner', pass: await hashPassword(ownerPassword) });
  }

  // Settings and menu are read on every request; cache briefly to spare the database.
  let cache = null, cacheAt = 0;
  const fresh = () => { cache = null; };
  async function shop() {
    if (cache && Date.now() - cacheAt < 15000) return cache;
    const s = {};
    for (const k of Object.keys(R.DEFAULT_SETTINGS)) s[k] = await repo.getSetting(k);
    cache = { settings: s, menu: await repo.items(), sections: await repo.getSetting('sections') };
    cacheAt = Date.now();
    return cache;
  }

  const pub = (o) => ({
    id: o.id, no: `RA-${o.no}`, status: o.status, slot: o.slot, placedAt: o.placedAt, total: o.total, name: o.name, phone: o.phone,
    payMode: o.payMode, payStatus: o.payStatus, refund: o.refund, eta: o.data.eta || null, rider: o.data.rider || null,
    lines: o.data.lines, bill: o.data.bill, address: o.data.address || null, note: o.data.note || '', events: o.data.events || [],
    rating: o.data.rating || null, reason: o.data.reason || '',
  });
  const kitchenView = (o, known) => ({ ...pub(o), feedback: o.data.feedback || '', repeat: known, rzpPayment: o.rzpPayment || null });
  const ev = (s, by) => ({ s, at: clock(), ...(by ? { by } : {}) });

  /* ---------- who is asking ---------- */
  async function customer(token, make) {
    if (!token) { if (make) throw new Http(401, 'Please try again.'); return null; }
    return repo.customerByToken(await sha('c:' + token));
  }
  const need = async (token) => { const c = await customer(token); if (!c) throw new Http(401, 'Please restart the app and try again.'); return c; };
  async function staff(token, owner = false) {
    const s = token && await repo.session(await sha('s:' + token), clock());
    if (!s) throw new Http(401, 'Please sign in again.');
    if (owner && s.role !== 'owner') throw new Http(403, 'Only the owner can do this.');
    return s;
  }

  /* ---------- input ---------- */
  function readPlace(p, settings) {
    if (!p || typeof p !== 'object') return null;
    const lat = Number(p.lat), lng = Number(p.lng);
    if (p.lat != null && p.lng != null && Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180) return { lat, lng };
    return settings.delivery.areas.some((a) => a.name === p.area) ? { area: p.area } : null;
  }
  function readAddress(a, settings) {
    const place = readPlace(a, settings);
    if (!place) throw bad('Please set your delivery location.', { field: 'place' });
    const line = R.text(a.line, 160), landmark = R.text(a.landmark, 100);
    if (line.length < 4) throw bad('Please add your flat or house number and street.', { field: 'line' });
    return { id: R.text(a.id, 40) || uid(), label: R.text(a.label, 20) || 'Home', line, landmark, ...place };
  }

  /* ---------- payments ---------- */
  async function markPaid(o, paymentId, how) {
    const done = await repo.updateOrder(o.id, { payStatus: ['pending'], status: ['awaiting_payment'] },
      { payStatus: 'paid', status: 'placed', rzpPayment: paymentId, updatedAt: clock() }, ev('placed', how));
    if (done) { notify('kitchen', note(done)).catch(() => {}); return done; }
    const now = await repo.orderById(o.id);
    // Money arrived for an order that had already lapsed or been cancelled: send it back.
    if (now.payStatus === 'pending' && ['expired', 'cancelled'].includes(now.status)) {
      const p = await repo.updateOrder(o.id, { payStatus: ['pending'] }, { payStatus: 'paid', rzpPayment: paymentId, updatedAt: clock() }, ev('late_payment', how));
      if (p) return refund(p);
    }
    return now;
  }
  async function refund(o) {
    if (o.payStatus !== 'paid' || !o.rzpPayment || !payments) return o;
    const mine = await repo.updateOrder(o.id, { refund: ['', 'failed'] }, { refund: 'sending', updatedAt: clock() });
    if (!mine) return repo.orderById(o.id);
    try {
      const r = await payments.refund(o.rzpPayment, o.total * 100);
      return await repo.updateOrder(o.id, {}, { refund: 'sent', data: { refundId: r.id }, updatedAt: clock() }, ev('refund_sent'));
    } catch (e) {
      log.error('refund failed', o.id, e.message);
      return repo.updateOrder(o.id, {}, { refund: 'failed', updatedAt: clock() }, ev('refund_failed'));
    }
  }
  // Confirms with Razorpay itself that the money for this order is really there.
  async function settle(o, p) {
    if (!p || p.order_id !== o.rzpOrder || p.amount !== o.total * 100 || p.currency !== 'INR') return null;
    if (p.status === 'authorized') p = await payments.capture(p.id, p.amount).catch(() => payments.payment(p.id));
    return p.status === 'captured' ? markPaid(o, p.id, 'payment') : null;
  }
  async function reconcile(o) {
    if (o.status !== 'awaiting_payment' || !payments) return o;
    try {
      if (!o.rzpOrder) { if (clock() - o.placedAt < PAY_WINDOW) return o; } else {
        for (const p of await payments.paymentsFor(o.rzpOrder)) { const r = await settle(o, p); if (r) return r; }
      }
    } catch (e) { log.error('reconcile', o.id, e.message); return o; } // never expire on a network error
    if (clock() - o.placedAt < PAY_WINDOW) return o;
    const x = await repo.updateOrder(o.id, { status: ['awaiting_payment'] }, { status: 'expired', updatedAt: clock() }, ev('expired'));
    if (x) await repo.releasePhone(o.id);
    return x || repo.orderById(o.id);
  }
  let swept = 0;
  async function sweep() {
    if (!payments || Date.now() - swept < 60000) return;
    swept = Date.now();
    for (const o of await repo.orders({ statuses: ['awaiting_payment'], limit: 50 })) await reconcile(o);
  }

  const note = (o) => {
    const t = {
      placed: [`New order RA-${o.no} · ${R.money(o.total)}`, o.data.lines.map((l) => `${l.qty} x ${l.name}`).join(', ')],
      cooking: ['Your order is confirmed', 'Your food is being prepared.'],
      out: ['Your order is on the way', o.data.rider?.name ? `${o.data.rider.name} is bringing it to you.` : 'It will reach you shortly.'],
      delivered: ['Delivered. Enjoy your meal', 'Tell us how it was.'],
      cancelled: [`Order RA-${o.no} was cancelled`, o.data.reason || 'Please call us if you have a question.'],
    }[o.status];
    return t && { title: t[0], body: t[1], order: o.id, tag: o.id };
  };
  const tell = (o) => o.customerId && notify(o.customerId, note(o)).catch(() => {});

  async function cancel(o, from, reason, by) {
    const x = await repo.updateOrder(o.id, { status: from }, { status: 'cancelled', data: { reason }, updatedAt: clock() }, ev('cancelled', by));
    if (!x) return null;
    await repo.releasePhone(o.id);
    return refund(x);
  }

  /* ---------- customer routes ---------- */
  const routes = {
    'GET /shop': async () => {
      const { settings, menu, sections } = await shop(), now = clock();
      return { now, settings: { ...settings, offers: settings.offers.filter((o) => o.active) }, sections, menu, status: R.kitchenStatus(settings, now), online: !!payments, pushKey };
    },
    'POST /session': async () => {
      const token = secret();
      await repo.createCustomer({ id: uid(), tokenHash: await sha('c:' + token), createdAt: clock() });
      return { token };
    },
    'GET /me': async ({ token }) => {
      const c = await need(token), orders = [];
      for (const o of await repo.ordersOf(c.id)) orders.push(pub(await reconcile(o)));
      return { phone: c.phone, name: c.name, addresses: c.addresses, first: !c.phone || !(await repo.phoneKnown(c.phone)), orders };
    },
    'POST /me': async ({ token, body }) => {
      const c = await need(token), { settings } = await shop();
      if (body.name != null) c.name = R.text(body.name, 60);
      if (body.phone != null) { const p = R.phone10(body.phone); if (!p) throw bad('Please enter a valid 10-digit mobile number.', { field: 'phone' }); c.phone = p; }
      if (body.addresses != null) {
        if (!Array.isArray(body.addresses) || body.addresses.length > 10) throw bad('You can save up to 10 addresses.');
        c.addresses = body.addresses.map((a) => readAddress(a, settings));
      }
      await repo.saveCustomer(c);
      return { phone: c.phone, name: c.name, addresses: c.addresses };
    },
    'POST /me/delete': async ({ token }) => {
      const c = await need(token);
      if ((await repo.ordersOf(c.id)).some((o) => ['awaiting_payment', 'placed', 'cooking', 'out'].includes(o.status))) throw new Http(409, 'You have an order in progress. You can delete your data once it is delivered.');
      await repo.eraseCustomer(c.id);
      return { ok: true };
    },
    'POST /quote': async ({ body }) => {
      const { settings, menu } = await shop(), phone = R.phone10(body.phone);
      const isFirst = phone ? !(await repo.phoneKnown(phone)) : true;
      const bill = R.makeBill({ settings, menu, lines: body.lines, place: readPlace(body.place, settings), code: body.code, isFirst, now: clock() });
      return { bill, isFirst };
    },
    'POST /orders': async ({ token, body }) => {
      const c = await need(token), { settings, menu } = await shop(), now = clock();
      const idem = R.text(body.idem, 64);
      if (idem.length < 8) throw bad('Please try again.');
      const before = await repo.orderByIdem(idem);
      if (before) { if (before.customerId !== c.id) throw new Http(409, 'Please try again.'); return placed(before); }
      const name = R.text(body.name, 60), phone = R.phone10(body.phone);
      if (name.length < 2) throw bad('Please enter your name.', { field: 'name' });
      if (!phone) throw bad('Please enter a valid 10-digit mobile number.', { field: 'phone' });
      const address = readAddress(body.address || {}, settings);
      const payMode = ['upi', 'cash', 'online'].includes(body.payMode) ? body.payMode : null;
      if (!payMode || (payMode === 'online' && !payments)) throw bad('Please choose how you want to pay.', { field: 'pay' });
      const slot = body.slot == null ? null : Number(body.slot);
      const isFirst = !(await repo.phoneKnown(phone));
      const bill = R.makeBill({ settings, menu, lines: body.lines, place: address, code: body.code, isFirst, now });
      if (!bill.delivery?.ok) throw bad('We do not deliver that far yet. Please call us and we will try to help.', { field: 'place' });
      R.checkTiming({ settings, lines: bill.lines, subtotal: bill.subtotal, slot, now });
      // A second tap can land here just after the first one went through.
      const twin = async () => { const t = await repo.orderByIdem(idem); return t?.customerId === c.id ? placed(t) : null; };
      if (body.expected !== bill.total) { const t = await twin(); if (t) return t; }
      if (body.expected !== bill.total) throw new Http(409, 'The total has changed. Please check it and place the order again.', { code: 'total', bill });
      if ((await repo.activeCount(phone)) >= 3) throw new Http(429, 'You already have 3 orders in progress. Please call us to add another.');
      const firstOnly = bill.offer && settings.offers.find((o) => o.code === bill.offer.code)?.firstOnly;
      const { lines, ...sums } = bill;
      const status = payMode === 'online' ? 'awaiting_payment' : 'placed';
      const r = await repo.placeOrder({
        id: uid(), customerId: c.id, idem, phone, name, status, slot, placedAt: now, total: bill.total, payMode, payStatus: 'pending',
        data: { lines, bill: { ...sums, fssai: settings.business.fssai }, address, note: R.text(body.note, 200), known: !isFirst, events: [ev(status)] },
      }, !!firstOnly);
      if (r.conflict === 'first') { const t = await twin(); if (t) return t; }
      if (r.conflict === 'first') throw new Http(409, 'The first-order offer has already been used with this number.', { code: 'total' });
      if (r.conflict) return placed(await repo.orderByIdem(idem));
      c.name = name; c.phone = phone;
      c.addresses = [address, ...c.addresses.filter((a) => a.id !== address.id)].slice(0, 10);
      await repo.saveCustomer(c);
      if (status === 'placed') notify('kitchen', note(r.order)).catch(() => {});
      return placed(r.order);
    },
    'GET /orders/:id': async ({ token, p }) => pub(await reconcile(await mine(token, p.id))),
    'POST /orders/:id/pay': async ({ token, p }) => placed(await reconcile(await mine(token, p.id))),
    'POST /orders/:id/verify': async ({ token, p, body }) => {
      const o = await mine(token, p.id);
      if (o.status !== 'awaiting_payment') return pub(o);
      if (!payments || !o.rzpOrder || body.orderId !== o.rzpOrder || !(await payments.verifyCheckout(o.rzpOrder, String(body.paymentId), body.signature))) throw bad('We could not confirm this payment yet. If money was taken, it will update here shortly.');
      return pub((await settle(o, await payments.payment(body.paymentId))) || o);
    },
    'POST /orders/:id/cash': async ({ token, p, body }) => { // online payment did not go through: pay at the door instead
      const o = await reconcile(await mine(token, p.id));
      if (o.status !== 'awaiting_payment') return pub(o);
      const x = await repo.updateOrder(o.id, { status: ['awaiting_payment'], payStatus: ['pending'] }, { status: 'placed', payMode: body.payMode === 'cash' ? 'cash' : 'upi', updatedAt: clock() }, ev('placed'));
      if (x) notify('kitchen', note(x)).catch(() => {});
      return pub(x || await repo.orderById(o.id));
    },
    'POST /orders/:id/cancel': async ({ token, p }) => {
      const o = await mine(token, p.id);
      const x = await cancel(o, ['placed', 'awaiting_payment'], 'Cancelled by you', 'customer');
      if (!x) throw new Http(409, 'The kitchen has already started on this order. Please call us.');
      if (o.status === 'placed') notify('kitchen', { title: `RA-${o.no} cancelled by the customer`, body: '', order: o.id, tag: o.id }).catch(() => {});
      return pub(x);
    },
    'POST /orders/:id/rate': async ({ token, p, body }) => {
      const o = await mine(token, p.id), rating = Number(body.rating);
      if (o.status !== 'delivered') throw bad('You can rate the order once it is delivered.');
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw bad('Please choose 1 to 5 stars.');
      return pub(await repo.updateOrder(o.id, {}, { data: { rating, feedback: R.text(body.feedback, 500) }, updatedAt: clock() }));
    },
    'POST /push': async ({ token, body }) => { const c = await need(token); await sub(c.id, body); return { ok: true }; },

    /* ---------- kitchen routes ---------- */
    'POST /admin/login': async ({ body, ip }) => {
      const user = R.text(body.username, 40).toLowerCase(), key = `${ip}|${user}`, now = Date.now();
      const t = (tries.get(key) || []).filter((x) => now - x < 15 * 60000);
      if (t.length >= 8) throw new Http(429, 'Too many tries. Please wait 15 minutes.');
      const s = await repo.staffByName(user);
      const ok = await checkPassword(String(body.password || '').slice(0, 200), s?.pass || `${ITER}:x:${'0'.repeat(64)}`);
      if (!s || !ok) { tries.set(key, [...t, now]); if (tries.size > 5000) tries.clear(); throw new Http(401, 'Wrong name or password.'); }
      tries.delete(key);
      const token = secret();
      await repo.addSession(await sha('s:' + token), s.id, clock() + 30 * 864e5);
      return { token, me: { id: s.id, name: s.name, role: s.role, username: s.username } };
    },
    'POST /admin/logout': async ({ token }) => { await repo.dropSession(await sha('s:' + token)); return { ok: true }; },
    'GET /admin/live': async ({ token }) => {
      const me = await staff(token); await sweep();
      const { settings } = await shop(), now = clock();
      const active = await repo.orders({ statuses: ['placed', 'cooking', 'out'] });
      const start = R.istToMs(R.ist(now).date, 0);
      const today = await repo.orders({ from: start, statuses: ['delivered', 'cancelled'] });
      const trouble = (await repo.orders({ from: now - 7 * 864e5, statuses: ['cancelled', 'expired'] })).filter((o) => o.refund === 'failed');
      return { now, me, status: R.kitchenStatus(settings, now), paused: settings.paused, fssai: settings.business.fssai, orders: [...active, ...today].map((o) => kitchenView(o, o.data.known)), refundsFailed: trouble.map((o) => kitchenView(o)) };
    },
    'POST /admin/orders/:id': async ({ token, p, body }) => {
      const me = await staff(token), o = await repo.orderById(p.id);
      if (!o) throw new Http(404, 'Order not found.');
      if (body.action === 'paid') {
        const x = await repo.updateOrder(o.id, { payStatus: ['pending'], status: ['placed', 'cooking', 'out', 'delivered'] }, { payStatus: 'paid', ...(['upi', 'cash'].includes(body.payMode) ? { payMode: body.payMode } : {}), updatedAt: clock() }, ev('paid', me.name));
        return kitchenView(x || o, o.data.known);
      }
      if (body.action === 'refund') { await staff(token, true); return kitchenView(await refund(o), o.data.known); }
      if (body.action === 'rider') return kitchenView(await repo.updateOrder(o.id, {}, { data: { rider: rider(body) }, updatedAt: clock() }), o.data.known);
      const to = body.to;
      if (!R.NEXT[o.status]?.includes(to)) throw new Http(409, `This order is already "${R.STATUS[o.status]}".`);
      let x;
      if (to === 'cancelled') {
        const reason = R.text(body.reason, 200); if (reason.length < 3) throw bad('Please give a reason. The customer will see it.');
        x = await cancel(o, [o.status], reason, me.name);
      } else {
        const data = {};
        if (to === 'cooking') { const eta = Number(body.eta); if (!o.slot && !ETAS.includes(eta)) throw bad('Please choose when it will reach the customer.'); data.eta = o.slot || clock() + eta * 60000; }
        if (to === 'out') data.rider = rider(body);
        x = await repo.updateOrder(o.id, { status: [o.status] }, { status: to, data, updatedAt: clock() }, ev(to, me.name));
      }
      if (!x) throw new Http(409, 'Someone else just updated this order. Please look again.');
      tell(x);
      return kitchenView(x, o.data.known);
    },
    'GET /admin/menu': async ({ token }) => { await staff(token); const { menu, sections } = await shop(); return { menu, sections }; },
    'POST /admin/menu/:id': async ({ token, p, body }) => {
      const me = await staff(token), menu = await repo.items(), old = menu.find((m) => m.id === p.id);
      if (!old) throw new Http(404, 'Dish not found.');
      if (me.role !== 'owner' || Object.keys(body).every((k) => k === 'available')) await repo.saveItem({ ...old, available: !!body.available });
      else await repo.saveItem(await readItem({ ...old, ...body, id: old.id }, menu));
      fresh(); return { menu: (await shop()).menu };
    },
    'POST /admin/menu': async ({ token, body }) => {
      await staff(token, true);
      const menu = await repo.items(), base = R.text(body.name, 60).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'dish';
      let id = base, n = 2; while (menu.some((m) => m.id === id)) id = `${base}-${n++}`;
      await repo.saveItem(await readItem({ ...body, id, sort: Math.max(0, ...menu.map((m) => m.sort)) + 10 }, menu));
      fresh(); return { menu: (await shop()).menu, id };
    },
    'POST /admin/menu/:id/delete': async ({ token, p }) => {
      await staff(token, true); await repo.deleteItem(p.id);
      for (const m of await repo.items()) if (m.addons.includes(p.id)) await repo.saveItem({ ...m, addons: m.addons.filter((a) => a !== p.id) });
      fresh(); return { menu: (await shop()).menu };
    },
    'GET /admin/settings': async ({ token }) => { await staff(token); return { settings: (await shop()).settings, staff: await repo.staff(), known: await repo.knownPhones(), online: !!payments }; },
    'POST /admin/settings': async ({ token, body }) => {
      const me = await staff(token), key = body.key;
      if (key !== 'paused' && me.role !== 'owner') throw new Http(403, 'Only the owner can do this.');
      const check = { paused: okPaused, hours: okHours, business: okBusiness, delivery: okDelivery, offers: okOffers }[key];
      if (!check) throw bad('Unknown setting.');
      const cur = (await shop()).settings[key];
      await repo.setSetting(key, check(body.value || {}, cur)); fresh();
      return { settings: (await shop()).settings };
    },
    'POST /admin/phones': async ({ token, body }) => {
      await staff(token, true);
      const found = [...new Set((String(body.text || '').slice(0, 200000).match(/(?<!\d)(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g) || []).map(R.phone10).filter(Boolean))];
      const added = await repo.addPhones(found, clock());
      return { found: found.length, added, known: await repo.knownPhones() };
    },
    'POST /admin/staff': async ({ token, body }) => {
      const me = await staff(token, true), username = R.text(body.username, 40).toLowerCase(), pw = String(body.password || '');
      if (!/^[a-z0-9._-]{3,40}$/.test(username)) throw bad('Use 3 or more small letters or numbers for the sign-in name.');
      if (pw.length < 10 || pw.length > 200) throw bad('The password needs at least 10 characters.');
      const old = await repo.staffByName(username);
      const s = { id: old?.id || uid(), username, name: R.text(body.name, 40) || old?.name || username, role: old?.id === me.id ? 'owner' : (body.role === 'owner' ? 'owner' : 'kitchen'), pass: await hashPassword(pw) };
      await repo.saveStaff(s); if (old) await repo.dropSessions(old.id);
      return { staff: await repo.staff(), signedOut: old?.id === me.id };
    },
    'POST /admin/staff/:id/delete': async ({ token, p }) => {
      const me = await staff(token, true); if (me.id === p.id) throw bad('You cannot remove yourself.');
      await repo.deleteStaff(p.id); return { staff: await repo.staff() };
    },
    'GET /admin/report': async ({ token, query }) => {
      await staff(token, true);
      const from = Number(query.from), to = Number(query.to);
      if (!Number.isFinite(from) || !Number.isFinite(to) || to - from > 400 * 864e5) throw bad('Please choose a shorter period.');
      return { orders: (await repo.orders({ from, to, statuses: ['placed', 'cooking', 'out', 'delivered', 'cancelled'], limit: 20000 })).map((o) => kitchenView(o, o.data.known)) };
    },
    'POST /admin/push': async ({ token, body }) => { await staff(token); await sub('kitchen', body); return { ok: true }; },
  };
  const tries = new Map();

  async function mine(token, id) {
    const c = await need(token), o = await repo.orderById(id);
    if (!o || o.customerId !== c.id) throw new Http(404, 'Order not found.');
    return o;
  }
  async function placed(o) {
    if (o.status !== 'awaiting_payment') return { order: pub(o) };
    if (!o.rzpOrder) {
      try {
        const r = await payments.createOrder(o.total, `RA-${o.no}`);
        o = (await repo.updateOrder(o.id, { status: ['awaiting_payment'] }, { rzpOrder: r.id })) || o;
      } catch (e) { log.error('create payment', e.message); return { order: pub(o), payError: 'Online payment is not responding. You can try again or pay on delivery.' }; }
    }
    return { order: pub(o), pay: { key: payments.keyId, orderId: o.rzpOrder, amount: o.total * 100, name: o.name, phone: o.phone } };
  }
  async function sub(owner, s) {
    let host; try { const u = new URL(s?.endpoint); host = u.protocol === 'https:' && u.hostname; } catch { /* below */ }
    // Only real browser push services, so nobody can aim our server at another address.
    if (!host || !/(^|\.)(googleapis\.com|mozilla\.com|apple\.com|windows\.com)$/.test(host) || !s.keys?.p256dh || !s.keys?.auth) throw bad('Notifications are not available on this device.');
    await repo.addSub(owner, { endpoint: s.endpoint, keys: { p256dh: String(s.keys.p256dh), auth: String(s.keys.auth) } }, clock());
  }
  const rider = (b) => {
    const link = R.text(b.link, 300);
    if (link && !/^https:\/\/[^\s]+$/.test(link)) throw bad('The tracking link must start with https://');
    return { name: R.text(b.name, 40), phone: R.phone10(b.phone) || '', link };
  };

  /* ---------- checking what the dashboard sends ---------- */
  const num = (v, lo, hi, what) => { const n = Number(v); if (v === '' || v == null || !Number.isFinite(n) || n < lo || n > hi) throw bad(`Please check: ${what}.`); return n; };
  const whole = (v, lo, hi, what) => Math.round(num(v, lo, hi, what));
  const hhmm = (v, what) => { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw bad(`Please check: ${what}.`); return v; };
  const okPaused = (v) => ({ on: !!v.on, message: R.text(v.message, 160) });
  const okHours = (v, c) => {
    const o = { open: hhmm(v.open, 'opening time'), close: hhmm(v.close, 'closing time'), closedDays: (v.closedDays || []).filter((d) => Number.isInteger(d) && d >= 0 && d < 7), closedDates: (v.closedDates || []).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)).slice(0, 60), advanceFrom: hhmm(v.advanceFrom, 'earliest delivery time'), advanceMin: whole(v.advanceMin, 0, 100000, 'advance order minimum'), noticeMins: whole(v.noticeMins, 0, 1440, 'notice'), daysAhead: whole(v.daysAhead, 1, 14, 'days ahead') };
    if (R.toMins(o.open) >= R.toMins(o.close)) throw bad('Closing time must be after opening time.');
    if (R.toMins(o.advanceFrom) > R.toMins(o.open)) throw bad('The earliest delivery time must be before opening time.');
    return o;
  };
  const okBusiness = (v, c) => {
    const phone = R.phone10(v.phone); if (!phone) throw bad('Please enter a valid phone number.');
    if (!/^\d{14}$/.test(v.fssai)) throw bad('The FSSAI number has 14 digits.');
    return { ...c, phone, fssai: v.fssai, address: R.text(v.address, 200), instagram: R.text(v.instagram, 40).replace('@', ''), upi: R.text(v.upi, 60) };
  };
  const okDelivery = (v, c) => {
    const bands = (v.bands || []).map((b) => ({ max: num(b.max, 0.1, 50, 'distance'), over: num(b.over, 0, 50, 'included distance'), base: whole(b.base, 0, 2000, 'delivery fee'), perKm: whole(b.perKm, 0, 500, 'fee per km'), by: R.text(b.by, 30) })).sort((a, b) => a.max - b.max);
    if (!bands.length || bands.length > 8) throw bad('Please keep at least one delivery distance.');
    return { lat: num(v.lat, 6, 38, 'kitchen latitude'), lng: num(v.lng, 68, 98, 'kitchen longitude'), bands, areas: (v.areas || []).map((a) => ({ name: R.text(a.name, 60), km: num(a.km, 0, 50, 'area distance') })).filter((a) => a.name).slice(0, 60) };
  };
  const okOffers = (v) => {
    if (!Array.isArray(v) || v.length > 20) throw bad('Please check the offers.');
    const seen = new Set();
    return v.map((o) => {
      const code = R.text(o.code, 16).toUpperCase();
      if (!/^[A-Z0-9]{3,16}$/.test(code) || code === 'NONE' || seen.has(code)) throw bad('Each offer needs its own code, using letters and numbers only.');
      seen.add(code);
      const type = o.type === 'flat' ? 'flat' : 'pct';
      return { code, title: R.text(o.title, 60) || code, type, value: whole(o.value, 1, type === 'pct' ? 90 : 5000, 'offer value'), min: whole(o.min || 0, 0, 100000, 'offer minimum'), cap: whole(o.cap || 0, 0, 100000, 'offer limit'), firstOnly: !!o.firstOnly, excludeCombos: !!o.excludeCombos, active: !!o.active, auto: !!o.auto, ends: /^\d{4}-\d\d-\d\d$/.test(o.ends) ? o.ends : '' };
    });
  };
  async function readItem(b, menu) {
    const sections = await repo.getSetting('sections');
    const name = R.text(b.name, 60); if (name.length < 2) throw bad('Please enter a name for the dish.');
    if (!sections.some((s) => s.id === b.section)) throw bad('Please choose a menu section.');
    if (!['veg', 'egg', 'nonveg'].includes(b.diet)) throw bad('Please choose veg, egg or non-veg.');
    const variants = (b.variants || []).slice(0, 8).map((v, i) => ({ id: R.text(v.id, 20) || `v${i}-${secret().slice(0, 4)}`, name: R.text(v.name, 30), detail: R.text(v.detail, 40), serves: R.text(v.serves, 10), ...(/^\/img\/[\w-]+\.webp$/.test(v.img) ? { img: v.img } : {}), price: whole(v.price, 1, 100000, `price of ${v.name || 'size'}`) }));
    if (variants.some((v) => !v.name)) throw bad('Each size needs a name.');
    let img = typeof b.img === 'string' ? b.img : '';
    const up = img.startsWith('data:') && b.imgNew;
    if (up) {
      const m = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(img);
      if (!m || m[2].length > 900000) throw bad('That photo is too large. Please try another.');
      const raw = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
      const ok = (m[1] === 'image/png' && raw[0] === 0x89) || (m[1] === 'image/jpeg' && raw[0] === 0xff) || (m[1] === 'image/webp' && raw[0] === 0x52);
      if (!ok) throw bad('That file is not a photo we can use.');
      img = await repo.saveImage(uid(), m[1], raw);
    } else if (img && !/^(\/img\/[\w.-]+|\/api\/images\/[\w-]+|data:image\/)/.test(img)) img = '';
    return {
      id: b.id, sort: Number(b.sort) || 0, section: b.section, name, price: variants.length ? variants[0].price : whole(b.price, 1, 100000, 'price'), diet: b.diet, desc: R.text(b.desc, 240), serves: R.text(b.serves, 10), tag: R.text(b.tag, 20), img,
      available: b.available !== false, combo: b.section === 'combos', variants,
      choices: (b.choices || []).slice(0, 4).map((c) => ({ id: R.text(c.id, 20), name: R.text(c.name, 40), options: (c.options || []).map((x) => R.text(x, 30)).filter(Boolean).slice(0, 12) })).filter((c) => c.id && c.options.length),
      leaveOut: (b.leaveOut || []).map((x) => R.text(x, 30)).filter(Boolean).slice(0, 8),
      addons: [...new Set(b.addons || [])].filter((a) => a !== b.id && menu.some((m) => m.id === a && !m.variants.length && !m.choices.length)),
      leadMins: whole(b.leadMins || 0, 0, 1440, 'notice time'),
    };
  }

  /* ---------- router ---------- */
  const table = Object.entries(routes).map(([k, fn]) => {
    const [method, path] = k.split(' '), names = [];
    return { method, fn, names, re: new RegExp('^' + path.replace(/:(\w+)/g, (_, n) => { names.push(n); return '([\\w-]+)'; }) + '$') };
  });
  async function handle({ method, path, query = {}, body = {}, token = null, ip = '' }) {
    try {
      for (const r of table) {
        const m = r.method === method && r.re.exec(path);
        if (m) {
          if (body === null || typeof body !== 'object' || Array.isArray(body)) throw bad('Please try again.');
          return { status: 200, body: await r.fn({ body, query, token, ip, p: Object.fromEntries(r.names.map((n, i) => [n, m[i + 1]])) }) };
        }
      }
      return { status: 404, body: { error: 'Not found' } };
    } catch (e) {
      if (e instanceof R.RuleError) return { status: 422, body: { error: e.message, code: e.code, item: e.item } };
      if (e instanceof Http) return { status: e.status, body: { error: e.message, ...e.extra } };
      log.error(method, path, e);
      return { status: 500, body: { error: 'Something went wrong on our side. Please try again.' } };
    }
  }
  async function webhook(raw, signature) {
    if (!payments || !(await payments.verifyWebhook(raw, signature))) return { status: 400, body: { error: 'bad signature' } };
    const j = JSON.parse(new TextDecoder().decode(raw)), p = j.payload?.payment?.entity;
    if (['payment.captured', 'payment.authorized', 'order.paid'].includes(j.event) && p?.order_id) {
      const o = await repo.orderByRzp(p.order_id);
      if (o) await settle(o, await payments.payment(p.id));
    }
    return { status: 200, body: { ok: true } };
  }
  return { handle, webhook, repo, fresh, now: clock };
}
