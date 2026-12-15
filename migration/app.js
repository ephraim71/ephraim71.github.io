// Out of Africa: a time-slider map of dated evidence for modern humans, Neanderthals and Denisovans.
// Site and event tables: data/modern.json and data/archaic.json, compiled from the papers cited in each entry.
// Coastlines and shelf: Natural Earth (public domain).
(() => {
'use strict';
const $ = id => document.getElementById(id);
const canvas = $('map'), ctx = canvas.getContext('2d');

// ---------- time (kya = thousands of years ago; "present" = 2000 CE, as in the data) ----------
// The slider is stretched where the evidence is dense.
const KN = [[0, 320], [70, 130], [360, 50], [620, 15], [800, 3], [1000, 0]];
function pos2t(p) {
  for (let i = 1; i < KN.length; i++) if (p <= KN[i][0]) {
    const [p0, t0] = KN[i - 1], [p1, t1] = KN[i];
    return t0 + (p - p0) / (p1 - p0) * (t1 - t0);
  }
  return 0;
}
function t2pos(t) {
  if (t >= KN[0][1]) return 0;
  for (let i = 1; i < KN.length; i++) if (t >= KN[i][1]) {
    const [p0, t0] = KN[i - 1], [p1, t1] = KN[i];
    return p0 + (t - t0) / (t1 - t0) * (p1 - p0);
  }
  return 1000;
}
const nf = n => n.toLocaleString('en');
function yearsAgo(t) {
  let y = t * 1000;
  y = y >= 50000 ? Math.round(y / 1000) * 1000 : y >= 10000 ? Math.round(y / 100) * 100 : y >= 1000 ? Math.round(y / 10) * 10 : Math.round(y / 10) * 10;
  return y;
}
function calendar(t) {               // only for the last few thousand years
  const y = Math.round(2000 - t * 1000);
  return y > 0 ? `${y} CE` : `${1 - y} BCE`;
}
function fmtT(t) {
  if (t <= 0.0005) return { main: 'Today', sub: '' };
  const y = yearsAgo(t);
  return { main: `${nf(y)} years ago`, sub: t < 5 ? `about ${calendar(t)}` : '' };
}
// A range from the data, older end first.
function fmtRange(lo, hi, mid) {
  const a = hi ?? mid, b = lo ?? mid;
  if (a == null && b == null) return 'Not dated';
  const exact = v => { const y = Math.round(v * 1000); return y >= 10000 ? Math.round(y / 100) * 100 : y; };
  if (a == null || b == null || Math.abs(a - b) < 1e-9) {
    const v = a ?? b, y = exact(v);
    return `About ${nf(y)} years ago${v < 5 ? ` (about ${calendar(v)})` : ''}`;
  }
  const ya = exact(a), yb = exact(b);
  if (a < 5) return `${calendar(a)} to ${calendar(b)} (${nf(ya)}–${nf(yb)} years ago)`;
  return `${nf(ya)}–${nf(yb)} years ago`;
}

// ---------- state ----------
let pos = 70;                         // slider position
let t = pos2t(pos);
const show = { modern: true, nea: true, den: true, model: true };
let MOD = null, ARC = null;
let SITES = [];                       // all mapped points: {kind:'modern'|'nea'|'den'|'both', d, x, y}
let LANE = [];                        // timeline bars
let land = null, shelf = null, sphere = null;
let selected = null;                  // id of the open card's point

// ---------- projection (base units: world is 1000 wide) ----------
const proj = d3.geoEqualEarth().fitWidth(1000, { type: 'Sphere' });
const pathGen = d3.geoPath(proj);
const SB = pathGen.bounds({ type: 'Sphere' });
sphere = new Path2D(pathGen({ type: 'Sphere' }));

// ---------- canvas + zoom ----------
let Wc = 0, Hc = 0, dpr = 1, T = d3.zoomIdentity;
const zoom = d3.zoom().on('zoom', e => { T = e.transform; draw(); });
const sel = d3.select(canvas);
function barH() { return $('sheet').hidden ? document.querySelector('.bar').offsetHeight : document.querySelector('.bar').offsetHeight; }
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  Wc = innerWidth; Hc = innerHeight;
  canvas.width = Math.round(Wc * dpr); canvas.height = Math.round(Hc * dpr);
  const k0 = Math.min(Wc / 1000, Hc / (SB[1][1] - SB[0][1]));
  zoom.scaleExtent([k0 * 0.8, 60]).translateExtent([[SB[0][0] - 400, SB[0][1] - 500], [SB[1][0] + 400, SB[1][1] + 500]]);
  document.documentElement.style.setProperty('--barH', document.querySelector('.bar').offsetHeight + 'px');
  drawTicks(); drawLanes(); draw();
}
function homeTransform() {
  const top = (document.querySelector('.top').getBoundingClientRect().bottom || 50) + 6;
  const bottom = Hc - document.querySelector('.bar').offsetHeight - 16;
  const availH = Math.max(120, bottom - top);
  const mapH = SB[1][1] - SB[0][1];
  let k, cx, cy;
  if (Wc < 700) {
    // Narrow screens: start on Africa, Europe, Asia and Australia; the Americas are a swipe away.
    k = Math.min(Wc / 1000 * 1.65, availH / (mapH * 0.62));
    const c = proj([62, 18]); cx = c[0]; cy = c[1];
  } else {
    k = Math.min((Wc - 20) / 1000, availH / mapH);
    cx = (SB[0][0] + SB[1][0]) / 2; cy = (SB[0][1] + SB[1][1]) / 2;
  }
  return d3.zoomIdentity.translate(Wc / 2 - cx * k, top + availH / 2 - cy * k).scale(k);
}
sel.call(zoom).on('dblclick.zoom', null);
$('zin').onclick = () => sel.transition().duration(250).call(zoom.scaleBy, 1.8);
$('zout').onclick = () => sel.transition().duration(250).call(zoom.scaleBy, 1 / 1.8);
$('home').onclick = () => sel.transition().duration(450).call(zoom.transform, homeTransform());

// ---------- colours ----------
const dark = matchMedia('(prefers-color-scheme: dark)');
let C;
function setColours() {
  C = dark.matches
    ? { sea: '#0d1a21', shelf: '#1a2a31', land: '#2c3438', coast: 'rgba(0,0,0,.5)', text: '#eef2f4', halo: 'rgba(10,16,20,.88)',
        modern: '#ff9a4d', nea: '#5aaaf0', den: '#bb86f0', mix: '#ff6fa3', ev: '#8fa1ad', ring: '#0d1a21' }
    : { sea: '#bfd3dc', shelf: '#dbe6e4', land: '#efe9dc', coast: 'rgba(60,50,40,.35)', text: '#1b1d1f', halo: 'rgba(255,255,255,.9)',
        modern: '#d9661a', nea: '#2f7fc4', den: '#8a4cc2', mix: '#d23c74', ev: '#6c7a84', ring: '#ffffff' };
}
setColours();
dark.addEventListener?.('change', () => { setColours(); denLUT = null; denKey = ''; paintKey(); drawLanes(); draw(); });

// ---------- 2016 model density (optional layer) ----------
// Frames from Timmermann & Friedrich 2016 (Nature), made by build/build-density.py: a 1-degree
// grid per thousand years, grey level = log-scaled people per 100 km². Shown only if the files exist.
let DEN = null;                       // data/density/index.json
const denStrips = [];                 // one Uint8Array per strip of frames
const denLoading = new Set();
let denLUT = null, denCv = null, denCtx = null, denImg = null, denMap = null, denKey = '', denOK = false;
const RW = 520;                       // width of the density raster, in pixels across the whole world
function heatStops() {                // level 0..1 -> rgba; level 0 is always clear
  return dark.matches
    ? [[0, [250, 230, 120, 0.30]], [0.35, [150, 205, 110, 0.55]], [0.7, [60, 170, 150, 0.72]], [1, [40, 120, 160, 0.85]]]
    : [[0, [236, 214, 90, 0.30]], [0.35, [140, 180, 90, 0.55]], [0.7, [50, 130, 110, 0.72]], [1, [25, 80, 105, 0.85]]];
}
function stopColour(f) {
  const st = heatStops();
  for (let i = 1; i < st.length; i++) if (f <= st[i][0]) {
    const [f0, a] = st[i - 1], [f1, b] = st[i], u = (f - f0) / (f1 - f0);
    return a.map((v, k) => v + (b[k] - v) * u);
  }
  return st[st.length - 1][1];
}
function buildLUT() {
  denLUT = new Uint8ClampedArray(256 * 4);
  for (let i = 1; i < 256; i++) {
    const c = stopColour(i / 255);
    denLUT[i * 4] = c[0]; denLUT[i * 4 + 1] = c[1]; denLUT[i * 4 + 2] = c[2]; denLUT[i * 4 + 3] = Math.round(c[3] * 255);
  }
}
function buildDenMap() {
  const bw = SB[1][0] - SB[0][0], bh = SB[1][1] - SB[0][1], RH = Math.round(RW * bh / bw);
  denCv = document.createElement('canvas'); denCv.width = RW; denCv.height = RH;
  denCtx = denCv.getContext('2d'); denImg = denCtx.createImageData(RW, RH);
  denMap = new Int32Array(RW * RH).fill(-1);
  const g = DEN.grid, sx = bw / RW, sy = bh / RH;
  for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) {
    const bx = SB[0][0] + (x + 0.5) * sx, by = SB[0][1] + (y + 0.5) * sy;
    const ll = proj.invert([bx, by]);
    if (!ll || !isFinite(ll[0]) || !isFinite(ll[1])) continue;
    const back = proj(ll);
    if (!back || Math.abs(back[0] - bx) > 0.5 || Math.abs(back[1] - by) > 0.5) continue;   // outside the globe
    const r = Math.min(g.h - 1, Math.max(0, Math.floor((g.lat0 - ll[1]) / g.step)));
    const c = Math.min(g.w - 1, Math.max(0, Math.floor((ll[0] - g.lon0) / g.step)));
    denMap[y * RW + x] = r * g.w + c;
  }
}
function loadStrip(s) {
  if (denStrips[s] || denLoading.has(s) || !DEN.files[s]) return;
  denLoading.add(s);
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0);
    const px = cx.getImageData(0, 0, img.width, img.height).data, out = new Uint8Array(img.width * img.height);
    for (let i = 0, j = 0; j < out.length; i += 4, j++) out[j] = px[i];
    denStrips[s] = out; denLoading.delete(s); denKey = ''; draw();
  };
  img.onerror = () => denLoading.delete(s);
  img.src = 'data/density/' + DEN.files[s];
}
function denFrame(i) {
  const per = DEN.perStrip, s = Math.floor(i / per), n = DEN.grid.w * DEN.grid.h;
  loadStrip(s);
  if (!denStrips[s]) return null;
  const o = (i % per) * n;
  return denStrips[s].subarray(o, o + n);
}
function modelSpan() { return DEN ? [DEN.frames[DEN.frames.length - 1], DEN.frames[0]] : null; }
function updateDensity() {
  if (!DEN || !show.model) return false;
  const F = DEN.frames;
  if (t > F[0] + 1e-9) return false;
  // after the model's last frame (1,000 years ago) keep showing that last frame
  const tt = Math.max(t, F[F.length - 1]);
  let i = 0; while (i < F.length - 2 && tt < F[i + 1]) i++;
  const w = F[i] === F[i + 1] ? 0 : Math.min(1, Math.max(0, (F[i] - tt) / (F[i] - F[i + 1])));
  const key = i + ':' + w.toFixed(3);
  // fetch the frames around this time ahead of need
  for (const k of [i - 8, i + 9]) if (k >= 0 && k < F.length) loadStrip(Math.floor(k / DEN.perStrip));
  if (key === denKey) return denOK;
  const a = denFrame(i), b = denFrame(Math.min(F.length - 1, i + 1));
  if (!a || !b) return denOK;                       // keep the last frame until these arrive
  if (!denLUT) buildLUT();
  const d = denImg.data, L = denLUT, M = denMap, wa = 1 - w;
  for (let p = 0, q = 0; p < M.length; p++, q += 4) {
    const m = M[p];
    const v = m < 0 ? 0 : Math.round(a[m] * wa + b[m] * w);
    if (v === 0) { d[q + 3] = 0; continue; }
    const k = v * 4; d[q] = L[k]; d[q + 1] = L[k + 1]; d[q + 2] = L[k + 2]; d[q + 3] = L[k + 3];
  }
  denCtx.putImageData(denImg, 0, 0);
  denKey = key; denOK = true;
  return true;
}
function paintKey() {
  const g = $('keyGrad'); if (!g) return;
  const st = heatStops();
  g.style.background = `linear-gradient(90deg,${st.map(([f, c]) => `rgba(${c[0]},${c[1]},${c[2]},${c[3]}) ${f * 100}%`).join(',')})`;
}
function updateKey() {
  const k = $('modelKey'); if (!k || !DEN) return;
  k.hidden = !show.model;
  const sp = modelSpan();
  const before = t > sp[1] + 1e-9, after = t < sp[0] - 1e-9;
  $('keyNote').textContent = before ? `starts ${nf(Math.round(sp[1] * 1000))} years ago` : after ? `as of ${nf(Math.round(sp[0] * 1000))} years ago` : 'people per 100 km²';
  $('keyGrad').hidden = before;
}

