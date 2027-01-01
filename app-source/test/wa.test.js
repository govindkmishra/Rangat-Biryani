import { test } from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, readFileSync } from 'node:fs';
import { readPrices, applyControl, waText } from '../web/src/wa.js'; import { MENU } from '../shared/menu.js';
const site = ['../assets/js/menu-data.js', '../rangat-biryani/assets/js/menu-data.js'].find(existsSync);
test('website menu prices reach the app, for every dish it lists', { skip: !site }, () => {
  const p = readPrices(readFileSync(site, 'utf8')), ids = new Set(MENU.flatMap((m) => m.variants.length ? m.variants.map((v) => `curry-${v.id}`) : [m.id]));
  const missing = [...ids].filter((i) => !p[i]), extra = Object.keys(p).filter((i) => !ids.has(i));
  console.log('not on website:', missing, 'not in app:', extra);
  for (const m of applyControl({}, p).menu) { const b = MENU.find((x) => x.id === m.id); assert.equal(m.price, b.price, m.id); m.variants.forEach((v, i) => assert.equal(v.price, b.variants[i].price)); }
  const q = applyControl({}, { ...p, 'solo-rangat': 155, 'curry-half': 335 }).menu;
  assert.equal(q.find((m) => m.id === 'solo-rangat').price, 155); assert.equal(q.find((m) => m.variants.length).variants[1].price, 335);
});
test('kitchen.json: pause, sold out by name, hours, days; mistakes fall back safely', () => {
  const a = applyControl({ taking_orders: false, sold_out: ['nawab’s feast', 'Solo Rangat'], weekly_off: ['monday'], opens: '17:30', closed_dates: ['2027-01-26', 'x'] });
  assert.equal(a.settings.paused.on, true); assert.deepEqual(a.menu.filter((m) => !m.available).map((m) => m.id), ['nawabs-feast', 'solo-rangat']);
  assert.deepEqual(a.settings.hours.closedDays, [1]); assert.equal(a.settings.hours.open, '17:30'); assert.deepEqual(a.settings.hours.closedDates, ['2027-01-26']);
  const b = applyControl({ opens: '25:00', closes: 5, sold_out: 'x', weekly_off: null }); assert.equal(b.settings.hours.open, '18:00'); assert.equal(b.settings.hours.close, '23:00'); assert.deepEqual(b.settings.hours.closedDays, [2]);
});
test('the kitchen.json we ship is valid and names real dishes', () => {
  const k = JSON.parse(readFileSync(existsSync('../app/kitchen.json') ? '../app/kitchen.json' : 'web/wa/kitchen.json', 'utf8'));
  assert.equal(typeof k.taking_orders, 'boolean'); assert.match(k.opens, /^\d\d:\d\d$/); assert.match(k.closes, /^\d\d:\d\d$/);
  assert.equal(applyControl(k).menu.filter((m) => !m.available).length, k.sold_out.length, 'a name in sold_out does not match any dish');
});
