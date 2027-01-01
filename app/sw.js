// Keeps the app opening on weak networks. Prices and kitchen status always come live.
const C = 'rangat-app-v2', SHELL = ['./', 'app.js', 'app.css', 'img/logo.webp', 'img/hero.webp'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('rangat-app-') && x !== C).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), here = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || u.origin !== here.origin || !u.pathname.startsWith(here.pathname) || /\.(json|apk)$/.test(u.pathname)) return;
  const keep = (r) => { if (r.ok) { const c = r.clone(); caches.open(C).then((x) => x.put(e.request, c)); } return r; };
  if (/\.(webp|woff2)$/.test(u.pathname)) e.respondWith(caches.match(e.request).then((h) => h || fetch(e.request).then(keep)));
  else e.respondWith(fetch(e.request).then(keep).catch(() => caches.match(e.request, { ignoreSearch: true }).then((h) => h || Response.error())));
});