// ---------- drawing ----------
let raf = 0;
function draw() { if (!raf) raf = requestAnimationFrame(render); }
const NEW_WINDOW = 28;                // slider units a new modern site stays highlighted
function inRange(d, pad) {
  const lo = d.kyaMin ?? d.kya, hi = d.kyaMax ?? d.kya;
  if (lo == null && hi == null) return false;
  return t >= (lo ?? hi) - pad(lo ?? hi) && t <= (hi ?? lo) + pad(hi ?? lo);
}
const archPad = v => Math.max(1, v * 0.04);
function activeMix() {
  return (ARC ? ARC.admixture : []).filter(e => (e.kyaMin != null && e.kyaMax != null) && t >= e.kyaMin && t <= e.kyaMax);
}
function render() {
  raf = 0;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = C.sea; ctx.fillRect(0, 0, Wc, Hc);
  ctx.save();
  ctx.translate(T.x, T.y); ctx.scale(T.k, T.k);
  if (shelf) { ctx.fillStyle = C.shelf; ctx.fill(shelf); }
  if (land) {
    ctx.fillStyle = C.land; ctx.fill(land);
  }
  if (updateDensity()) {
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(denCv, SB[0][0], SB[0][1], SB[1][0] - SB[0][0], SB[1][1] - SB[0][1]);
  }
  if (land) { ctx.lineWidth = 0.6 / T.k; ctx.strokeStyle = C.coast; ctx.stroke(land); }
  ctx.restore();
  drawPoints();
}
const scr = s => [T.x + s.x * T.k, T.y + s.y * T.k];
let drawn = [];                       // points on screen this frame, for tapping
function drawPoints() {
  drawn = [];
  const rBase = Math.max(4, Math.min(7, 3.2 + T.k * 1.6));
  const labels = [];
  // archaic first (underneath), faint ones before bright ones
  const arch = SITES.filter(s => s.kind !== 'modern' && layerOn(s));
  const archBright = [], archFaint = [];
  for (const s of arch) (inRange(s.d, archPad) ? archBright : archFaint).push(s);
  for (const s of archFaint) {
    const [x, y] = scr(s); if (off(x, y)) continue;
    ctx.globalAlpha = 0.5;
    ring(x, y, rBase * 0.7, colourOf(s), 1.6);
    ctx.globalAlpha = 1;
    drawn.push({ s, x, y, r: rBase });
  }
  for (const s of archBright) {
    const [x, y] = scr(s); if (off(x, y)) continue;
    dotFill(x, y, rBase * 1.05, s);
    drawn.push({ s, x, y, r: rBase });
    labels.push({ s, x, y, pri: 2 });
  }
  // mixing events found at a known site
  for (const e of activeMix()) {
    if (!e.findSite || e.findSite.lat == null) continue;
    const p = proj([e.findSite.lon, e.findSite.lat]); const [x, y] = scr({ x: p[0], y: p[1] });
    if (off(x, y)) continue;
    diamond(x, y, rBase * 1.6, C.mix);
  }
  // modern humans
  const away = [];                    // new arrivals outside the visible map
  if (show.modern) {
    const nowPos = pos;
    const vis = SITES.filter(s => s.kind === 'modern' && s.d.kya != null && s.d.kya >= t - 1e-9);
    vis.sort((a, b) => b.d.kya - a.d.kya);
    for (const s of vis) {
      const [x, y] = scr(s);
      const age = nowPos - t2pos(s.d.kya);                 // how long ago (in slider units) it appeared
      if (outside(x, y)) { if (age >= 0 && age < NEW_WINDOW) away.push({ s, x, y }); if (off(x, y)) continue; }
      if (age >= 0 && age < NEW_WINDOW) {
        const f = age / NEW_WINDOW;
        ctx.globalAlpha = 0.55 * (1 - f);
        ctx.beginPath(); ctx.arc(x, y, rBase + 4 + f * 16, 0, 7); ctx.strokeStyle = C.modern; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.globalAlpha = 1;
        labels.push({ s, x, y, pri: 3 });
      } else labels.push({ s, x, y, pri: 1 });
      if (s.d.status === 'debated') ring(x, y, rBase * 0.95, C.modern, 2.4, C.ring);
      else { ctx.beginPath(); ctx.arc(x, y, rBase, 0, 7); ctx.fillStyle = C.modern; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = C.ring; ctx.stroke(); }
      drawn.push({ s, x, y, r: rBase });
    }
  }
  // selected point
  if (selected) {
    const h = drawn.find(o => o.s.id === selected);
    if (h) { ctx.beginPath(); ctx.arc(h.x, h.y, h.r + 5, 0, 7); ctx.lineWidth = 2; ctx.strokeStyle = C.text; ctx.stroke(); }
  }
  drawLabels(labels);
  drawAway(away);
}
// Visible map area: below the top buttons, above the time bar.
function viewBox() {
  const top = (document.querySelector('.top')?.getBoundingClientRect().bottom || 50) + 8;
  const bar = document.querySelector('.bar').getBoundingClientRect().top - 10;
  return [12, top, Wc - 12, Math.max(top + 60, bar)];
}
function outside(x, y) { const v = viewBox(); return x < v[0] || x > v[2] || y < v[1] || y > v[3]; }
// Arrows at the edge pointing to new arrivals that are off screen; tap one to go there.
let awayMarks = [];
function drawAway(list) {
  awayMarks = [];
  if (!list.length) return;
  const v = viewBox(), cx = (v[0] + v[2]) / 2, cy = (v[1] + v[3]) / 2, m = 22;
  for (const a of list) {
    const dx = a.x - cx, dy = a.y - cy;
    const sx = dx ? ((dx > 0 ? v[2] - m : v[0] + m) - cx) / dx : Infinity;
    const sy = dy ? ((dy > 0 ? v[3] - m : v[1] + m) - cy) / dy : Infinity;
    const f = Math.min(sx, sy);
    const ex = cx + dx * f, ey = cy + dy * f;
    const g = awayMarks.find(o => (o.x - ex) ** 2 + (o.y - ey) ** 2 < 34 * 34);
    if (g) { g.items.push(a); continue; }
    awayMarks.push({ x: ex, y: ey, ang: Math.atan2(dy, dx), items: [a] });
  }
  for (const o of awayMarks) {
    ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.ang);
    ctx.beginPath(); ctx.arc(0, 0, 13, 0, 7); ctx.fillStyle = C.modern; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = C.ring; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-3, -5.5); ctx.lineTo(-3, 5.5); ctx.closePath(); ctx.fillStyle = C.ring; ctx.fill();
    ctx.restore();
  }
}
function panTo(items) {
  stop();
  const xs = items.map(a => a.s.x), ys = items.map(a => a.s.y);
  const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
  const v = viewBox();
  const tr = d3.zoomIdentity.translate((v[0] + v[2]) / 2 - mx * T.k, (v[1] + v[3]) / 2 - my * T.k).scale(T.k);
  sel.transition().duration(500).call(zoom.transform, tr);
}
function off(x, y) { return x < -30 || y < -30 || x > Wc + 30 || y > Hc + 30; }
function layerOn(s) {
  if (s.kind === 'modern') return show.modern;
  if (s.kind === 'nea') return show.nea;
  if (s.kind === 'den') return show.den;
  return show.nea || show.den;
}
function colourOf(s) { return s.kind === 'modern' ? C.modern : s.kind === 'nea' ? C.nea : s.kind === 'den' ? C.den : C.nea; }
function ring(x, y, r, col, w, fill) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  ctx.lineWidth = w; ctx.strokeStyle = col; ctx.stroke();
}
function dotFill(x, y, r, s) {
  if (s.kind === 'both') {
    ctx.beginPath(); ctx.arc(x, y, r, Math.PI / 2, Math.PI * 1.5); ctx.fillStyle = C.nea; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, Math.PI / 2); ctx.fillStyle = C.den; ctx.fill();
  } else { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = colourOf(s); ctx.fill(); }
  if (s.d.status === 'debated') { ctx.beginPath(); ctx.arc(x, y, r * 0.42, 0, 7); ctx.fillStyle = C.ring; ctx.fill(); }
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.lineWidth = 1.2; ctx.strokeStyle = C.ring; ctx.stroke();
}
function diamond(x, y, r, col) {
  ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath();
  ctx.lineWidth = 2.2; ctx.strokeStyle = col; ctx.stroke();
}
function shortName(d) { return d.label || d.name.replace(/\s*\(.*\)\s*$/, ''); }
function drawLabels(list) {
  // New arrivals always try to label; others only when zoomed in enough.
  const all = T.k >= 2.2;
  list = list.filter(l => l.pri >= 2 || all || l.s.id === selected);
  list.sort((a, b) => (b.s.id === selected) - (a.s.id === selected) || b.pri - a.pri);
  ctx.font = '600 12.5px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
  ctx.textBaseline = 'middle';
  const boxes = [];
  const blocked = uiBoxes();
  for (const l of list) {
    const txt = shortName(l.s.d);
    const w = ctx.measureText(txt).width;
    let placed = null;
    for (const [dx, al] of [[9, 'left'], [-9, 'right']]) {
      const x0 = al === 'left' ? l.x + dx : l.x + dx - w;
      const b = [x0 - 3, l.y - 9, x0 + w + 3, l.y + 9];
      if (b[0] < 2 || b[2] > Wc - 2) continue;
      if (boxes.some(o => hit(o, b)) || blocked.some(o => hit(o, b))) continue;
      placed = { b, x0 }; break;
    }
    if (!placed) continue;
    boxes.push(placed.b);
    ctx.lineWidth = 3.5; ctx.strokeStyle = C.halo; ctx.lineJoin = 'round';
    ctx.textAlign = 'left';
    ctx.strokeText(txt, placed.x0, l.y); ctx.fillStyle = C.text; ctx.fillText(txt, placed.x0, l.y);
  }
}
const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
function uiBoxes() {
  const out = [];
  for (const el of [document.querySelector('.bar'), document.querySelector('.ctrl'), $('legend'), $('sheet')]) {
    if (!el || el.hidden) continue;
    const r = el.getBoundingClientRect(); out.push([r.left, r.top, r.right, r.bottom]);
  }
  return out;
}

