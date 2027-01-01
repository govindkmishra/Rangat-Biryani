// WhatsApp ordering: no server. Orders are worked out and kept on the customer's
// phone, then sent to the kitchen as a WhatsApp message. Prices come from the
// website's menu file, and sold-out dishes, hours and pausing from app/kitchen.json.
import { createService } from '../../server/service.js';
import { memRepo } from '../../server/repo-mem.js';
import { MENU } from '../../shared/menu.js';
import { DEFAULT_SETTINGS, DAYS, describeLine, money, whenLabel, toMins } from '../../shared/rules.js';
import { serviceTransport, store } from './lib.js';

// Reads `id: "x", name: "...", price: 99` entries as text; the file is never run as code.
export function readPrices(js) {
  const p = {};
  for (const m of String(js).matchAll(/\bid:\s*"([\w-]+)",\s*name:\s*"[^"]*",\s*price:\s*(\d{1,6})\b/g)) if (Number(m[2]) > 0) p[m[1]] = Number(m[2]);
  return p;
}
const hhmm = (v, d) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : d);
const key = (s) => String(s).toLowerCase().replace(/[‘’`]/g, "'").replace(/\s+/g, ' ').trim();
export function applyControl(k = {}, prices = {}) {
  const s = structuredClone(DEFAULT_SETTINGS), h = s.hours;
  const off = new Set((Array.isArray(k.sold_out) ? k.sold_out : []).map(key));
  s.paused = { on: k.taking_orders === false, message: String(k.message_when_paused || '').slice(0, 160) };
  h.open = hhmm(k.opens, h.open); h.close = hhmm(k.closes, h.close);
  if (toMins(h.open) >= toMins(h.close)) { h.open = DEFAULT_SETTINGS.hours.open; h.close = DEFAULT_SETTINGS.hours.close; }
  if (toMins(h.advanceFrom) > toMins(h.open)) h.advanceFrom = h.open;
  if (Array.isArray(k.weekly_off)) h.closedDays = DAYS.map((d, i) => (k.weekly_off.some((x) => key(x) === key(d)) ? i : -1)).filter((i) => i >= 0);
  if (Array.isArray(k.closed_dates)) h.closedDates = k.closed_dates.filter((d) => /^\d{4}-\d\d-\d\d$/.test(d));
  const menu = MENU.map((m, i) => {
    const x = { ...structuredClone(m), sort: i * 10, available: !off.has(key(m.name)) && !off.has(m.id) };
    if (x.variants.length) { x.variants = x.variants.map((v) => ({ ...v, price: prices[`${m.id === 'shahi-chicken-curry' ? 'curry' : m.id}-${v.id}`] || v.price })); x.price = x.variants[0].price; }
    else x.price = prices[m.id] || m.price;
    return x;
  });
  return { settings: s, menu };
}

export async function waShop({ kitchenUrl, menuUrl, get = fetch }) {
  const repo = memRepo(), S = repo._state, kept = store.get('db');
  if (kept) for (const k of ['cust', 'phones', 'orders']) S[k] = new Map(kept[k] || []);
  const save = () => store.set('db', { cust: [...S.cust], phones: [...S.phones], orders: [...S.orders].sort((a, b) => b[1].placedAt - a[1].placedAt).slice(0, 50) });
  repo.activeCount = async () => 0; // nothing here can mark an order delivered
  const place = repo.placeOrder;
  repo.placeOrder = (...a) => { S.no = 100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000; return place(...a); };
  const svc = await createService({ repo });
  let ctl = store.get('control', { k: {}, p: {} }), last = 0;
  const use = async () => { const { settings, menu } = applyControl(ctl.k, ctl.p); for (const [k, v] of Object.entries(settings)) await repo.setSetting(k, v); for (const m of menu) await repo.saveItem(m); svc.fresh(); };
  await use();
  async function refresh(force) {
    if (!force && Date.now() - last < 20000) return;
    last = Date.now();
    const load = async (u) => { const r = await get(u, { cache: 'no-cache', signal: AbortSignal.timeout(4000) }); if (!r.ok) throw new Error(r.status); return r.text(); };
    const [k, p] = await Promise.allSettled([load(kitchenUrl), load(menuUrl)]);
    // A missing or mistyped file never breaks ordering: the last good one stays in use.
    if (k.status === 'fulfilled') try { const j = JSON.parse(k.value); if (j && typeof j === 'object') ctl = { ...ctl, k: j }; } catch { /* keep the old one */ }
    if (p.status === 'fulfilled') { const m = readPrices(p.value); if (Object.keys(m).length > 10) ctl = { ...ctl, p: m }; }
    store.set('control', ctl); await use();
  }
  const base = serviceTransport(svc);
  const mark = (o) => ({ ...o, wa: S.orders.get(o.id)?.data.wa || 'new' });
  const dress = (r) => (r.orders ? { ...r, orders: r.orders.filter((o) => o.status !== 'cancelled').map(mark) } : r.order ? { ...r, order: mark(r.order) } : r.no ? mark(r) : r);
  return async (method, path, body, token) => {
    if (path === '/shop') await refresh(); else if (path === '/orders') await refresh(true);
    const sent = path.match(/^\/orders\/([^/]+)\/sent$/);
    let r;
    if (sent) { r = await base('GET', `/orders/${sent[1]}`, null, token); await repo.updateOrder(r.id, {}, { data: { wa: 'sent' } }); }
    else if (path === '/me/delete') { for (const k of ['cust', 'phones', 'orders']) S[k].clear(); r = { ok: true }; }
    else r = await base(method, path, body, token);
    if (method !== 'GET') save();
    return dress(r);
  };
}

export function waText(o, now) {
  const a = o.address, b = o.bill, d = b.delivery;
  return [
    `*Rangat Biryani app order ${o.no}*`, '',
    ...o.lines.map((l) => `${l.qty} x ${l.name} = ${money(l.total)}${describeLine(l) ? `\n   ${describeLine(l)}` : ''}`), '',
    `Items: ${money(b.subtotal)}`,
    b.discount > 0 && `${b.offer.code}: -${money(b.discount)}`,
    `Delivery (${d.km.toFixed(1)} km, ${d.by}): ${b.deliveryFee ? money(b.deliveryFee) : 'Free'}`,
    `*Total: ${money(o.total)}*`,
    `Pay by: ${o.payMode === 'cash' ? 'Cash on delivery' : 'UPI on delivery'}`, '',
    `When: ${o.slot ? whenLabel(o.slot, now) : 'As soon as it is ready'}`,
    `Name: ${o.name}`, `Phone: ${o.phone}`,
    `Address: ${[a.line, a.landmark, a.area].filter(Boolean).join(', ')}`,
    a.lat != null && `Map: https://maps.google.com/?q=${a.lat.toFixed(6)},${a.lng.toFixed(6)}`,
    o.note ? `Note: ${o.note}` : null, '', 'Please confirm my order.',
  ].filter((x) => typeof x === 'string').join('\n').replace(/\n{3,}/g, '\n\n');
}
