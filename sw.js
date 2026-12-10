/* Buldan's mobil showroom – çevrimdışı önbellek */
const APP = 'bld-app-v2', IMG = 'bld-img-v1', DATA = 'bld-data-v1';
const SHELL = ['./', 'index.html', 'app.js?v=2', 'app.css?v=2', 'manifest.webmanifest', 'logo.png', 'icon-192.png', 'icon-180.png',
  'Cardo-Regular.woff2', 'Poppins-Light.woff2', 'Poppins-Medium.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(APP).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => ![APP, IMG, DATA].includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const p = u.pathname;
  if (p.endsWith('/veri.json') || p.endsWith('/surum.json')) {
    // her zaman en güncel veri; internet yoksa son indirilen
    e.respondWith(fetch(e.request, {cache: 'no-store'}).then(r => { if (r.ok) { const c = r.clone(); caches.open(DATA).then(x => x.put(p, c)); } return r; })
      .catch(() => caches.open(DATA).then(x => x.match(p))));
    return;
  }
  if (p.includes('/img/')) {
    e.respondWith(caches.open(IMG).then(c => c.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }))));
    return;
  }
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(APP).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