// ---------- slider, ticks, lanes ----------
const slider = $('slider');
function setPos(p, opts = {}) {
  pos = Math.max(0, Math.min(1000, p));
  t = pos2t(pos);
  if (!opts.fromSlider) slider.value = Math.round(pos);
  const f = fmtT(t);
  $('timeOut').innerHTML = f.sub ? `${f.main}<small>${f.sub}</small>` : f.main;
  updateNow(); updateKey(); draw();
  if (!opts.noHash) scheduleHash();
}
slider.addEventListener('input', () => { stop(); setPos(+slider.value, { fromSlider: true }); });
// Big touch area for the time slider. A press anywhere in the band around the slider
// drags it, so a finger that lands a little off the thumb still works. A press near
// the thumb picks it up where it is; a press elsewhere moves it there first.
function bigSlider(input, zone) {
  const THUMB = 22;
  let id = null, off = 0;
  const geom = () => { const r = input.getBoundingClientRect(); return { l: r.left + THUMB / 2, w: Math.max(1, r.width - THUMB) }; };
  const thumbX = g => { const lo = +input.min, hi = +input.max; return g.l + g.w * ((+input.value - lo) / ((hi - lo) || 1)); };
  const moveTo = x => {
    const g = geom(), lo = +input.min, hi = +input.max, st = +input.step || 1;
    const f = Math.min(1, Math.max(0, (x - off - g.l) / g.w));
    const v = Math.min(hi, lo + Math.round(f * (hi - lo) / st) * st);
    if (v !== +input.value) { input.value = v; input.dispatchEvent(new Event('input', { bubbles: true })); }
  };
  zone.addEventListener('pointerdown', e => {
    if (id !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    id = e.pointerId; try { zone.setPointerCapture(id); } catch (_) {}
    const d = e.clientX - thumbX(geom());
    off = Math.abs(d) <= 30 ? d : 0;
    moveTo(e.clientX);
  });
  zone.addEventListener('pointermove', e => { if (e.pointerId === id) { e.preventDefault(); moveTo(e.clientX); } });
  const end = e => { if (e.pointerId === id) { id = null; input.dispatchEvent(new Event('change', { bubbles: true })); } };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
  zone.addEventListener('lostpointercapture', end);
}
bigSlider(slider, slider.parentElement);
$('prev').onclick = () => { stop(); setPos(Math.round(pos) - 10); };
$('next').onclick = () => { stop(); setPos(Math.round(pos) + 10); };

function trackGeom() {
  // where the thumb centre runs, in px from the slider's left edge
  const w = slider.clientWidth, th = 22;
  return { x0: th / 2, w: w - th };
}
function drawTicks() {
  const el = $('ticks'); el.innerHTML = '';
  const { x0, w } = trackGeom(); if (w <= 0) return;
  const marks = [[300, '300k'], [200, '200k'], [130, '130k'], [100, '100k'], [75, '75k'], [50, '50k'], [40, '40k'], [30, '30k'], [20, '20k'], [15, '15k'], [10, '10k'], [5, '5k'], [3, '3k'], [2, '2k'], [1, '1k'], [0, 'now']];
  let last = -1e9;
  for (const [k, lab] of marks) {
    const x = x0 + t2pos(k) / 1000 * w;
    if (x - last < 30) continue;
    const s = document.createElement('span'); s.style.left = x + 'px'; s.textContent = lab; el.append(s); last = x;
  }
}
function drawLanes() {
  const cv = $('lanes'); if (!LANE.length) return;
  const w = cv.clientWidth, h = cv.clientHeight, r = Math.min(devicePixelRatio || 1, 2);
  cv.width = Math.round(w * r); cv.height = Math.round(h * r);
  const c = cv.getContext('2d'); c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, h);
  const { x0, w: tw } = trackGeom();
  const rowH = h / 2;
  for (const b of LANE) {
    const xa = x0 + t2pos(b.hi) / 1000 * tw, xb = x0 + t2pos(b.lo) / 1000 * tw;
    c.globalAlpha = b.row === 0 ? 0.55 : 0.45;
    c.fillStyle = b.row === 0 ? C.ev : C.mix;
    const y = b.row * rowH + 1.5;
    c.beginPath(); c.roundRect ? c.roundRect(xa, y, Math.max(3, xb - xa), rowH - 3, 2) : c.rect(xa, y, Math.max(3, xb - xa), rowH - 3); c.fill();
  }
  c.globalAlpha = 1;
}

