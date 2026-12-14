// Offline cache for the empires map. Bump VERSION when any file changes.
// The app shell is cached on install; era files are cached the first time they are used.
// Page and code files come from the network when it answers quickly, so fixes show on the next visit.
const VERSION = 'empires-v17';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'd3.min.js', 'manifest.webmanifest',
  'data/meta.json', 'data/land.json', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const stable = /\/(data|icons)\/|d3\.min\.js$/.test(u.pathname);
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (stable) return hit || net.catch(() => hit);
    // network first for the page, style and app code; fall back to the cache offline or when slow
    if (!hit) return net;
    return Promise.race([net, new Promise(res => setTimeout(() => res(hit), 2500))]).catch(() => hit);
  }));
});
