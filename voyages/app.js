// The first voyage around the world: a globe you can step through stop by stop.
(() => {
'use strict';
const $ = id => document.getElementById(id);
const canvas = $('map'), ctx = canvas.getContext('2d');
const cardEl = $('card');
const RAD = Math.PI / 180;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

let STOPS = [], SHIPS = [], landHi = null, landLo = null;
let view = 'globe';                 // 'globe' or 'flat'
let cur = { lon: -40, lat: 20, k: 1 };
let idx = 0;
let W = 0, H = 0, DPR = 1, focus = [0, 0], base = 1;
let moving = false, idleTimer = 0, anim = null;

const dark = () => matchMedia('(prefers-color-scheme: dark)').matches;
function colors() {
  return dark()
    ? { bg: '#0d1a22', sea: '#123041', land: '#4a4f47', coast: 'rgba(255,255,255,.18)', grat: 'rgba(255,255,255,.06)',
        route: '#f2b84b', ahead: 'rgba(238,242,244,.38)', dot: '#f2b84b', text: '#eef2f4', halo: 'rgba(10,18,24,.9)', lost: '#e0705a', rim: 'rgba(255,255,255,.25)' }
    : { bg: '#b7ccd6', sea: '#d3e4ec', land: '#ebe4d2', coast: 'rgba(60,50,30,.35)', grat: 'rgba(0,40,60,.07)',
        route: '#b9661a', ahead: 'rgba(30,40,45,.35)', dot: '#b9661a', text: '#18211f', halo: 'rgba(255,255,255,.92)', lost: '#b83a24', rim: 'rgba(0,30,50,.3)' };
}

// ---------- projection ----------
function layout() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  const r = cardEl.getBoundingClientRect();
  const topPad = 44;
  if (W >= 900) {                      // card sits on the left
    const left = r.right + 8;
    focus = [(left + W) / 2, (topPad + H) / 2];
    base = view === 'globe' ? Math.min(W - left, H - topPad) * 0.44 : (W - left) / 5.6;
  } else {                             // card sits at the bottom
    const bottom = r.top;
    focus = [W / 2, (topPad + bottom) / 2];
    base = view === 'globe' ? Math.min(W, bottom - topPad) * 0.45 : W / 5.6;
  }
}
function projection(s = cur) {
  if (view === 'globe') {
    return d3.geoOrthographic().rotate([-s.lon, -s.lat]).scale(base * s.k).translate(focus).clipAngle(90).precision(0.4);
  }
  const p = d3.geoEqualEarth().rotate([-s.lon, 0]).scale(base * s.k).translate([0, 0]).precision(0.4);
  const c = p([s.lon, s.lat]);
  return p.translate([focus[0] - c[0], focus[1] - c[1]]);
}
function visible(lonlat) {
  return view === 'flat' || d3.geoDistance(lonlat, [cur.lon, cur.lat]) < Math.PI / 2 - 0.02;
}

// ---------- drawing ----------
const graticule = d3.geoGraticule10();
let segs = [];   // [{j, geo, dashed}]
function draw() {
  const C = colors();
  const proj = projection();
  const path = d3.geoPath(proj, ctx);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);

  ctx.beginPath(); path({ type: 'Sphere' }); ctx.fillStyle = C.sea; ctx.fill();
  ctx.beginPath(); path(graticule); ctx.strokeStyle = C.grat; ctx.lineWidth = 1; ctx.stroke();
  const land = (moving && landLo) || landHi || landLo;
  if (land) {
    ctx.beginPath(); path(land); ctx.fillStyle = C.land; ctx.fill();
    ctx.strokeStyle = C.coast; ctx.lineWidth = 0.6; ctx.stroke();
  }
  ctx.beginPath(); path({ type: 'Sphere' }); ctx.strokeStyle = C.rim; ctx.lineWidth = 1; ctx.stroke();

  // route
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const s of segs) {
    const done = idx === 0 || s.j <= idx;
    ctx.beginPath(); path(s.geo);
    ctx.setLineDash(s.dashed ? [5, 5] : []);
    ctx.strokeStyle = done ? C.route : C.ahead;
    ctx.globalAlpha = idx === 0 ? 0.85 : 1;
    ctx.lineWidth = s.j === idx ? 3.2 : done ? 2.2 : 1.3;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.setLineDash([]);

  // stops
  for (let j = 1; j < STOPS.length; j++) {
    const st = STOPS[j];
    if (j === idx || !visible([st.lon, st.lat])) continue;
    const [x, y] = proj([st.lon, st.lat]);
    const done = idx === 0 || j < idx;
    ctx.beginPath(); ctx.arc(x, y, 4, 0, 2 * Math.PI);
    ctx.fillStyle = done ? (st.lost ? C.lost : C.dot) : C.halo; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = done ? C.halo : C.ahead; ctx.stroke();
  }
  if (idx > 0) {
    const st = STOPS[idx];
    if (visible([st.lon, st.lat])) {
      const [x, y] = proj([st.lon, st.lat]);
      ctx.beginPath(); ctx.arc(x, y, 12, 0, 2 * Math.PI);
      ctx.setLineDash(st.uncertain ? [3, 3] : []);
      ctx.strokeStyle = st.lost ? C.lost : C.dot; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(x, y, 6, 0, 2 * Math.PI);
      ctx.fillStyle = st.lost ? C.lost : C.dot; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = C.halo; ctx.stroke();
      label(st.title, x, y, C);
    }
  }
}
function label(t, x, y, C) {
  ctx.font = '600 14px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  const w = ctx.measureText(t).width;
  let lx = x + 17, ly = y + 5;
  if (lx + w > W - 8) lx = x - 17 - w;
  if (lx < 8) { lx = Math.max(8, x - w / 2); ly = y - 18; }
  ctx.lineWidth = 4; ctx.strokeStyle = C.halo; ctx.strokeText(t, lx, ly);
  ctx.fillStyle = C.text; ctx.fillText(t, lx, ly);
}