// "What is happening now" chips above the time readout
function updateNow() {
  const el = $('now'); if (!MOD) return;
  const items = [];
  for (const e of MOD.events) if (e.kyaMin != null && t >= e.kyaMin && t <= e.kyaMax) items.push({ type: 'ev', e });
  for (const e of ARC.timeline || []) if (e.kyaMin != null && t >= e.kyaMin && t <= e.kyaMax) items.push({ type: 'ev', e });
  for (const e of activeMix()) items.push({ type: 'mix', e });
  const key = items.map(i => i.e.id).join();
  if (el.dataset.key === key) return;
  el.dataset.key = key; el.innerHTML = '';
  for (const it of items) {
    const b = document.createElement('button'); b.className = 'chip';
    b.innerHTML = `<i class="dot ${it.type === 'mix' ? 'mix' : 'ev'}"></i>`;
    b.append(SHORT[it.e.id] || it.e.title);
    b.onclick = () => openEvent(it.e, it.type);
    el.append(b);
  }
  document.documentElement.style.setProperty('--barH', document.querySelector('.bar').offsetHeight + 'px');
}
const SHORT = {
  'out-of-africa': 'Main spread out of Africa',
  'lgm': 'Ice age at its coldest',
  'peopling-americas': 'Into the Americas',
  'east-polynesia': 'Remote Polynesia settled',
  'nea-disappearance': 'Neanderthals disappear',
  'nea-into-nonafricans': 'Neanderthals mix with non-African ancestors',
  'mh-into-nea-early': 'Early modern humans mix into Neanderthals',
  'mh-into-altai-nea': 'Modern humans mix into Altai Neanderthals',
  'denny': 'Denny: Neanderthal × Denisovan child',
  'den-papuan-d2': 'Denisovans mix with Papuan ancestors (1)',
  'den-papuan-d1': 'Denisovans mix with Papuan ancestors (2)',
  'oase': 'Oase 1: Neanderthal ancestor 4–6 generations back',
  'bacho-kiro': 'Bacho Kiro: recent Neanderthal ancestors',
  'nea-into-den': 'Neanderthals mix into Denisovans',
  'superarchaic-into-den': 'An older group mixes into Denisovans',
  'den-eastasia': 'Denisovans mix with East Asian ancestors',
  'den-ayta': 'Denisovans mix with Philippine ancestors',
  'nea-back-to-africa': 'Neanderthal DNA carried back into Africa',
};

