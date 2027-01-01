// Thin Razorpay client. Amounts are paise. Docs: razorpay.com/docs/api
const enc = new TextEncoder();
export async function hmacHex(secret, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, typeof msg === 'string' ? enc.encode(msg) : msg))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
export function razorpay({ keyId, keySecret, webhookSecret, base = 'https://api.razorpay.com' }) {
  const auth = 'Basic ' + btoa(`${keyId}:${keySecret}`);
  async function call(method, path, body, headers = {}) {
    const r = await fetch(base + path, { method, headers: { authorization: auth, 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(12000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`Razorpay ${r.status}: ${j.error?.description || 'request failed'}`);
    return j;
  }
  return {
    keyId,
    createOrder: (rupees, receipt) => call('POST', '/v1/orders', { amount: rupees * 100, currency: 'INR', receipt }),
    payment: (id) => call('GET', `/v1/payments/${encodeURIComponent(id)}`),
    paymentsFor: async (orderId) => (await call('GET', `/v1/orders/${encodeURIComponent(orderId)}/payments`)).items || [],
    capture: (id, paise) => call('POST', `/v1/payments/${encodeURIComponent(id)}/capture`, { amount: paise, currency: 'INR' }),
    refund: (id, paise) => call('POST', `/v1/payments/${encodeURIComponent(id)}/refund`, { amount: paise }),
    verifyCheckout: async (orderId, paymentId, sig) => same(await hmacHex(keySecret, `${orderId}|${paymentId}`), sig),
    verifyWebhook: async (raw, sig) => !!webhookSecret && same(await hmacHex(webhookSecret, raw), sig),
  };
}
