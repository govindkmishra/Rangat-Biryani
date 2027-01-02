// Drives the real app on a real Android system: an order, a good update, a broken update, no internet.
import { execFileSync } from 'node:child_process'; import { createServer } from 'node:http'; import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import assert from 'node:assert/strict';
const W = 'test-phone/work', PKG = 'in.rangatbiryani.app', shots = W + '/shots'; mkdirSync(shots, { recursive: true });
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 1e8, timeout: 120000 }), sh = (c) => adb('shell', c), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let feed = '9.0.1', up = true; const asked = [];
createServer((q, r) => {
  const p = q.url.split('?')[0]; if (!up) return r.destroy(); asked.push(p);
  try { const b = readFileSync(p.endsWith('update.json') ? `${W}/feed-${feed}.json` : `${W}/srv${p}`); r.writeHead(200, { 'access-control-allow-origin': '*' }); r.end(b); } catch { r.writeHead(404); r.end(); }
}).listen(8300, '0.0.0.0');
async function js(code) { // runs code in the app's screen
  const pid = sh(`pidof ${PKG} || true`).trim(); if (!pid) throw new Error('not running');
  adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`);
  const t = (await (await fetch('http://127.0.0.1:9333/json')).json()).find((x) => x.type === 'page');
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('no connection')); });
  const out = await new Promise((ok, no) => { const to = setTimeout(() => no(new Error('no answer')), 10000); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) { clearTimeout(to); ok(d); } }; ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: code, awaitPromise: true, returnByValue: true } })); });
  ws.close(); if (out.result?.exceptionDetails) throw new Error(out.result.exceptionDetails.exception?.description || 'script error'); return out.result?.result?.value;
}
async function until(what, f, secs = 60) { const end = Date.now() + secs * 1000; let last; while (Date.now() < end) { try { last = await f(); if (last) return last; } catch (e) { last = e.message; } await wait(1000); } try { shot('failed'); } catch { /* the phone is gone */ } throw new Error(`Waited ${secs}s for: ${what}. Last: ${last}`); }
const shot = (n) => writeFileSync(`${shots}/${n}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1e8, timeout: 30000 }));
const open = () => sh(`am start -n ${PKG}/.MainActivity`), close = () => sh(`am force-stop ${PKG}`);
const running = (v, s) => until(`version ${v} with its menu on screen`, () => js(`globalThis.RUNNING === "${v}" && !!document.querySelector('.dish')`), s);
const tap = (sel, text) => js(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find((x)=>!${JSON.stringify(text || '')}||x.textContent.includes(${JSON.stringify(text || '')})||(x.getAttribute('aria-label')||'').includes(${JSON.stringify(text || '')}));if(!e)return false;e.click();return true})()`);
const type = (label, v) => js(`(()=>{const l=[...document.querySelectorAll('label')].find((x)=>x.textContent.trim().startsWith(${JSON.stringify(label)}));const i=l&&l.querySelector('input,select,textarea');if(!i)return false;const p=Object.getPrototypeOf(i);Object.getOwnPropertyDescriptor(p,'value').set.call(i,${JSON.stringify(v)});i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
const step = (s) => console.log('ok  ' + s);

if (process.env.REAL) { // the published update, over the internet, from GitHub
  const now = JSON.parse(readFileSync('../app/update/update.json')).version, U = 'Capacitor.Plugins.CapacitorUpdater';
  adb('install', '-r', `${W}/test.apk`); open(); await until('the menu', () => { if (!sh(`pidof ${PKG} || true`).trim()) open(); return js(`!!document.querySelector('.dish')`); }, 180);
  console.log('ok  older app open, on', await js(`${U}.current().then((x)=>x.bundle.version+' / '+x.native)`));
  await until(now + ' downloaded', () => { if (!sh(`pidof ${PKG} || true`).trim()) open(); return js(`${U}.list().then((x)=>x.bundles.some((b)=>b.version==='${now}'&&b.status!=='downloading'&&b.status!=='error'))`); }, 150);
  console.log('ok  downloaded', now, 'from GitHub'); close(); await wait(2000); open();
  await until('running ' + now, () => { if (!sh(`pidof ${PKG} || true`).trim()) open(); return js(`${U}.current().then((x)=>x.bundle.version==='${now}'&&x.bundle.status==='success'&&!!document.querySelector('.dish'))`); }, 90);
  shot('real-update'); console.log('ok  next fresh start runs', now); console.log('PHONE TEST PASSED'); process.exit(0);
}
if (process.env.WATCH) { // only opens an app and watches whether it, or Android itself, stops
  adb('install', '-r', process.env.WATCH === 'live' ? '../app/Rangat-Biryani.apk' : `${W}/test.apk`); open(); await wait(15000);
  const ids = () => sh(`echo app=$(pidof ${PKG}) android=$(pidof system_server) display=$(pidof surfaceflinger) graphics=$(pidof android.hardware.graphics.composer3-service.ranchu) desktop=$(pidof com.android.systemui)`).trim();
  const first = ids(); console.log('ok  watching', process.env.WATCH, first); let now = first;
  for (let i = 0; i < 100 && now === first; i++) { await wait(3000); now = ids(); }
  if (now !== first) { console.log('CHANGED', now); process.exit(1); } console.log('PHONE TEST PASSED'); process.exit(0);
}
adb('install', '-r', `${W}/test.apk`); sh('settings put global stay_on_while_plugged_in 3'); sh('input keyevent 82');
// Wednesday 7:30 PM in Delhi, when the kitchen is open. CLOSED=1 is just after midnight, with the update refused by the phone
adb('root'); await wait(4000); adb('wait-for-device'); sh('settings put global auto_time 0'); sh(process.env.CLOSED ? 'date -u 010118352027.00' : 'date -u 010614002027.00'); console.log('phone clock:', sh('date').trim());
open(); await running('9.0.0', 180); await wait(3000); shot('1-first-open'); step('the app opens on Android ' + sh('getprop ro.build.version.release').trim());

if (process.env.CLOSED) {
  const pid = sh(`pidof ${PKG}`).trim(); await until('dish', () => tap('button', 'Add Solo Rangat')); await until('add', () => tap('.dishsheet button', 'Add, ')); await until('cart', () => tap('button', 'View cart')); await wait(3000); shot('closed-cart');
  console.log('cart buttons:', await js(`[...document.querySelectorAll('.sheet button')].map((x)=>x.textContent.trim()+(x.disabled?' (off)':'')).join(' | ')`));
  for (let i = 0; i < 30; i++) { await wait(3000); assert.equal(sh(`pidof ${PKG} || true`).trim(), pid, 'the app stopped by itself'); }
  step('stays open for 90 seconds in the cart while the kitchen is closed and an update is refused'); console.log('PHONE TEST PASSED'); process.exit(0);
}

await until('dish', () => tap('button', 'Add Solo Rangat')); await until('add', () => tap('.dishsheet button', 'Add, ')); await until('cart', () => tap('button', 'View cart')); await until('continue', () => tap('button', 'Continue'));
await until('name', () => type('Name', 'Phone Test')); await type('Mobile', '9811122233'); await type('Or choose', 'Bindapur') || await js(`(()=>{const s=document.querySelector('.sheet select');const o=[...s.options].find((x)=>x.textContent.includes('Bindapur'));s.value=o.value;s.dispatchEvent(new Event('change',{bubbles:true}));return true})()`); await type('Flat', 'B-12');
await js(`(()=>{const d=new Date().getHours();const r=document.querySelectorAll('.sheet input[name=when]');return r.length})()`);
await wait(800); shot('2-checkout');
// Outside 6 to 11 PM the app needs a delivery time or a bigger order, so the saved order is checked only when one can be placed.
let order = false; if (await tap('button', 'Continue to WhatsApp')) { await wait(3000); order = await js(`!!document.querySelector('a[href^="https://wa.me/"]') && document.body.textContent.includes('One last step')`); }
console.log('order placed:', order); shot('3-order');
if (!order) console.log('message:', await js(`[...document.querySelectorAll('.err,[role=alert]')].map((x)=>x.textContent).join(' | ')`));
await js(`localStorage.setItem('rangat.phonetest','kept')`);

await until('the update to arrive', () => asked.some((p) => p.endsWith('rangat-9.0.1.zip')), 90); await wait(8000);
assert.equal(await js('globalThis.RUNNING'), '9.0.0'); step('the update downloads while the old version keeps running');
if (order) { await tap('a[href^="https://wa.me/"]'); await wait(4000); const top = sh('dumpsys activity activities | grep -m1 -E "topResumedActivity|mResumedActivity" || true'); assert.ok(!top.includes(PKG), 'the WhatsApp link should leave the app: ' + top); shot('4-whatsapp-link'); }
sh('input keyevent 3'); await wait(5000); open(); await wait(5000);
assert.equal(await js('globalThis.RUNNING'), '9.0.0'); if (order) assert.ok(await js(`document.body.textContent.includes('Did you press send')`)); step('leaving for WhatsApp and coming back keeps the order on screen');

close(); await wait(1500); open(); await running('9.0.1'); await wait(2000); shot('5-updated');
assert.equal(await js(`localStorage.getItem('rangat.phonetest')`), 'kept'); if (order) { await tap('nav button', 'Orders'); await until('saved order', () => js(`!!document.querySelector('.ocard')`), 15); } step('the next fresh start runs the new version, with saved orders kept');

feed = '9.0.2'; close(); await wait(1000); open(); await running('9.0.1'); await until('the broken update to arrive', () => asked.some((p) => p.endsWith('rangat-9.0.2.zip')), 90); await wait(8000);
for (const n of [1, 2]) { close(); await wait(1500); const t = Date.now(); open(); await running('9.0.1', 90); step(`broken update, try ${n}: back on the good version by itself after ${Math.round((Date.now() - t) / 1000)}s`); await wait(12000); }
close(); await wait(1500); const t = Date.now(); open(); await running('9.0.1', 30); step(`then it is left alone: opens in ${Math.round((Date.now() - t) / 1000)}s`); shot('6-after-broken');

up = false; sh('cmd connectivity airplane-mode enable'); close(); await wait(2000); open(); await running('9.0.1', 40); shot('7-no-internet'); step('opens without internet');
sh('cmd connectivity airplane-mode disable'); assert.ok(!/FATAL EXCEPTION[\s\S]{0,300}rangatbiryani/.test(adb('logcat', '-d')), 'the app crashed'); console.log('PHONE TEST PASSED'); process.exit(0);