// ---------- play ----------
let playing = false, lastTs = 0;
const SPEED = 22;                     // slider units per second
function frame(ts) {
  if (!playing) return;
  const dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0; lastTs = ts;
  setPos(pos + dt * SPEED, { noHash: true });
  if (pos >= 1000) { stop(); scheduleHash(); return; }
  requestAnimationFrame(frame);
}
function start() {
  if (pos >= 999) setPos(0, { noHash: true });
  playing = true; lastTs = 0;
  $('play').innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
  $('play').setAttribute('aria-label', 'Pause');
  requestAnimationFrame(frame);
}
function stop() {
  if (!playing) return;
  playing = false;
  $('play').innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5z"/></svg>';
  $('play').setAttribute('aria-label', 'Play');
}
$('play').onclick = () => playing ? (stop(), scheduleHash()) : start();

// ---------- cards ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function srcList(srcs) {
  if (!srcs || !srcs.length) return '';
  const li = srcs.map(s => {
    const href = s.doi ? `https://doi.org/${s.doi}` : s.url;
    return `<li>${href ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(s.cite)}</a>` : esc(s.cite)}</li>`;
  }).join('');
  return `<h3>Sources</h3><ul class="src">${li}</ul>`;
}
const statusBadge = st => st === 'debated' ? '<span class="badge deb">Disputed</span>' : st === 'accepted' ? '<span class="badge ok">Widely accepted</span>' : '';
function openSheet(html) {
  $('sheetBody').innerHTML = html; $('sheet').hidden = false; $('sheet').scrollTop = 0;
  document.documentElement.style.setProperty('--barH', document.querySelector('.bar').offsetHeight + 'px');
  draw();
}
function closeSheet() { $('sheet').hidden = true; selected = null; draw(); }
$('sheetClose').onclick = closeSheet;
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('sheet').hidden) closeSheet(); });

const WHO = { modern: 'Modern humans', nea: 'Neanderthals', den: 'Denisovans', both: 'Neanderthals and Denisovans' };
function openSite(s) {
  selected = s.id;
  const d = s.d;
  const dotCls = s.kind === 'both' ? 'both' : s.kind;
  let h = `<h2>${esc(d.name)}</h2><p class="sub"><i class="dot ${dotCls}" style="width:10px;height:10px;vertical-align:-1px;margin-right:6px"></i>${esc(WHO[s.kind])} · ${esc(d.country || '')}</p>`;
  h += `<p class="when">${esc(fmtRange(d.kyaMin, d.kyaMax, d.kya))}</p>`;
  h += `<p>${statusBadge(d.status)}${d.kind ? `<span class="badge kind">${esc(kindLabel(d.kind))}</span>` : ''}</p>`;
  h += `<p>${esc(d.note)}</p>`;
  if (d.rangeNote) h += `<p class="small">${esc(d.rangeNote)}</p>`;
  if (d.coordPrecision === 'approximate') h += `<p class="small">The pin shows the nearest published place, not the exact site.</p>`;
  if (s.kind !== 'modern') h += `<p class="small">${inRange(d, archPad) ? 'Shown bright because the time on the slider falls inside this date range.' : 'Shown faint because the time on the slider is outside this date range.'}</p>`;
  const mid = d.kya ?? ((d.kyaMin != null && d.kyaMax != null) ? (d.kyaMin + d.kyaMax) / 2 : (d.kyaMin ?? d.kyaMax));
  if (mid != null && mid <= 320) h += `<div class="btns"><button id="goT">Go to this time</button></div>`;
  h += srcList(d.sources);
  openSheet(h);
  const g = $('goT'); if (g) g.onclick = () => { stop(); setPos(t2pos(s.kind === 'modern' ? d.kya : mid)); };
}
function kindLabel(k) {
  return ({ fossil: 'Bones or teeth', tools: 'Stone tools', footprints: 'Footprints', 'ancient DNA': 'Ancient DNA', settlement: 'Camp or settlement' })[k] || (k[0].toUpperCase() + k.slice(1));
}
function openEvent(e, type) {
  selected = null;
  let h = `<h2>${esc(e.title)}</h2>`;
  if (type === 'mix') h += `<p class="sub"><i class="dot mix" style="width:9px;height:9px;margin-right:6px"></i>${esc(e.from)} → ${esc(e.into)}</p>`;
  h += `<p class="when">${esc(fmtRange(e.kyaMin, e.kyaMax, e.kya))}</p>`;
  if (e.status) h += `<p>${statusBadge(e.status)}</p>`;
  if (e.text) h += `<p>${esc(e.text)}</p>`;
  if (e.amount) h += `<h3>How much</h3><p>${esc(e.amount)}</p>`;
  if (e.evidence) h += `<h3>Evidence</h3><p>${esc(e.evidence)}</p>`;
  if (e.where) h += `<h3>Where</h3><p>${esc(e.where)}</p>`;
  if (e.note) h += `<p>${esc(e.note)}</p>`;
  if (e.rangeNote) h += `<p class="small">${esc(e.rangeNote)}</p>`;
  if (e.findSite && e.findSite.lat != null) h += `<p class="small">The pink diamond marks where the bones were found, not where the mixing happened.</p>`;
  h += srcList(e.sources);
  openSheet(h);
}
function openMixing() {
  stop();
  const rows = [...ARC.admixture].sort((a, b) => (b.kya ?? b.kyaMax ?? -1) - (a.kya ?? a.kyaMax ?? -1));
  let h = `<h2>Mixing between human groups</h2><p class="sub">Modern humans, Neanderthals and Denisovans had children together several times. Genes show when; the place is rarely known.</p><ul class="list">`;
  rows.forEach((e, i) => {
    h += `<li tabindex="0" data-i="${i}"><i class="dot mix"></i><span>${esc(SHORT[e.id] || e.title)}${e.status === 'debated' ? ' <span class="badge deb">Disputed</span>' : ''}</span><span class="yrs">${esc(shortWhen(e))}</span></li>`;
  });
  h += `</ul><h3>How much of their DNA people carry today</h3><table class="today"><tr><th>People</th><th>Neanderthal</th><th>Denisovan</th></tr>`;
  for (const r of ARC.today) h += `<tr><td>${esc(r.group)}</td><td>${esc(r.neanderthalPct)}</td><td>${esc(r.denisovanPct)}</td></tr>`;
  h += `</table><p class="small">Figures differ between methods, so the table shows each study's own number.</p>`;
  h += srcList(dedupeSources(ARC.today.flatMap(r => r.sources)));
  openSheet(h);
  $('sheetBody').querySelectorAll('.list li').forEach(li => {
    const go = () => {
      const e = rows[+li.dataset.i];
      const mid = e.kya ?? ((e.kyaMin != null && e.kyaMax != null) ? (e.kyaMin + e.kyaMax) / 2 : null);
      if (mid != null && mid <= 320) setPos(t2pos(mid));
      openEvent(e, 'mix');
    };
    li.onclick = go; li.onkeydown = ev => { if (ev.key === 'Enter') go(); };
  });
}
function shortWhen(e) {
  const k = v => v >= 10 ? `${nf(Math.round(v))}k` : `${nf(Math.round(v * 10) / 10)}k`;
  if (e.kyaMin != null && e.kyaMax != null) return `${k(e.kyaMax)}–${k(e.kyaMin)} yrs ago`;
  if (e.kyaMax != null) return `after ${k(e.kyaMax)} yrs ago`;
  if (e.kya != null) return `~${k(e.kya)} yrs ago`;
  return 'not dated';
}
function dedupeSources(list) { const seen = new Set(); return list.filter(s => { const k = s.doi || s.url || s.cite; if (seen.has(k)) return false; seen.add(k); return true; }); }
$('mixBtn').onclick = openMixing;
$('shelfBtn').onclick = () => openSheet(`<h2>Ice-age coasts</h2><p>The paler sea is sea floor less than 200 m deep today (Natural Earth). During the coldest part of the last ice age, about 26,000 to 19,000 years ago, sea level was roughly 120 m lower, so much of this was dry land: Sunda joined Sumatra, Java and Borneo to Asia, Sahul joined Australia and New Guinea, and Beringia joined Siberia and Alaska.</p><p class="small">Estimates of the drop range from about 105 to 163 m. The 200 m line is a simple stand-in and shows somewhat more land than there was. Sea level also rose and fell over the whole period, so this is not the coast at every time on the slider.</p><h3>Sources</h3><ul class="src"><li><a href="https://doi.org/10.1073/pnas.1411762111" target="_blank" rel="noopener">Lambeck et al. 2014, PNAS</a></li><li><a href="https://doi.org/10.1126/science.1172873" target="_blank" rel="noopener">Clark et al. 2009, Science</a> (timing of the coldest period)</li><li><a href="https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-bathymetry/" target="_blank" rel="noopener">Natural Earth bathymetry</a></li></ul>`);
$('legend').querySelectorAll('[data-layer]').forEach(b => b.onclick = () => {
  const k = b.dataset.layer; show[k] = !show[k];
  b.classList.toggle('on', show[k]); b.setAttribute('aria-pressed', show[k]); updateKey(); draw();
});
$('keyBtn').onclick = openModel;
function openModel() {
  stop(); selected = null;
  const sp = modelSpan(), m = DEN;
  openSheet(`<h2>Model density</h2>
<p class="sub">A computer simulation from 2016, not evidence</p>
<p>Timmermann and Friedrich (2016) simulated people spreading, growing and dying out under the climate of the past ${nf(Math.round(sp[1] * 1000))} years: temperature, plant growth, deserts and sea level, all from a climate model. Their run starts with people in Africa ${nf(Math.round(sp[1] * 1000))} years ago. Its last snapshot is ${nf(Math.round(sp[0] * 1000))} years ago, so after that the map keeps showing that snapshot. The colours show how many people per 100 km² the model gives for each place at the time on the slider${m.scenario ? ` (their scenario ${esc(m.scenario)})` : ''}.</p>
<h3>Where it differs from the finds</h3>
<ul class="plain">
<li><b>Leaving Africa:</b> this run has people spreading out through Arabia and the Levant from about 83,000 years ago. Most studies put the dispersal that left lasting descendants at about 70,000 to 50,000 years ago. Earlier groups, like those at Skhul and Qafzeh, are on the map as dated finds.</li>
<li><b>Europe:</b> the model has people in southern Europe by about 80,000 years ago. The evidence puts modern humans in Europe from about 45,000 years ago, and the oldest accepted find on this map is Grotte Mandrin, about 54,000 years ago.</li>
<li><b>Australia:</b> the model reaches Australia about 50,000 years ago. The oldest find on the map, Madjedbebe, is dated to about 65,000 years ago, though that date is debated.</li>
<li><b>Americas:</b> the model reaches Alaska only about 9,000 years ago and the rest of the Americas about 4,000 to 2,000 years ago. That is much later than Cooper's Ferry in Idaho, about 16,000 years ago, and Monte Verde in Chile, about 14,500 years ago.</li>
</ul>
<p class="small">The paper also has an early exit run (scenario A), where people leave Africa about 105,000 years ago. This map shows the late exit run (scenario B) because its timing is closer to the evidence.</p>
<p class="small">The dots on the map are dated finds from the papers cited on each one. The colour layer is the model on its own; the two were not fitted to each other.</p>
<h3>Sources</h3><ul class="src"><li><a href="https://doi.org/10.1038/nature19365" target="_blank" rel="noopener">Timmermann &amp; Friedrich 2016, Nature</a></li><li><a href="https://climatedata.ibs.re.kr/data/human-dispersal-simulation/human-density" target="_blank" rel="noopener">Model output: ICCP Climate Data, IBS Center for Climate Physics</a></li></ul>`);
}
$('infoBtn').onclick = () => $('about').showModal();

