// Same interface as repo-pg, held in memory. Runs the in-browser preview and
// the fast tests. Never used for real orders.
const cp = (x) => (x == null ? x : structuredClone(x));
export function memRepo() {
  const S = { settings: {}, items: new Map(), cust: new Map(), phones: new Map(), orders: new Map(), subs: new Map(), staff: new Map(), sess: new Map(), images: new Map(), no: 1001 };
  const list = (f = () => true) => cp([...S.orders.values()].filter(f).sort((a, b) => b.placedAt - a.placedAt || b.no - a.no));
  return {
    _state: S,
    close: async () => {},
    getSetting: async (k) => cp(S.settings[k]), setSetting: async (k, v) => { S.settings[k] = cp(v); },
    initSetting: async (k, v) => { S.settings[k] ??= cp(v); },
    items: async () => cp([...S.items.values()].sort((a, b) => a.sort - b.sort || (a.id < b.id ? -1 : 1))),
    saveItem: async (i) => { S.items.set(i.id, cp({ sort: 0, ...i })); }, deleteItem: async (id) => { S.items.delete(id); },
    saveImage: async (id, mime, buf) => { let s = ''; for (const b of buf) s += String.fromCharCode(b); return `data:${mime};base64,${btoa(s)}`; },
    image: async () => null,
    customerByToken: async (h) => cp([...S.cust.values()].find((c) => c.tokenHash === h)),
    createCustomer: async (c) => { S.cust.set(c.id, { phone: null, name: '', addresses: [], ...c }); return cp(S.cust.get(c.id)); },
    saveCustomer: async (c) => { Object.assign(S.cust.get(c.id), { phone: c.phone, name: c.name, addresses: cp(c.addresses) }); },
    eraseCustomer: async (id) => {
      for (const o of S.orders.values()) if (o.customerId === id) { o.customerId = null; o.name = 'Deleted customer'; o.phone = ''; delete o.data.address; delete o.data.feedback; delete o.data.note; }
      for (const [k, v] of S.subs) if (v.owner === id) S.subs.delete(k);
      S.cust.delete(id);
    },
    phoneKnown: async (p) => S.phones.has(p),
    addPhones: async (l, now) => { let n = 0; for (const p of l) if (!S.phones.has(p)) { S.phones.set(p, null); n++; } return n; },
    knownPhones: async () => S.phones.size,
    placeOrder: async (o, needFirst) => {
      if ([...S.orders.values()].some((x) => x.idem === o.idem)) return { conflict: 'idem' };
      if (needFirst && S.phones.has(o.phone)) return { conflict: 'first' };
      if (!S.phones.has(o.phone)) S.phones.set(o.phone, o.id);
      const full = { rzpOrder: null, rzpPayment: null, refund: '', ...cp(o), no: S.no++, updatedAt: o.placedAt };
      S.orders.set(o.id, full); return { order: cp(full) };
    },
    releasePhone: async (oid) => { for (const [k, v] of S.phones) if (v === oid && ![...S.orders.values()].some((o) => o.phone === k && o.id !== oid && !['cancelled', 'expired'].includes(o.status))) S.phones.delete(k); },
    orderById: async (id) => cp(S.orders.get(id)),
    orderByIdem: async (i) => list((o) => o.idem === i)[0], orderByRzp: async (i) => list((o) => o.rzpOrder === i)[0],
    ordersOf: async (c) => list((o) => o.customerId === c).slice(0, 50),
    orders: async ({ from = 0, to = 9e15, statuses = null, limit = 5000 }) => list((o) => o.placedAt >= from && o.placedAt < to && (!statuses || statuses.includes(o.status))).slice(0, limit),
    activeCount: async (p) => list((o) => o.phone === p && ['placed', 'cooking', 'out', 'awaiting_payment'].includes(o.status)).length,
    updateOrder: async (id, expect, patch, event) => {
      const o = S.orders.get(id);
      if (!o || Object.entries(expect).some(([k, v]) => ![].concat(v).includes(o[k]))) return undefined;
      const { data, ...rest } = cp(patch); Object.assign(o, rest); Object.assign(o.data, data || {});
      if (event) o.data.events = [...(o.data.events || []), event];
      return cp(o);
    },
    addSub: async (owner, sub) => { S.subs.set(sub.endpoint, { owner, sub }); }, subs: async (owner) => [...S.subs.values()].filter((s) => s.owner === owner).map((s) => s.sub), dropSub: async (e) => { S.subs.delete(e); },
    staffByName: async (u) => cp([...S.staff.values()].find((s) => s.username === u)),
    staff: async () => [...S.staff.values()].map(({ pass, ...s }) => s),
    saveStaff: async (s) => { S.staff.set(s.id, cp(s)); }, deleteStaff: async (id) => { S.staff.delete(id); for (const [k, v] of S.sess) if (v.sid === id) S.sess.delete(k); },
    addSession: async (h, sid, exp) => { S.sess.set(h, { sid, exp }); },
    session: async (h, now) => { const x = S.sess.get(h); if (!x || x.exp <= now) return undefined; const s = S.staff.get(x.sid); return s && { id: s.id, username: s.username, name: s.name, role: s.role }; },
    dropSession: async (h) => { S.sess.delete(h); }, dropSessions: async (sid) => { for (const [k, v] of S.sess) if (v.sid === sid) S.sess.delete(k); },
  };
}
