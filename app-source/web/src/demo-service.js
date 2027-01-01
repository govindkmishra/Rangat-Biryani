// Runs the real backend code inside the browser with an in-memory store, so the
// preview behaves exactly like the live system without touching real orders.
import { createService } from '../../server/service.js';
import { memRepo } from '../../server/repo-mem.js';
import { DEFAULT_SETTINGS, kitchenStatus, ist, istToMs } from '../../shared/rules.js';
export function previewClock() {
  const s = { ...DEFAULT_SETTINGS, paused: { on: false } }, t = Date.now();
  if (kitchenStatus(s, t).open && ist(t).mins < 22 * 60) return Date.now;
  let d = istToMs(ist(t).date, 19 * 60 + 30); while (!kitchenStatus(s, d).open) d += 864e5; // pretend it is 7:30 on the next open evening
  const shift = d - t; return () => Date.now() + shift;
}
export async function demoService({ notify } = {}) {
  const clock = previewClock(), pays = {}; let n = 1;
  const payments = { keyId: 'preview', createOrder: async (r) => { const id = 'order_' + n++; pays[id] = { id: 'pay_' + id, order_id: id, amount: r * 100, currency: 'INR', status: 'captured' }; return { id }; }, payment: async (id) => pays[id.slice(4)], paymentsFor: async () => [], verifyCheckout: async () => true, refund: async () => ({ id: 'rfnd' }) };
  return createService({ repo: memRepo(), payments, clock, notify });
}
export const demoPlatform = (x = {}) => ({ demo: true, site: '', img: (p) => p, locate: async () => { await new Promise((r) => setTimeout(r, 500)); return { lat: 28.6262, lng: 77.0589 }; }, pay: async (p) => { await new Promise((r) => setTimeout(r, 1200)); return { orderId: p.orderId, paymentId: 'pay_' + p.orderId, signature: 'preview' }; }, ...x });
// With no kitchen on the other side, move the order along by itself.
export function autoKitchen(svc) {
  setInterval(async () => {
    for (const o of await svc.repo.orders({ statuses: ['placed', 'cooking', 'out'] })) {
      const at = o.data.events.at(-1).at, age = svc.now() - at;
      const to = { placed: 'cooking', cooking: 'out', out: 'delivered' }[o.status];
      if (age > { placed: 5000, cooking: 12000, out: 9000 }[o.status]) await svc.repo.updateOrder(o.id, { status: [o.status] }, { status: to, updatedAt: svc.now(), data: to === 'cooking' ? { eta: o.slot || svc.now() + 35 * 60000 } : to === 'out' ? { rider: { name: 'Raju', phone: '', link: '' } } : { } }, { s: to, at: svc.now() });
    }
  }, 1500);
}