// ---------- tapping the map ----------
canvas.addEventListener('click', ev => {
  const x = ev.clientX, y = ev.clientY;
  const mark = awayMarks.find(o => (o.x - x) ** 2 + (o.y - y) ** 2 < 26 * 26);
  if (mark) { panTo(mark.items); return; }
  let best = null, bd = 24 * 24;
  for (let i = drawn.length - 1; i >= 0; i--) {
    const o = drawn[i]; const d = (o.x - x) ** 2 + (o.y - y) ** 2;
    if (d < bd) { bd = d; best = o; }
  }
  if (best) openSite(best.s); else if (!$('sheet').hidden) closeSheet();
});

// ---------- URL hash: #t=47 (thousands of years ago) ----------
let hashTimer = 0;
function scheduleHash() {
  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => {
    const v = Math.round(t * 100) / 100;
    history.replaceState(null, '', `#t=${v}`);
  }, 300);
}
function readHash() {
  const m = location.hash.match(/t=([\d.]+)/);
  if (m) { const v = +m[1]; if (isFinite(v)) return t2pos(Math.min(320, Math.max(0, v))); }
  return null;
}
addEventListener('hashchange', () => { const p = readHash(); if (p != null && Math.abs(p - pos) > 0.5) { stop(); setPos(p, { noHash: true }); } });

