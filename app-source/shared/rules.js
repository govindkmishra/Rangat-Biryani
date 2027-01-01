// Every business rule lives here, once. The server uses it to decide; the app
// uses the same code to explain. Pure functions only: no I/O, no clock reads.

export const DEFAULT_SETTINGS = {
  business: {
    name: 'Rangat Biryani', tagline: 'The Color of Real Biryani', phone: '9870543242',
    address: 'E-Block, Mansaram Park, Uttam Nagar, New Delhi - 110059',
    fssai: '23326006001338', instagram: 'rangatbiryani', upi: '',
  },
  hours: {
    open: '18:00', close: '23:00', closedDays: [2], closedDates: [],
    // Outside evening hours we only take bigger orders, with notice.
    advanceFrom: '12:00', advanceMin: 499, noticeMins: 120, daysAhead: 3,
  },
  paused: { on: false, message: '' },
  delivery: {
    lat: 28.6215, lng: 77.0565,
    // fee = base + perKm for each started km beyond `over`
    bands: [
      { max: 1, over: 0, base: 0, perKm: 0, by: 'Rangat rider' },
      { max: 5, over: 2, base: 35, perKm: 9, by: 'Rapido' },
      { max: 12, over: 5, base: 65, perKm: 12, by: 'Porter' },
    ],
    areas: [
      { name: 'Mansaram Park / Uttam Nagar East', km: 0.8 }, { name: 'Uttam Nagar West', km: 1.6 },
      { name: 'Bindapur', km: 2.4 }, { name: 'Dwarka Mor', km: 3.2 }, { name: 'Nawada / Mohan Garden', km: 4.1 },
      { name: 'Janakpuri', km: 5.5 }, { name: 'Vikaspuri', km: 6.4 }, { name: 'Dwarka Sector 6', km: 8.5 },
      { name: 'Rajouri Garden', km: 10.5 },
    ],
  },
  offers: [
    { code: 'RANGAT25', title: '25% off your first order', type: 'pct', value: 25, min: 199, cap: 0, firstOnly: true, excludeCombos: true, active: true, auto: true },
  ],
};

