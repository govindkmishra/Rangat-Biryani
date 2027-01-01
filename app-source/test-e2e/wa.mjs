// WhatsApp version, served the way GitHub Pages serves it: under /Rangat-Biryani/app/.
import { chromium } from 'playwright-core'; import http from 'node:http'; import { readFileSync, existsSync } from 'node:fs'; import assert from 'node:assert/strict'; import { AxeBuilder } from './axe.mjs';
const root = process.env.WA_ROOT || 'dist/wa', site = process.env.SITE || (existsSync('../assets/js') ? '..' : '../rangat-biryani'), shots = process.env.SHOTS;
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', woff2: 'font/woff2', json: 'application/json', png: 'image/png', webmanifest: 'application/manifest+json' };
let ctl = JSON.parse(readFileSync('web/wa/kitchen.json')), raw = null, down = false, solo = null; const miss = [];
const s = http.createServer((q, r) => {
  let p = q.url.split('?')[0]; const send = (b) => { r.writeHead(200, { 'content-type': T[p.split('.').pop()] || 'application/octet-stream' }); r.end(b); };
  try {
    if (down) return r.destroy();
    if (p.endsWith('/app/')) p += 'index.html';
    if (p.endsWith('kitchen.json')) return send(raw ?? JSON.stringify(ctl));
    if (p.endsWith('menu-data.js')) { let t = readFileSync(site + '/assets/js/menu-data.js', 'utf8'); if (solo) t = t.replace('name: "Solo Rangat", price: 149', `name: "Solo Rangat", price: ${solo}`); return send(t); }
    assert.ok(p.startsWith('/Rangat-Biryani/app/')); send(readFileSync(root + p.slice('/Rangat-Biryani/app'.length)));
  } catch { miss.push(p); r.writeHead(404); r.end(); }
}).listen(8212);
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 412, height: 860 }, isMobile: true, hasTouch: true, timezoneId: 'Asia/Kolkata', serviceWorkers: 'allow' });
await ctx.route('https://wa.me/**', (r) => r.fulfill({ contentType: 'text/html', body: 'whatsapp' }));
const p = await ctx.newPage(); p.setDefaultTimeout(8000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const at = new Date('2027-01-02T19:30:00+05:30'); await p.clock.install({ time: at }); // Saturday evening, open
const btn = (n, exact) => p.getByRole('button', { name: n, exact }), shot = (n) => shots && p.screenshot({ path: `${shots}/wa-${n}.png` });
const axe = async (n) => { const v = await AxeBuilder(p); assert.deepEqual(v, [], n); };
const url = 'http://localhost:8212/Rangat-Biryani/app/';
await p.goto(url); await p.getByText('Open till 11 PM').waitFor(); await p.waitForTimeout(600); await shot(1); await axe('menu');
assert.equal(await p.getByText('Preview. Orders').count(), 0);
await btn('Add Solo Rangat').click(); await btn(/^Add, ₹149/).click(); await btn('Add Rangat Mini Bowl').click(); await btn(/^Add, ₹99/).click();
await btn(/View cart/).click(); await btn(/^Continue/).click();
await btn(/^Continue to WhatsApp/).click(); await p.getByText('Please enter your name.').waitFor();
await p.getByLabel('Or choose your area').selectOption('Bindapur'); await p.getByLabel('Flat or house number, street').fill('B-12, ground floor');
await p.getByLabel('Name', { exact: true }).fill('Asha & Co'); await p.getByLabel('Mobile number').fill('98111 22233'); await shot(2); await axe('checkout');
// Bill: 149+99=248, 25% off = 62, delivery 2.4 km = 35+9
await btn('Continue to WhatsApp, ₹230').click(); const send = p.getByRole('link', { name: 'Send on WhatsApp' }); await send.waitFor(); await p.waitForTimeout(300); await shot(3); await axe('send');
const href = new URL(await send.getAttribute('href')); assert.equal(href.pathname, '/919870543242'); const msg = href.searchParams.get('text'); console.log(msg + '\n---');
for (const x of ['1 x Solo Rangat = ₹149', '1 x Rangat Mini Bowl = ₹99', 'Items: ₹248', 'RANGAT25: -₹62', 'Delivery (2.4 km, Rapido): ₹44', '*Total: ₹230*', 'UPI on delivery', 'Name: Asha & Co', 'Phone: 9811122233', 'B-12, ground floor, Bindapur', 'As soon as it is ready']) assert.ok(msg.includes(x), x);
// Nothing was sent yet: change it, and the first-order offer comes back
await btn('Change it').click(); await btn(/^Continue/).click(); await p.getByText('RANGAT25 saves you ₹62').waitFor(); await btn('Continue to WhatsApp, ₹230').click();
const [pop] = await Promise.all([ctx.waitForEvent('page'), send.click()]); await pop.waitForLoadState(); await pop.close();
await p.getByText('Did you press send in WhatsApp?').waitFor(); await shot(4); await axe('sent');
await p.reload(); await btn(/^Orders/).click(); await p.getByText('Opened in WhatsApp').waitFor(); assert.equal(await p.locator('.ocard').count(), 1);
// Second order with the same number: no first-order offer. Four in a row are fine.
await btn(/^Menu/).click();
// Owner edits on GitHub: price up, a dish sold out
solo = 155; ctl = { ...ctl, sold_out: ['Rangat Mini Bowl'] }; await p.clock.fastForward(61000); await p.waitForTimeout(1200); await p.getByText('Sold out').first().waitFor();
await btn('Add Solo Rangat').click(); await btn(/^Add, ₹155/).click(); await btn(/View cart/).click(); await btn(/^Continue/).click(); assert.equal(await p.getByText('RANGAT25 saves').count(), 0);
// Price changes while the customer is checking out: told, not overcharged
solo = 160; await btn('Continue to WhatsApp, ₹155').click().catch(async () => { await btn(/^Continue to WhatsApp/).click(); });
await p.getByText('The total has changed').waitFor(); await btn(/^Continue to WhatsApp/).click(); await send.waitFor(); await btn('Remove this order').click(); await btn('Remove it').click(); await p.getByText('Order removed').waitFor(); assert.equal(await p.locator('.ocard').count(), 1);
// A typing mistake in the file, then no network: the last good version stays
raw = '{ "taking_orders": tru'; await btn(/^Menu/).click(); await p.clock.fastForward(61000); await p.waitForTimeout(1200); await p.getByText('Sold out').first().waitFor(); raw = null;
ctl = { ...ctl, taking_orders: false, message_when_paused: 'Back at 9 PM.' }; await p.clock.fastForward(61000); await p.waitForTimeout(1200); await p.getByText('Back at 9 PM.').first().waitFor(); ctl = { ...ctl, taking_orders: true }; await p.clock.fastForward(61000); await p.waitForTimeout(1200); await p.getByText('Open till 11 PM').waitFor();
await p.evaluate(() => navigator.serviceWorker.ready.then(() => 1)); await p.reload(); await p.waitForTimeout(500); down = true; await p.reload(); await p.getByText('Open till 11 PM').waitFor(); down = false; console.log('works offline');
// Policy pages and deleting data
await btn(/^You/).click(); await shot(5); await axe('you'); assert.equal(await p.getByRole('link', { name: 'Privacy' }).getAttribute('href'), './privacy.html');
await btn('Delete my data').click(); await btn('Delete it').click(); await p.getByText('Your data has been deleted.').waitFor(); await p.reload(); await btn(/^Orders/).click(); await p.getByText('No orders yet').waitFor();
for (const n of ['privacy', 'terms', 'refunds', 'delete-data']) { await p.goto(url + n + '.html'); assert.equal(await p.locator('h1').count(), 1); for (const a of await p.locator('a,img,link').evaluateAll((l) => l.map((x) => x.href || x.src))) assert.ok(!a.startsWith('http://localhost') || a.startsWith(url), a); }
miss.splice(0, miss.length, ...miss.filter((m) => !m.includes('favicon'))); assert.deepEqual(miss, []); assert.deepEqual(errs, []); console.log('WHATSAPP E2E PASSED'); await b.close(); s.close();
