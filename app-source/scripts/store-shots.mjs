// Store screenshots, taken from the real app. Needs a scratch PostgreSQL database.
import pg from 'pg'; import { chromium } from 'playwright-core'; import { mkdirSync } from 'node:fs'; import { istToMs } from '../shared/rules.js';
const DB = process.env.E2E_DATABASE_URL || 'postgres://rangat:rangat@127.0.0.1/rangat_e2e';
{ const c = new pg.Client(DB); await c.connect(); await c.query('drop schema public cascade; create schema public'); await c.end(); }
Object.assign(process.env, { OWNER_PASSWORD: 'kitchen-owner-1', TRUST_PROXY: '0' }); for (const k of ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET']) delete process.env[k];
const shift = istToMs('2027-01-01', 1170) - Date.now(); const { start } = await import('../server/index.js'); const S = await start({ port: 8124, databaseUrl: DB, clock: () => Date.now() + shift }); const B = 'http://127.0.0.1:8124';
const br = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] });
const post = async (p, b, t) => (await fetch(B + '/api' + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: JSON.stringify(b) })).json();
const staff = (await post('/admin/login', { username: 'owner', password: 'kitchen-owner-1' })).token;
for (const [dir, w, h, k] of [['play', 405, 810, 1080 / 405], ['apple-6.9', 440, 956, 3]]) {
  mkdirSync(`store/screenshots/${dir}`, { recursive: true });
  const x = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: k, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await x.newPage(); p.setDefaultTimeout(9000); const s = async (n) => { await p.waitForTimeout(700); await p.screenshot({ path: `store/screenshots/${dir}/${n}.png` }); }, b = (n) => p.getByRole('button', { name: n });
  await p.goto(B); await p.getByRole('heading', { name: "Nawab's Feast" }).waitFor(); await s('1-home');
  await p.locator('.chips').getByText('Degchi').click(); await p.waitForTimeout(900); await s('2-menu');
  await b("Add Nawab's Feast").click(); await s('3-customise'); await p.locator('.sheet-foot .btn').click();
  await p.getByRole('navigation', { name: 'Main' }).getByText('Offers').click(); await p.locator('.page img').first().waitFor(); await s('4-offers');
  await p.locator('.cartbar').click(); await p.locator('.sheet-foot .btn').click(); await p.getByLabel('Or choose your area').selectOption({ index: 1 }); await p.getByLabel(/^Flat or house/).fill('C-41, second floor'); await p.getByLabel('Name').fill('Meera'); await p.getByLabel('Mobile number').fill(dir === 'play' ? '9000000001' : '9000000002'); await b(/^Place order/).click(); await p.getByText('We have your order').waitFor();
  const o = (await (await fetch(B + '/api/admin/live', { headers: { authorization: 'Bearer ' + staff } })).json()).orders.find((z) => z.status === 'placed'); await post('/admin/orders/' + o.id, { to: 'cooking', eta: 45 }, staff); await p.getByText('Your order is on dum').waitFor({ timeout: 15000 }); await p.waitForTimeout(2200); await s('5-track');
  await post('/admin/orders/' + o.id, { to: 'out', name: 'Raju' }, staff); await post('/admin/orders/' + o.id, { to: 'delivered' }, staff); await p.getByText('The rangat has arrived').waitFor({ timeout: 15000 }); await p.waitForTimeout(2200); await s('6-delivered'); await x.close();
}
await br.close(); await S.stop();
