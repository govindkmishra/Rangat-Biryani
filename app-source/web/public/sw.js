// Keeps the app opening fast on weak networks. Orders and prices always come live.
const C = 'rangat-v1', SHELL = ['/', '/app.js', '/app.css', '/img/logo.webp', '/img/hero.webp'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== C).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || (u.pathname.startsWith('/api/') && !u.pathname.startsWith('/api/images/'))) return;
  const keep = (r) => { if (r.ok) { const c = r.clone(); caches.open(C).then((x) => x.put(e.request, c)); } return r; };
  if (/\.(webp|woff2)$/.test(u.pathname)) e.respondWith(caches.match(e.request).then((h) => h || fetch(e.request).then(keep)));
  else e.respondWith(fetch(e.request).then(keep).catch(() => caches.match(e.request, { ignoreSearch: true }).then((h) => h || (e.request.mode === 'navigate' && !u.pathname.startsWith('/kitchen') ? caches.match('/') : Response.error()))));
});
self.addEventListener('push', (e) => { const d = e.data?.json() || {}; e.waitUntil(self.registration.showNotification(d.title || 'Rangat Biryani', { body: d.body, tag: d.tag, renotify: !!d.tag, icon: '/icon-192.png', badge: '/badge.png', vibrate: [200, 100, 200], requireInteraction: /^New order/.test(d.title || ''), data: { url: /^New order|by the customer$/.test(d.title || '') ? '/kitchen' : '/?order=' + d.order } })); });
self.addEventListener('notificationclick', (e) => { e.notification.close(); const url = e.notification.data.url; e.waitUntil(self.clients.matchAll({ type: 'window' }).then((l) => { const w = l.find((c) => new URL(c.url).pathname === url.split('?')[0]); return w ? w.focus() : self.clients.openWindow(url); })); });
