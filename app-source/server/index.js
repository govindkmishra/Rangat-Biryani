import Fastify from 'fastify';
import fstatic from '@fastify/static';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
import limit from '@fastify/rate-limit';
import { fileURLToPath } from 'node:url';
import { pgRepo } from './repo-pg.js';
import { createService } from './service.js';
import { razorpay } from './razorpay.js';
import { pushSender } from './push.js';

const env = process.env;
export async function start({ port = Number(env.PORT) || 8080, databaseUrl = env.DATABASE_URL, clock } = {}) {
  if (!databaseUrl) throw new Error('DATABASE_URL is not set. See docs/LAUNCH-GUIDE.md.');
  const repo = await pgRepo(databaseUrl);
  const payments = env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET
    ? razorpay({ keyId: env.RAZORPAY_KEY_ID, keySecret: env.RAZORPAY_KEY_SECRET, webhookSecret: env.RAZORPAY_WEBHOOK_SECRET, base: env.RAZORPAY_BASE }) : null;
  const push = await pushSender(repo, env.PUBLIC_URL?.startsWith('https://') ? env.PUBLIC_URL : 'https://rangatbiryani.in');
  const service = await createService({ repo, payments, notify: push.notify, pushKey: push.key, ownerPassword: env.OWNER_PASSWORD, ...(clock ? { clock } : {}) });

  // Behind a host's proxy, this header carries the customer's real address.
  const ipHeader = (env.CLIENT_IP_HEADER || '').toLowerCase();
  const ipOf = (q) => (ipHeader && String(q.headers[ipHeader] || '')) || q.ip;
  const app = Fastify({ trustProxy: Number(env.TRUST_PROXY ?? 1) || false, bodyLimit: 1_500_000, logger: env.LOG === '1' });
  await app.register(helmet, {
    contentSecurityPolicy: { directives: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'", 'https://checkout.razorpay.com'], styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:', 'https://*.razorpay.com'], fontSrc: ["'self'", 'data:'], connectSrc: ["'self'", 'https://*.razorpay.com'],
      frameSrc: ['https://api.razorpay.com', 'https://checkout.razorpay.com'], objectSrc: ["'none'"], baseUri: ["'none'"], frameAncestors: ["'none'"], formAction: ["'self'", 'https://api.razorpay.com'],
      upgradeInsecureRequests: env.PUBLIC_URL?.startsWith('https://') ? [] : null,
    } },
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' }, crossOriginEmbedderPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' },
  });
  // The phone apps load from these fixed local addresses.
  await app.register(cors, { origin: ['https://localhost', 'capacitor://localhost'], methods: ['GET', 'POST'], maxAge: 86400 });
  await app.register(limit, { max: 300, timeWindow: '1 minute', keyGenerator: ipOf, errorResponseBuilder: () => Object.assign(new Error('Too many requests. Please wait a minute.'), { statusCode: 429 }) });

  app.get('/healthz', { config: { rateLimit: false } }, async () => ({ ok: true }));
  app.get('/api/images/:id', async (q, r) => {
    const i = await repo.image(q.params.id);
    if (!i) return r.code(404).send({ error: 'Not found' });
    return r.type(i.mime).header('cache-control', 'public, max-age=31536000, immutable').send(i.data);
  });
  await app.register(async (s) => {
    s.removeAllContentTypeParsers();
    s.addContentTypeParser('*', { parseAs: 'buffer' }, (_, b, d) => d(null, b));
    s.post('/api/webhooks/razorpay', async (q, r) => { const x = await service.webhook(q.body, q.headers['x-razorpay-signature']); return r.code(x.status).send(x.body); });
  });
  const run = async (q, r) => {
    const x = await service.handle({ method: q.method, path: q.url.split('?')[0].slice(4), query: q.query, body: q.body ?? {}, token: /^Bearer ([a-f0-9]{64})$/.exec(q.headers.authorization || '')?.[1] || null, ip: ipOf(q) });
    return r.code(x.status).header('cache-control', 'no-store').send(x.body);
  };
  app.get('/api/*', run);
  app.post('/api/orders', { config: { rateLimit: { max: 40, timeWindow: '10 minutes' } } }, run);
  app.post('/api/session', { config: { rateLimit: { max: 60, timeWindow: '10 minutes' } } }, run);
  app.post('/api/quote', { config: { rateLimit: { max: 90, timeWindow: '1 minute' } } }, run);
  app.post('/api/*', run);
  await app.register(fstatic, {
    root: fileURLToPath(new URL('../dist/web', import.meta.url)), extensions: ['html'], redirect: true,
    setHeaders: (r, p) => r.header ? r.header('cache-control', /\.(woff2|webp)$/.test(p) ? 'public, max-age=2592000' : 'no-cache') : r.setHeader('cache-control', /\.(woff2|webp)$/.test(p) ? 'public, max-age=2592000' : 'no-cache'),
  });
  app.setErrorHandler((e, q, r) => { if (!e.statusCode || e.statusCode >= 500) console.error(q.method, q.url, e); r.code(e.statusCode || 500).send({ error: e.statusCode && e.statusCode < 500 ? e.message : 'Something went wrong on our side. Please try again.' }); });
  await app.listen({ port, host: '0.0.0.0' });
  const stop = async () => { await app.close(); await repo.close(); };
  return { app, service, repo, stop };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = await start().catch((e) => { console.error(e.message); process.exit(1); });
  console.log('Rangat Biryani is running on port', s.app.server.address().port);
  for (const k of ['SIGTERM', 'SIGINT']) process.on(k, async () => { await s.stop(); process.exit(0); });
}
