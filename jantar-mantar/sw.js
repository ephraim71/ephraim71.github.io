// Offline cache for Jantar Mantar in 3D. Bump VERSION when any file changes.
const VERSION = 'jantar-mantar-v6';
const FILES = ['./', 'index.html', 'samrat.html', 'rashivalaya.html', 'jai-prakash.html', 'about.html',
  'css/site.css', 'js/astro.js', 'js/common.js', 'js/samrat.js', 'js/samrat-geom.js', 'js/rashivalaya.js',
  'js/rashi-geom.js', 'js/jai-prakash.js', 'vendor/three.module.min.js', 'vendor/OrbitControls.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'images/samrat.jpg', 'images/rashivalaya.jpg', 'images/jai-prakash.jpg'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if(e.request.method !== 'GET' || u.origin !== location.origin) return;
  // cache first for our own files, refreshed in the background
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request, {ignoreSearch: true});
    const net = fetch(e.request).then(r => { if(r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