let raf = 0;
function redraw() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); }
function busy() {               // use the light coastline while moving, the detailed one when still
  moving = true; clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { moving = false; redraw(); }, 180);
}

// ---------- card ----------
function shipsLost(i) {
  const lost = new Set();
  for (let j = 1; j <= i; j++) if (STOPS[j].lost) lost.add(STOPS[j].lost);
  return lost;
}
function renderCard() {
  const st = STOPS[idx], n = STOPS.length - 1;
  $('count').textContent = idx === 0 ? 'Start' : `Stop ${idx} of ${n}`;
  $('date').textContent = st.date;
  $('title').textContent = st.title;
  $('text').textContent = st.text;
  $('text').scrollTop = 0;
  const flags = [];
  if (st.lost) flags.push(`Ship lost: ${st.lost}`);
  if (st.uncertain) flags.push('Which island this was is uncertain');
  $('flag').hidden = !flags.length; $('flag').textContent = flags.join(' · ');
  $('bar').style.width = `${(idx / n) * 100}%`;
  $('prev').disabled = idx === 0;
  $('next').textContent = idx === 0 ? 'Start' : idx === n ? 'Back to start' : 'Next';
  const lost = shipsLost(idx);
  const box = $('ships'); box.textContent = '';
  for (const s of SHIPS) {
    const el = document.createElement('span');
    el.className = 'ship' + (lost.has(s.name) ? ' lost' : '');
    el.textContent = s.name;
    el.title = lost.has(s.name) ? `${s.name}: lost` : `${s.name}: sailing`;
    box.append(el);
  }
  history.replaceState(null, '', idx ? `#${idx}` : location.pathname);
}

// ---------- moving between stops ----------
function target(i) {
  const st = STOPS[i];
  let k = st.zoom || 1;
  if (view === 'flat') k = Math.max(1, k * 0.9);
  return { lon: st.lon, lat: st.lat, k };
}
function flyTo(t) {
  cancelAnimationFrame(anim);
  const from = { ...cur };
  const geo = d3.geoInterpolate([from.lon, from.lat], [t.lon, t.lat]);
  const dist = d3.geoDistance([from.lon, from.lat], [t.lon, t.lat]);
  const dur = reduceMotion ? 0 : Math.min(2200, 700 + 1500 * dist / Math.PI + 120 * Math.abs(Math.log(t.k / from.k)));
  const lk0 = Math.log(from.k), lk1 = Math.log(t.k);
  const dip = Math.min(0.75, dist * 1.4) * Math.min(1, Math.max(from.k, t.k) / 2);
  const t0 = performance.now();
  const step = now => {
    const u = dur ? Math.min(1, (now - t0) / dur) : 1;
    const e = d3.easeCubicInOut(u);
    const [lon, lat] = geo(e);
    const kk = Math.exp(lk0 + (lk1 - lk0) * e) * (1 - dip * Math.sin(Math.PI * e));
    cur = { lon, lat, k: Math.max(0.8, kk) };
    busy(); draw();
    if (u < 1) anim = requestAnimationFrame(step); else { cur = { ...t }; anim = null; redraw(); }
  };
  anim = requestAnimationFrame(step);
}
function go(i) {
  idx = Math.max(0, Math.min(STOPS.length - 1, i));
  renderCard();
  layout();
  flyTo(target(idx));
}

