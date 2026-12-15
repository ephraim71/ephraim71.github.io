// Offline cache for the migration map. Bump VERSION when any file changes.
// Page, code and the site tables come from the network when it answers quickly, so fixes show on the next visit.
const VERSION = 'migration-v6';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'd3.min.js', 'topojson-client.min.js', 'manifest.webmanifest',
  'data/land.json', 'data/shelf.json', 'data/modern.json', 'data/archaic.json',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('migration-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const stable = /\/(icons|images)\/|\/data\/(land|shelf)\.json$|(d3|topojson-client)\.min\.js$/.test(u.pathname);
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (stable) return hit || net.catch(() => hit);
    if (!hit) return net;
    return Promise.race([net, new Promise(res => setTimeout(() => res(hit), 2500))]).catch(() => hit);
  }));
});