// ---------- load ----------
addEventListener('resize', () => { resize(); });
async function init() {
  resize();
  T = homeTransform(); sel.call(zoom.transform, T);
  const h = readHash(); setPos(h ?? 70, { noHash: true });
  const j = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); });
  const [lt, st, mod, arc] = await Promise.all([j('data/land.json'), j('data/shelf.json'), j('data/modern.json'), j('data/archaic.json')]);
  land = new Path2D(pathGen(topojson.feature(lt, lt.objects.land)));
  shelf = new Path2D(pathGen(topojson.feature(st, st.objects.shelf)));
  MOD = mod; ARC = arc;
  const put = (d, kind) => { if (d.lat == null || d.lon == null) return; const p = proj([d.lon, d.lat]); SITES.push({ id: kind + ':' + d.id, kind, d, x: p[0], y: p[1] }); };
  MOD.sites.forEach(d => put(d, 'modern'));
  ARC.sites.forEach(d => put(d, d.who === 'Neanderthal' ? 'nea' : d.who === 'Denisovan' ? 'den' : 'both'));
  for (const e of MOD.events) LANE.push({ row: 0, lo: e.kyaMin, hi: e.kyaMax });
  for (const e of ARC.timeline || []) LANE.push({ row: 0, lo: e.kyaMin, hi: e.kyaMax });
  for (const e of ARC.admixture) if (e.kyaMin != null && e.kyaMax != null) LANE.push({ row: 1, lo: e.kyaMin, hi: Math.min(320, e.kyaMax) });
  drawLanes(); updateNow(); draw();
  // the model layer is optional: it appears only when its frames are present
  try {
    const r = await fetch('data/density/index.json');
    if (r.ok) {
      DEN = await r.json();
      buildDenMap(); paintKey();
      $('modelPill').hidden = false;
      if (h == null) setPos(t2pos(Math.min(100, DEN.frames[0])), { noHash: true });
      else { updateKey(); draw(); }
      resize();
    }
  } catch (e) { console.warn('no model layer', e); }
}
init().catch(err => {
  console.error(err);
  openSheet('<h2>Could not load the map data</h2><p>Check your connection and reload the page.</p>');
});
})();