// ---------- touch, mouse and keys ----------
const ptrs = new Map();
let downAt = null, pinch = null, dragged = false;
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptrs.size === 1) { downAt = [e.clientX, e.clientY]; dragged = false; }
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), k: cur.k }; dragged = true; }
  if (anim) { cancelAnimationFrame(anim); anim = null; }
});
canvas.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return;
  const prev = ptrs.get(e.pointerId);
  ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptrs.size === 2 && pinch) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    cur.k = clampK(pinch.k * d / pinch.d);
  } else if (ptrs.size === 1) {
    const dx = e.clientX - prev[0], dy = e.clientY - prev[1];
    if (Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) dragged = true;
    const s = base * cur.k;
    const deg = view === 'globe' ? 1 / (s * RAD) : 67 / s;
    cur.lon = wrap(cur.lon - dx * deg);
    cur.lat = Math.max(-80, Math.min(80, cur.lat + dy * deg));
  }
  busy(); redraw();
});
function up(e) {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  if (ptrs.size < 2) pinch = null;
  if (ptrs.size === 0 && !dragged && e.type === 'pointerup') tap(e.clientX, e.clientY);
}
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  cur.k = clampK(cur.k * Math.exp(-e.deltaY * 0.0018));
  busy(); redraw();
}, { passive: false });
function tap(x, y) {
  const proj = projection();
  let best = -1, bestD = 26;
  for (let j = 1; j < STOPS.length; j++) {
    const st = STOPS[j];
    if (!visible([st.lon, st.lat])) continue;
    const [px, py] = proj([st.lon, st.lat]);
    const d = Math.hypot(px - x, py - y) + Math.abs(j - idx) * 0.01;   // ties: the stop nearest in the story
    if (d < bestD) { bestD = d; best = j; }
  }
  if (best > 0 && best !== idx) go(best);
}
const clampK = k => Math.max(0.8, Math.min(60, k));
const wrap = l => ((l + 540) % 360) - 180;

$('prev').addEventListener('click', () => go(idx - 1));
$('next').addEventListener('click', () => go(idx === STOPS.length - 1 ? 0 : idx + 1));
addEventListener('keydown', e => {
  if ($('about').open) return;
  if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); $('next').click(); }
  if (e.key === 'ArrowLeft') { e.preventDefault(); if (idx > 0) go(idx - 1); }
});
$('viewBtn').addEventListener('click', () => {
  view = view === 'globe' ? 'flat' : 'globe';
  $('viewBtn').textContent = view === 'globe' ? 'Flat map' : 'Globe';
  layout();
  cur = target(idx);
  if (idx === 0 && view === 'flat') cur = { lon: 160, lat: 5, k: 1 };
  redraw();
});
$('aboutBtn').addEventListener('click', () => $('about').showModal());
$('about').addEventListener('click', e => { if (e.target === $('about')) $('about').close(); });
addEventListener('resize', () => { layout(); redraw(); });
new ResizeObserver(() => { layout(); redraw(); }).observe(cardEl);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', redraw);

// ---------- start ----------
(async () => {
  const data = await fetch('data/stops.json').then(r => r.json());
  STOPS = data.stops; SHIPS = data.ships;
  segs = STOPS.map((s, j) => s.path ? { j, dashed: !!s.dashed, geo: { type: 'LineString', coordinates: s.path } } : null).filter(Boolean);
  const h = parseInt(location.hash.slice(1), 10);
  idx = Number.isFinite(h) ? Math.max(0, Math.min(STOPS.length - 1, h)) : 0;
  renderCard();
  layout();
  cur = target(idx);
  draw();
  fetch('data/land-110m.json').then(r => r.json()).then(t => { landLo = topojson.feature(t, t.objects.land); redraw(); });
  fetch('data/land.json').then(r => r.json()).then(t => { landHi = topojson.feature(t, t.objects.land); redraw(); });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
})();
