import { test } from 'node:test'; import assert from 'node:assert/strict';
import { updates, newer } from '../web/src/updates.js';
const sum = 'a'.repeat(64);
function phone({ version = '1.3.0', build = 4, feed, bundles = [], broken = false } = {}) {
  const kept = new Map(), log = [];
  const store = { get: (k, d) => kept.get(k) ?? d, set: (k, v) => kept.set(k, v) };
  const plugin = { list: async () => ({ bundles }), set: async ({ id }) => { log.push('set ' + bundles.find((b) => b.id === id).version); if (broken) bundles.splice(0); }, notifyAppReady: async () => log.push('ready'), download: async (o) => { assert.equal(o.checksum, sum); log.push('download ' + o.version); bundles.push({ id: 'b' + o.version, version: o.version, status: 'pending' }); } };
  const boot = (v = version) => updates({ plugin, version: v, build, store, url: 'https://x/update.json', get: async () => ({ ok: true, json: async () => { if (typeof feed === 'function') return feed(); return feed; } }) });
  return { boot, log, bundles };
}
const feed = (version, x = {}) => ({ version, url: 'https://x/app.zip', checksum: sum, needsApp: 4, ...x });
test('version order', () => { assert.ok(newer('1.10.0', '1.9.9')); assert.ok(!newer('1.3.0', '1.3.0')); assert.ok(!newer('1.2.9', '1.3.0')); assert.ok(newer('1.3.1', 'builtin') !== undefined); });
test('downloads quietly, switches only on the next start, then settles', async () => {
  const p = phone({ feed: feed('1.3.1') }); let u = p.boot();
  assert.equal(await u.switchOver(), false); await u.working(); assert.equal(await u.fetchNew(), '1.3.1'); assert.equal(await u.fetchNew(), null);
  assert.deepEqual(p.log, ['ready', 'download 1.3.1'], 'nothing is switched while the app is in use');
  assert.equal(await p.boot().switchOver(), true); u = p.boot('1.3.1'); assert.equal(await u.switchOver(), false); assert.equal(await u.fetchNew(), null);
});
test('a version that will not start is tried twice, then left alone until a newer one', async () => {
  let f = feed('1.3.1'); const p = phone({ feed: () => f, broken: true });
  for (let i = 0; i < 5; i++) { const u = p.boot(); await u.switchOver(); await u.fetchNew(); }
  assert.equal(p.log.filter((l) => l === 'set 1.3.1').length, 2); f = feed('1.3.2');
  await p.boot().fetchNew(); assert.ok(p.log.includes('download 1.3.2'));
});
test('ignores old, odd or unsuitable updates and never throws', async () => {
  for (const f of [feed('1.3.0'), feed('1.2.9'), feed('1.4.0', { needsApp: 5 }), feed('1.4.0', { url: 'http://x/a.zip' }), feed('1.4.0', { checksum: '' }), {}, null, 'hi', () => { throw new Error('bad json'); }]) { const p = phone({ feed: f }); assert.equal(await p.boot().fetchNew(), null); assert.deepEqual(p.log, []); }
  const dead = updates({ plugin: { list: async () => { throw new Error(); }, notifyAppReady: async () => { throw new Error(); } }, version: '1.3.0', build: 4, store: { get: (k, d) => d, set() {} }, url: 'https://x', get: async () => { throw new Error('offline'); } });
  assert.equal(await dead.switchOver(), false); await dead.working(); assert.equal(await dead.fetchNew(), null);
});