/* ---------- Indian time, whatever the phone or server is set to ---------- */
const IST = 330 * 60000;
export function ist(ms) {
  const d = new Date(ms + IST);
  return {
    date: d.toISOString().slice(0, 10), dow: d.getUTCDay(),
    mins: d.getUTCHours() * 60 + d.getUTCMinutes(),
  };
}
export const istToMs = (date, mins) => Date.parse(date + 'T00:00:00Z') + mins * 60000 - IST;
export const toMins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export function clock(mins) {
  const h = Math.floor(mins / 60) % 24, m = mins % 60;
  return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`;
}
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function dayLabel(ms, now) {
  const a = ist(ms).date, b = ist(now).date;
  if (a === b) return 'Today';
  if (a === ist(now + 864e5).date) return 'Tomorrow';
  return DAYS[ist(ms).dow];
}
export const timeLabel = (ms) => clock(ist(ms).mins);
export const whenLabel = (ms, now) => `${dayLabel(ms, now)}, ${timeLabel(ms)}`;

const dayClosed = (h, t) => h.closedDays.includes(t.dow) || h.closedDates.includes(t.date);

export function kitchenStatus(settings, now) {
  const h = settings.hours, t = ist(now), open = toMins(h.open), close = toMins(h.close);
  if (settings.paused.on) return { open: false, paused: true, text: settings.paused.message || 'We have paused orders for now. Please check back soon.' };
  if (!dayClosed(h, t) && t.mins >= open && t.mins < close) return { open: true, text: `Open till ${clock(close)}` };
  for (let i = 0; i < 15; i++) {
    const ms = istToMs(t.date, open) + i * 864e5;
    if (ms > now && !dayClosed(h, ist(ms))) {
      return { open: false, text: `Opens ${dayLabel(ms, now).replace('Today', 'today').replace('Tomorrow', 'tomorrow')} at ${clock(open)}`, nextOpen: ms };
    }
  }
  return { open: false, text: 'Closed for now' };
}

// Delivery times a customer may pick. Evening slots take any order;
// earlier slots need the advance-order minimum. All need notice.
export function slots(settings, now, subtotal = Infinity) {
  const h = settings.hours, out = [];
  if (settings.paused.on) return out;
  const earliest = now + h.noticeMins * 60000, today = ist(now).date;
  for (let i = 0; i < h.daysAhead; i++) {
    const day = istToMs(today, 0) + i * 864e5;
    if (dayClosed(h, ist(day))) continue;
    for (let m = toMins(h.advanceFrom); m <= toMins(h.close); m += 30) {
      const at = day + m * 60000;
      if (at < earliest) continue;
      const evening = m >= toMins(h.open);
      if (!evening && subtotal < h.advanceMin) continue;
      out.push(at);
    }
  }
  return out;
}

/* ---------- distance and delivery ---------- */
export function distanceKm(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}
export function locate(settings, place) {
  if (!place) return null;
  if (Number.isFinite(place.lat) && Number.isFinite(place.lng)) return distanceKm(settings.delivery, place);
  const area = settings.delivery.areas.find((a) => a.name === place.area);
  return area ? area.km : null;
}
export function deliveryFor(settings, km) {
  if (km == null) return null;
  for (const b of settings.delivery.bands) {
    if (km <= b.max) return { ok: true, km, by: b.by, fee: b.base + Math.max(0, Math.ceil(km - b.over)) * b.perKm };
  }
  return { ok: false, km, fee: 0, by: '' };
}

/* ---------- cart and bill (whole rupees) ---------- */
export class RuleError extends Error {
  constructor(code, message, extra = {}) { super(message); this.code = code; Object.assign(this, extra); }
}
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n);
const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);

// Turns what the phone sent (ids and quantities) into priced lines using the
// kitchen's own menu. Prices sent by the phone are never trusted.
export function priceLines(menu, rawLines) {
  if (!Array.isArray(rawLines) || !rawLines.length) throw new RuleError('empty', 'Your cart is empty.');
  if (rawLines.length > 40) throw new RuleError('too_many', 'That is a big order. Please call us to place it.');
  const byId = new Map(menu.map((m) => [m.id, m]));
  return rawLines.map((l) => {
    const it = byId.get(l?.item);
    if (!it) throw new RuleError('gone', 'A dish in your cart is no longer on the menu. Please remove it.', { item: String(l?.item) });
    if (!it.available) throw new RuleError('sold_out', `${it.name} is sold out right now.`, { item: it.id });
    const qty = int(l.qty, 1, 50);
    if (!qty) throw new RuleError('qty', `Please check the quantity for ${it.name}.`);
    let price = it.price, variant = null;
    if (it.variants.length) {
      variant = it.variants.find((v) => v.id === l.variant);
      if (!variant) throw new RuleError('variant', `Please choose a size for ${it.name}.`, { item: it.id });
      price = variant.price;
    }
    const choices = it.choices.map((c) => {
      const pick = l.choices?.[c.id];
      if (!c.options.includes(pick)) throw new RuleError('choice', `Please choose: ${c.name}.`, { item: it.id });
      return { id: c.id, name: c.name, pick };
    });
    const addons = [];
    for (const a of Array.isArray(l.addons) ? l.addons : []) {
      if (!it.addons.includes(a?.id) || addons.some((x) => x.id === a.id)) throw new RuleError('addon', `Please check the extras for ${it.name}.`);
      const src = byId.get(a.id), n = int(a.qty, 1, 20);
      if (!src || !n) throw new RuleError('addon', `Please check the extras for ${it.name}.`);
      if (!src.available) throw new RuleError('sold_out', `${src.name} is sold out right now.`, { item: src.id });
      addons.push({ id: src.id, name: src.name, price: src.price, qty: n });
    }
    const leaveOut = (Array.isArray(l.leaveOut) ? l.leaveOut : []).filter((x) => it.leaveOut.includes(x));
    const unit = price + addons.reduce((s, a) => s + a.price * a.qty, 0);
    return {
      item: it.id, name: it.name, variant: variant?.id || null, variantName: variant ? `${variant.name} (${variant.detail})` : '',
      choices, addons, leaveOut, note: clean(l.note, 120), qty, price, unit, total: unit * qty,
      combo: !!it.combo, leadMins: it.leadMins || 0,
    };
  });
}

export function offerResult(offer, lines, isFirst, now) {
  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  if (!offer || !offer.active || (offer.ends && ist(now).date > offer.ends)) return { ok: false, why: 'This code is not active.' };
  if (offer.firstOnly && !isFirst) return { ok: false, why: 'This offer is for your first order with us.' };
  if (subtotal < offer.min) return { ok: false, why: `Add ₹${offer.min - subtotal} more to use ${offer.code}.`, short: offer.min - subtotal };
  const base = offer.excludeCombos ? lines.filter((l) => !l.combo).reduce((s, l) => s + l.total, 0) : subtotal;
  if (!base) return { ok: false, why: 'Combos already have a reduced price, so this code does not apply to them.' };
  let amount = offer.type === 'flat' ? offer.value : Math.round((base * offer.value) / 100);
  if (offer.cap) amount = Math.min(amount, offer.cap);
  return { ok: true, amount: Math.min(amount, base) };
}

export function makeBill({ settings, menu, lines: raw, place, code, isFirst = true, now }) {
  const lines = priceLines(menu, raw);
  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  const wanted = clean(code, 20).toUpperCase();
  const offers = settings.offers.filter((o) => o.active);
  let offer = null, offerNote = '';
  if (wanted && wanted !== 'NONE') {
    const o = offers.find((x) => x.code === wanted);
    const r = o ? offerResult(o, lines, isFirst, now) : { ok: false, why: 'We do not recognise that code.' };
    if (r.ok) offer = { code: o.code, title: o.title, amount: r.amount };
    else offerNote = r.why;
  } else if (!wanted) {
    for (const o of offers.filter((x) => x.auto)) {
      const r = offerResult(o, lines, isFirst, now);
      if (r.ok && r.amount > (offer?.amount || 0)) offer = { code: o.code, title: o.title, amount: r.amount };
      else if (!r.ok && r.short && isFirst) offerNote = r.why;
    }
  }
  const delivery = deliveryFor(settings, locate(settings, place));
  const discount = offer?.amount || 0;
  return {
    lines, subtotal, offer, offerNote, discount, delivery,
    deliveryFee: delivery?.fee || 0, total: subtotal - discount + (delivery?.fee || 0),
  };
}

// Is this order allowed at this time? `slot` null means as soon as possible.
export function checkTiming({ settings, lines, subtotal, slot, now }) {
  const st = kitchenStatus(settings, now);
  if (st.paused) throw new RuleError('paused', st.text);
  const slow = lines.find((l) => l.leadMins > 0);
  if (slot == null) {
    if (!st.open) throw new RuleError('closed', `The kitchen is closed right now. ${st.text}. Please pick a delivery time.`);
    if (slow) throw new RuleError('needs_slot', `${slow.name} needs about ${slow.leadMins / 60} hours. Please pick a delivery time.`);
    return;
  }
  if (!slots(settings, now, subtotal).includes(slot)) {
    const h = settings.hours, t = ist(slot);
    if (t.mins < toMins(h.open) && subtotal < h.advanceMin) throw new RuleError('advance_min', `Deliveries before ${clock(toMins(h.open))} need an order of ₹${h.advanceMin} or more.`);
    throw new RuleError('slot', 'That delivery time is no longer available. Please pick another.');
  }
  if (slow && slot < now + slow.leadMins * 60000) throw new RuleError('slot', `${slow.name} needs more time. Please pick a later slot.`);
}

export function phone10(p) {
  const d = String(p ?? '').replace(/\D/g, '').replace(/^(0|91)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}
export const text = clean;
export const money = (n) => '₹' + Number(n).toLocaleString('en-IN');

export const STATUS = {
  awaiting_payment: 'Waiting for payment', placed: 'Received', cooking: 'On dum', out: 'On the way',
  delivered: 'Delivered', cancelled: 'Cancelled', expired: 'Payment not completed',
};
// An accepted order for much later is confirmed, but its dum has not started.
export const isBooked = (o, now) => o.status === 'cooking' && o.slot != null && o.slot - now > 2.25 * 3600e3;
export const statusLabel = (o, now) => (isBooked(o, now) ? 'Confirmed' : STATUS[o.status]);
export const NEXT = { placed: ['cooking', 'cancelled'], cooking: ['out', 'cancelled'], out: ['delivered', 'cancelled'] };

export function describeLine(l) {
  return [l.variantName, ...l.choices.map((c) => c.pick), ...l.addons.map((a) => `+ ${a.qty} ${a.name}`), ...l.leaveOut, l.note && `"${l.note}"`].filter(Boolean).join(' · ');
}
