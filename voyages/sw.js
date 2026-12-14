// Offline cache for the voyage map. Bump VERSION when any file changes.
// Page and code come from the network when it answers quickly, so fixes show on the next visit.
const VERSION = 'voyages-v4';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'd3.min.js', 'topojson-client.min.js', 'manifest.webmanifest',
  'data/stops.json', 'data/land.json', 'data/land-110m.json', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('voyages-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith('/voyages/')) return;
  const stable = /\/icons\/|\/data\/land|\.min\.js$/.test(u.pathname);
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (stable) return hit || net.catch(() => hit);
    if (!hit) return net;
    return Promise.race([net, new Promise(res => setTimeout(() => res(hit), 2500))]).catch(() => hit);
  }));
});
