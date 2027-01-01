import http from 'node:http';
import { createHmac } from 'node:crypto';
// Behaves like the parts of Razorpay's API that we use, including signatures.
export async function mockRazorpay({ keyId = 'rzp_test_x', keySecret = 'sekret', webhookSecret = 'hook' } = {}) {
  const orders = {}, pays = {}, refunds = []; let n = 1, down = false;
  const srv = http.createServer((q, r) => {
    let b = ''; q.on('data', (c) => (b += c)).on('end', () => {
      const send = (c, j) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(JSON.stringify(j)); };
      if (down) return send(503, { error: { description: 'down' } });
      if (q.headers.authorization !== 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64')) return send(401, { error: { description: 'auth' } });
      const j = b ? JSON.parse(b) : {}; let m;
      if (q.method === 'POST' && q.url === '/v1/orders') { const id = 'order_' + n++; orders[id] = { id, ...j }; return send(200, orders[id]); }
      if ((m = /^\/v1\/orders\/(\w+)\/payments$/.exec(q.url))) return send(200, { items: Object.values(pays).filter((p) => p.order_id === m[1]) });
      if ((m = /^\/v1\/payments\/(\w+)$/.exec(q.url))) return pays[m[1]] ? send(200, pays[m[1]]) : send(400, { error: { description: 'no such payment' } });
      if ((m = /^\/v1\/payments\/(\w+)\/capture$/.exec(q.url))) { pays[m[1]].status = 'captured'; return send(200, pays[m[1]]); }
      if ((m = /^\/v1\/payments\/(\w+)\/refund$/.exec(q.url))) { const f = { id: 'rfnd_' + n++, payment_id: m[1], amount: j.amount }; refunds.push(f); return send(200, f); }
      send(404, { error: { description: q.url } });
    });
  });
  await new Promise((d) => srv.listen(0, '127.0.0.1', d));
  return {
    base: `http://127.0.0.1:${srv.address().port}`, keyId, keySecret, webhookSecret, refunds, orders,
    set down(v) { down = v; }, close: () => srv.close(),
    pay(orderId, { amount, status = 'captured' } = {}) {
      const id = 'pay_' + n++; pays[id] = { id, order_id: orderId, amount: amount ?? orders[orderId].amount, currency: 'INR', status };
      return { orderId, paymentId: id, signature: createHmac('sha256', keySecret).update(`${orderId}|${id}`).digest('hex') };
    },
    hook(paymentId, event = 'payment.captured') {
      const raw = Buffer.from(JSON.stringify({ event, payload: { payment: { entity: pays[paymentId] } } }));
      return { raw, sig: createHmac('sha256', webhookSecret).update(raw).digest('hex') };
    },
  };
}
