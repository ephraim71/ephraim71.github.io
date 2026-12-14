// Rise and fall of empires. Data: Cliopatria (Seshat Global History Databank), CC BY 4.0.
(() => {
'use strict';
const $ = id => document.getElementById(id);
const canvas = $('map'), ctx = canvas.getContext('2d');

// ---------- years ----------
const MINY = -3400, MAXY = 2024;
// The slider is stretched where the data is dense: early millennia get less room.
const KN = [[0, -3400], [140, -1000], [430, 500], [700, 1500], [1000, 2024]];
function pos2year(p) {
  for (let i = 1; i < KN.length; i++) if (p <= KN[i][0]) {
    const [p0, y0] = KN[i - 1], [p1, y1] = KN[i];
    return Math.round(y0 + (p - p0) / (p1 - p0) * (y1 - y0));
  }
  return MAXY;
}
function year2pos(y) {
  for (let i = 1; i < KN.length; i++) if (y <= KN[i][1]) {
    const [p0, y0] = KN[i - 1], [p1, y1] = KN[i];
    return p0 + (y - y0) / (y1 - y0) * (p1 - p0);
  }
  return 1000;
}
const fmtY = y => y < 0 ? `${-y} BCE` : y === 0 ? 'year 0' : `${y} CE`;
const fmtYs = y => y < 0 ? `${-y} BCE` : `${y}`;
const fmtRange = (a, b) => a === b ? fmtY(a) : (a < 0 && b < 0) ? `${-a}–${-b} BCE` : (a < 0) ? `${-a} BCE–${b} CE` : `${a}–${b}`;
const fmtArea = a => a >= 1e6 ? `${(a / 1e6).toFixed(a >= 1e7 ? 1 : 2)} million km²` : `${Math.round(a / 1000).toLocaleString('en')} thousand km²`;

// ---------- state ----------
let META = null, P = [], R = [], G = [], ERAS = [];
let year = 117;
let follow = -1;           // polity index being followed, or -1
let picked = null;         // {lon, lat, rows:[rowIds]} for the open place card
const chunks = [];         // era -> {rows:[rowId], arcs, geoms: Map}
const loadingEra = new Map();
const pathCache = new Map(); // rowId -> {p: Path2D, b: [[x0,y0],[x1,y1]]}
const rowEras = new Map();   // rowId -> era index it was decoded from
let land = null, sphere = null;

// ---------- projection (base units: world is 1000 wide) ----------
const proj = d3.geoEqualEarth().fitWidth(1000, { type: 'Sphere' });
const pathGen = d3.geoPath(proj);
const SB = pathGen.bounds({ type: 'Sphere' });
const W0 = SB[1][0] - SB[0][0], H0 = SB[1][1] - SB[0][1];
const KM_PER_UNIT = 40075 / W0 * 0.92;

// ---------- canvas + zoom ----------
let Wc = 0, Hc = 0, dpr = 1, T = d3.zoomIdentity;
const zoom = d3.zoom().on('zoom', e => { T = e.transform; draw(); });
const sel = d3.select(canvas);
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  Wc = innerWidth; Hc = innerHeight;
  canvas.width = Math.round(Wc * dpr); canvas.height = Math.round(Hc * dpr);
  const kMin = Math.min(Wc / W0, (Hc - 120) / H0) * 0.9;
  zoom.scaleExtent([kMin, 80]).translateExtent([[SB[0][0] - 300, SB[0][1] - 400], [SB[1][0] + 300, SB[1][1] + 400]]);
  draw();
}
function homeTransform() {
  const narrow = Wc < 700;
  const k = narrow ? Wc / (W0 * 0.3) : Math.min(Wc / W0, (Hc - 150) / H0) * 0.98;
  const c = proj(narrow ? [50, 32] : [15, 12]);
  const cy = narrow ? (Hc - 120) * 0.46 + 20 : (Hc - 100) / 2;
  return d3.zoomIdentity.translate(Wc / 2 - c[0] * k, cy - c[1] * k).scale(k);
}
sel.call(zoom);
$('zin').onclick = () => sel.transition().duration(250).call(zoom.scaleBy, 1.8);
$('zout').onclick = () => sel.transition().duration(250).call(zoom.scaleBy, 1 / 1.8);
$('home').onclick = () => sel.transition().duration(450).call(zoom.transform, homeTransform());

// ---------- colours ----------
const dark = matchMedia('(prefers-color-scheme: dark)');
let C = {};
function setColours() {
  C = dark.matches
    ? { bg: '#0a1319', sea: '#0e1b23', land: '#2b3237', edge: 'rgba(0,0,0,.55)', text: '#eef2f4', halo: 'rgba(10,16,20,.85)', dim: 'rgba(120,130,138,.35)', alpha: .82 }
    : { bg: '#a9c1cc', sea: '#c4d8e1', land: '#ece7da', edge: 'rgba(40,30,20,.45)', text: '#1b1d1f', halo: 'rgba(255,255,255,.85)', dim: 'rgba(150,150,145,.35)', alpha: .78 };
  draw();
}
dark.addEventListener?.('change', setColours);

// ---------- data loading ----------
function decodeArcs(t, arcs) {
  const [sx, sy] = t.scale, [tx, ty] = t.translate;
  return arcs.map(a => { let x = 0, y = 0; return a.map(d => { x += d[0]; y += d[1]; return [x * sx + tx, y * sy + ty]; }); });
}
function buildGeom(arcs, polys) {
  const coords = polys.map(poly => poly.map(refs => {
    const out = []; let r = 0;
    for (const d of refs) {
      r += d;
      const a = r >= 0 ? arcs[r] : arcs[~r].slice().reverse();
      for (let i = out.length ? 1 : 0; i < a.length; i++) out.push(a[i]);
    }
    return out;
  }));
  // d3 wants outer rings clockwise; flip any piece that would cover most of the globe
  for (const poly of coords) if (d3.geoArea({ type: 'Polygon', coordinates: [poly[0]] }) > 2 * Math.PI) poly.forEach(r => r.reverse());
  return { type: 'MultiPolygon', coordinates: coords };
}
function eraOf(y) { for (let i = 0; i < ERAS.length; i++) if (y <= ERAS[i][1]) return i; return ERAS.length - 1; }
function loadEra(e) {
  if (chunks[e]) return Promise.resolve(chunks[e]);
  if (loadingEra.has(e)) return loadingEra.get(e);
  const pr = fetch(`data/era-${e}.json`).then(r => r.json()).then(j => {
    const arcs = decodeArcs(j.t, j.a);
    const geoms = new Map(j.f.map(([r, polys]) => [r, polys]));
    chunks[e] = { rows: j.f.map(f => f[0]), arcs, geoms };
    loadingEra.delete(e);
    return chunks[e];
  });
  loadingEra.set(e, pr);
  return pr;
}
function geomOf(r) {
  for (let e = 0; e < chunks.length; e++) {
    const c = chunks[e]; if (c && c.geoms.has(r)) return buildGeom(c.arcs, c.geoms.get(r));
  }
  return null;
}
function pathOf(r) {
  let p = pathCache.get(r);
  if (p) return p;
  const g = geomOf(r); if (!g) return null;
  const s = pathGen(g);
  p = { p: new Path2D(s || ''), b: pathGen.bounds(g), g };
  pathCache.set(r, p);
  return p;
}

// ---------- which rows are on the map ----------
let active = [];   // row ids for the current year, biggest first
function computeActive() {
  const e = eraOf(year), c = chunks[e];
  if (!c) { active = []; return false; }
  active = c.rows.filter(r => R[r][1] <= year && year <= R[r][2]).sort((a, b) => R[b][3] - R[a][3]);
  return true;
}
const entityOf = r => R[r][4] >= 0 ? R[r][4] : R[r][0];
const colourOf = r => P[entityOf(r)].c;

// ---------- drawing ----------
let raf = 0;
function draw() { if (!raf) raf = requestAnimationFrame(render); }
function render() {
  raf = 0;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, Wc, Hc);
  if (!sphere) return;
  ctx.setTransform(dpr * T.k, 0, 0, dpr * T.k, dpr * T.x, dpr * T.y);
  ctx.fillStyle = C.sea; ctx.fill(sphere);
  if (land) { ctx.fillStyle = C.land; ctx.fill(land); }
  const lw = 0.7 / T.k;
  ctx.lineJoin = 'round';
  // fills
  for (const r of active) {
    const p = pathOf(r); if (!p) continue;
    const on = follow < 0 || entityOf(r) === follow || R[r][0] === follow;
    if (on) { ctx.globalAlpha = C.alpha; ctx.fillStyle = colourOf(r); }
    else { ctx.globalAlpha = C.alpha * 0.3; ctx.fillStyle = colourOf(r); }
    ctx.fill(p.p);
  }
  ctx.globalAlpha = 1;
  // borders
  ctx.strokeStyle = C.edge; ctx.lineWidth = lw;
  for (const r of active) { const p = pathOf(r); if (p) ctx.stroke(p.p); }
  // followed polity outline
  if (follow >= 0) {
    ctx.strokeStyle = C.text; ctx.lineWidth = 2.2 / T.k;
    for (const r of active) if (entityOf(r) === follow || R[r][0] === follow) ctx.stroke(pathOf(r).p);
  }
  // tapped place
  if (picked) {
    const q = proj([picked.lon, picked.lat]);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const x = q[0] * T.k + T.x, y = q[1] * T.k + T.y;
    ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#c0392b'; ctx.stroke();
  }
  drawLabels();
}
// Labels. Where a state's own label point is off screen (zoomed into part of it),
// the name moves to the part that is on screen. Visible size is measured by sampling
// the screen on a grid and finding which state is on top at each sample.
const CELL = 26;
let lay = null, layKey = '', layAt = 0, layT = null, layTimer = 0, ui = [];
// screen areas covered by the search bar, buttons, year bar and card
function uiRects() {
  ui = [];
  for (const q of ['header.top', '.ctrl', 'footer.bar', '#sheet']) {
    const el = document.querySelector(q);
    if (!el || el.hidden) continue;
    const b = el.getBoundingClientRect();
    if (b.width && b.height) ui.push([b.left - 4, b.top - 4, b.right + 4, b.bottom + 4]);
  }
}
const underUi = (x, y) => ui.some(b => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]);
function layout() {
  uiRects();
  const ent = new Map();
  for (const r of active) {
    const e = entityOf(r), a = R[r][3];
    const cur = ent.get(e);
    if (!cur) ent.set(e, { e, area: a, row: r, ra: a, hits: 0, sx: 0, sy: 0, pts: [] });
    else { cur.area += a; if (a > cur.ra) { cur.ra = a; cur.row = r; } }
  }
  // rows on screen, with their bounds in screen pixels
  const vis = [];
  for (const r of active) {
    const p = pathOf(r); if (!p) continue;
    const b = p.b;
    const x0 = b[0][0] * T.k + T.x, y0 = b[0][1] * T.k + T.y, x1 = b[1][0] * T.k + T.x, y1 = b[1][1] * T.k + T.y;
    if (x1 < 0 || x0 > Wc || y1 < 0 || y0 > Hc) continue;
    vis.push([r, x0, y0, x1, y1, p.p]);
  }
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let sy = CELL / 2; sy < Hc; sy += CELL) {
    for (let sx = CELL / 2; sx < Wc; sx += CELL) {
      if (underUi(sx, sy)) continue;
      const bx = (sx - T.x) / T.k, by = (sy - T.y) / T.k;
      // smallest states are drawn last (on top), so search from the end
      for (let i = vis.length - 1; i >= 0; i--) {
        const v = vis[i];
        if (sx < v[1] || sx > v[3] || sy < v[2] || sy > v[4]) continue;
        if (ctx.isPointInPath(v[5], bx, by)) {
          const it = ent.get(entityOf(v[0]));
          it.hits++; it.sx += bx; it.sy += by; it.pts.push(bx, by);
          break;
        }
      }
    }
  }
  ctx.restore();
  const out = [];
  for (const it of ent.values()) {
    const q = proj([R[it.row][5], R[it.row][6]]);
    let x = q ? q[0] : NaN, y = q ? q[1] : NaN;
    // size in base units: what is on screen if we sampled it, else the biggest piece
    let size = Math.sqrt(it.ra) / KM_PER_UNIT;
    if (it.hits) {
      const seen = Math.sqrt(it.hits) * CELL / T.k;
      const sxp = x * T.k + T.x, syp = y * T.k + T.y;
      const onScreen = q && sxp > 20 && sxp < Wc - 20 && syp > 20 && syp < Hc - 20 && !underUi(sxp, syp);
      if (!onScreen) {
        // move the name to the sampled spot nearest the middle of what is visible
        const mx = it.sx / it.hits, my = it.sy / it.hits;
        let best = Infinity;
        for (let i = 0; i < it.pts.length; i += 2) {
          const d = (it.pts[i] - mx) ** 2 + (it.pts[i + 1] - my) ** 2;
          if (d < best) { best = d; x = it.pts[i]; y = it.pts[i + 1]; }
        }
        size = seen;
      } else size = Math.max(Math.min(size, seen * 1.6), seen);
    } else if (!q) continue;
    out.push({ e: it.e, area: it.area, x, y, size });
  }
  out.sort((a, b) => b.area - a.area);
  return out;
}
function drawLabels() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const key = year + '|' + follow + '|' + active.length + '|' + Wc + 'x' + Hc + '|' + $('sheet').hidden;
  const now = performance.now();
  const moved = !layT || layT.k !== T.k || layT.x !== T.x || layT.y !== T.y;
  if (!lay || key !== layKey || (moved && now - layAt > 160)) {
    lay = layout(); layKey = key; layAt = now; layT = T;
  } else if (moved) {
    // while panning fast, redo the layout once things settle
    clearTimeout(layTimer); layTimer = setTimeout(() => { layT = null; draw(); }, 170);
  }
  const placed = ui.slice();
  let n = 0;
  for (const it of lay) {
    if (n > 80) break;
    const size = it.size * T.k;
    const followed = it.e === follow;
    if (size < 34 && !followed) continue;
    const fs = Math.max(10, Math.min(17, size / 9 + 7)) + (followed ? 2 : 0);
    let x = it.x * T.k + T.x, y = it.y * T.k + T.y;
    if (x < 0 || x > Wc || y < 0 || y > Hc) continue;
    const name = P[it.e].n;
    ctx.font = `${it.area > 2e6 ? 700 : 600} ${fs}px system-ui,-apple-system,sans-serif`;
    const w = ctx.measureText(name).width;
    if (w > size * 2.2 && !followed) continue;
    // nudge a name that runs off the edge of the screen back onto it
    x = Math.max(Math.min(x, Wc - w / 2 - 6), w / 2 + 6);
    y = Math.max(Math.min(y, Hc - fs), fs);
    const box = [x - w / 2 - 3, y - fs / 2 - 2, x + w / 2 + 3, y + fs / 2 + 2];
    if (placed.some(b => !(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]))) continue;
    placed.push(box); n++;
    ctx.lineWidth = 3.5; ctx.strokeStyle = C.halo; ctx.strokeText(name, x, y);
    ctx.fillStyle = C.text; ctx.fillText(name, x, y);
  }
}

// ---------- year control ----------
const slider = $('slider');
let loadingShown = false;
async function setYear(y, opts = {}) {
  year = Math.max(MINY, Math.min(MAXY, Math.round(y)));
  if (!opts.fromSlider) slider.value = year2pos(year);
  $('yearOut').textContent = fmtY(year);
  $('yearBig').textContent = fmtY(year);
  slider.setAttribute('aria-valuetext', fmtY(year));
  const e = eraOf(year);
  if (!computeActive()) {
    $('loading').hidden = false; loadingShown = true;
    await loadEra(e);
    if (eraOf(year) !== e) return;
    computeActive();
  }
  $('loading').hidden = true; loadingShown = false;
  draw();
  updateSheet();
  saveHash();
  // fetch the neighbouring eras in the background
  const idle = window.requestIdleCallback || (f => setTimeout(f, 300));
  idle(() => { if (e > 0) loadEra(e - 1); if (e < ERAS.length - 1) loadEra(e + 1); });
}
slider.addEventListener('input', () => { stopPlay(); setYear(pos2year(+slider.value), { fromSlider: true }); });
// Big touch area for the time slider. A press anywhere in the band around the slider
// drags it, so a finger that lands a little off the thumb still works. A press near
// the thumb picks it up where it is; a press elsewhere moves it there first.
function bigSlider(input, zone) {
  const THUMB = 28; // about the thumb's width on phones
  const rtl = getComputedStyle(input).direction === 'rtl';
  let id = null, off = 0;
  const geom = () => { const r = input.getBoundingClientRect(); return { l: r.left + THUMB / 2, w: Math.max(1, r.width - THUMB) }; };
  const thumbX = g => { const lo = +input.min, hi = +input.max, f = (+input.value - lo) / ((hi - lo) || 1); return g.l + g.w * (rtl ? 1 - f : f); };
  const moveTo = x => {
    const g = geom(), lo = +input.min, hi = +input.max, st = +input.step || 1;
    let f = Math.min(1, Math.max(0, (x - off - g.l) / g.w)); if (rtl) f = 1 - f;
    const v = Math.min(hi, lo + Math.round(f * (hi - lo) / st) * st);
    if (v !== +input.value) { input.value = v; input.dispatchEvent(new Event('input', { bubbles: true })); }
  };
  zone.addEventListener('pointerdown', e => {
    if (id !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    id = e.pointerId; try { zone.setPointerCapture(id); } catch (_) {}
    if (e.pointerType === 'mouse') input.focus({ preventScroll: true });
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
function holdStep(btn, dir) {
  let t = 0, n = 0;
  const go = () => { setYear(year + dir * (n > 25 ? 10 : n > 10 ? 5 : 1)); n++; t = setTimeout(go, n === 1 ? 380 : 70); };
  const end = () => { clearTimeout(t); t = 0; };
  btn.addEventListener('pointerdown', e => { e.preventDefault(); stopPlay(); n = 0; go(); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => btn.addEventListener(ev, end));
  btn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setYear(year + dir); } });
}
holdStep($('prev'), -1); holdStep($('next'), 1);
let playT = 0;
const PLAY_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5z"/></svg>';
const PAUSE_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';
function stopPlay() { if (playT) { clearInterval(playT); playT = 0; $('play').innerHTML = PLAY_ICON; $('play').setAttribute('aria-label', 'Play'); } }
$('play').onclick = () => {
  if (playT) return stopPlay();
  if (year >= MAXY) setYear(MINY);
  $('play').innerHTML = PAUSE_ICON; $('play').setAttribute('aria-label', 'Pause');
  let busy = false;
  playT = setInterval(async () => {
    if (busy) return;
    const y = Math.max(year + 1, pos2year(year2pos(year) + 0.8));
    if (y > MAXY) return stopPlay();
    busy = true; await setYear(y); busy = false;
  }, 60);
};
function makeTicks() {
  const el = $('ticks');
  for (const [y, t] of [[-3000, '3000 BCE'], [1, '1 CE'], [1000, '1000'], [1500, '1500'], [2000, '2000']]) {
    const s = document.createElement('span');
    s.style.left = `calc(${year2pos(y) / 10}% + ${(0.5 - year2pos(y) / 1000) * 16}px)`;
    s.textContent = t; el.appendChild(s);
  }
}

// ---------- place card: what is here now, and who ruled here ----------
const sheet = $('sheet'), body = $('sheetBody');
$('sheetClose').onclick = () => { picked = null; follow = -1; sheet.hidden = true; draw(); saveHash(); };
let bboxes = null;
function loadBboxes() { return bboxes ? Promise.resolve(bboxes) : fetch('data/bbox.json').then(r => r.json()).then(b => (bboxes = b)); }

sel.on('click', ev => {
  const [sx, sy] = d3.pointer(ev, canvas);
  const bx = (sx - T.x) / T.k, by = (sy - T.y) / T.k;
  const ll = proj.invert([bx, by]);
  if (!ll || !d3.geoContains({ type: 'Sphere' }, ll)) return;
  picked = { lon: ll[0], lat: ll[1], hist: null };
  // who holds it now: smallest state on top wins
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const here = active.filter(r => { const p = pathOf(r); return p && ctx.isPointInPath(p.p, bx, by); });
  follow = here.length ? entityOf(here[here.length - 1]) : -1;
  sheet.hidden = false;
  updateSheet();
  draw(); saveHash();
  rulersAt(picked).then(h => { if (picked && picked.lon === ll[0]) { picked.hist = h; updateSheet(); } });
});

async function rulersAt(pk) {
  const b = await loadBboxes();
  const { lon, lat } = pk;
  const cand = [];
  for (let r = 0; r < b.length; r++) {
    const q = b[r]; if (!q) continue;
    if (lon >= q[0] && lon <= q[2] && lat >= q[1] && lat <= q[3]) cand.push(r);
  }
  const need = new Set();
  for (const r of cand) for (let e = 0; e < ERAS.length; e++) if (R[r][1] <= ERAS[e][1] && R[r][2] >= ERAS[e][0]) { need.add(e); break; }
  await Promise.all([...need].map(loadEra));
  const hits = cand.filter(r => { const g = pathOf(r); return g && d3.geoContains(g.g, [lon, lat]); });
  hits.sort((a, b) => R[a][1] - R[b][1] || R[b][3] - R[a][3]);
  // join rows of the same state that follow on from each other
  const spans = [];
  for (const r of hits) {
    const e = entityOf(r), own = R[r][0];
    const s = spans.find(s => s.e === e && s.own === own && R[r][1] <= s.to + 1 && R[r][2] >= s.from - 1);
    if (s) { s.from = Math.min(s.from, R[r][1]); s.to = Math.max(s.to, R[r][2]); }
    else spans.push({ e, own, from: R[r][1], to: R[r][2] });
  }
  spans.sort((a, b) => a.from - b.from || a.to - b.to);
  return spans;
}

// area through time for a polity (Cliopatria's own areas)
function series(e) {
  const rows = P[e].k === 0 ? R.filter(r => r[0] === e).map(r => [r[1], r[2], r[3]]) : G.filter(g => g[0] === e).map(g => [g[1], g[2], g[3]]);
  rows.sort((a, b) => a[0] - b[0]);
  return rows;
}
const spanCache = new Map();
function lifespan(e) {
  if (!spanCache.has(e)) { const s = series(e); spanCache.set(e, s.length ? [s[0][0], Math.max(...s.map(x => x[1]))] : null); }
  return spanCache.get(e);
}
function areaAt(s, y) { let a = 0; for (const [f, t, v] of s) if (f <= y && y <= t) a = Math.max(a, v); return a; }

function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }
function wikiLink(e) {
  const w = P[e].w; if (!w) return '';
  return `<a href="https://en.wikipedia.org/wiki/${encodeURIComponent(w.replace(/ /g, '_'))}" target="_blank" rel="noopener">Wikipedia</a>`;
}
function updateSheet() {
  if (sheet.hidden) return;
  let h = '';
  if (follow >= 0) {
    const e = follow, s = series(e), ls = lifespan(e);
    const now = areaAt(s, year);
    let peak = s[0]; for (const x of s) if (x[2] > peak[2]) peak = x;
    const parts = new Set(active.filter(r => R[r][4] === e && R[r][0] !== e).map(r => P[R[r][0]].n));
    h += `<h2><span class="sw" style="background:${P[e].c}"></span>${esc(P[e].n)}</h2>`;
    h += `<p class="sub">${ls ? fmtRange(ls[0], ls[1]) : ''}${now ? ` · ${fmtArea(now)} in ${fmtY(year)}` : ` · not on the map in ${fmtY(year)}`}</p>`;
    if (parts.size) h += `<p class="mute">Drawn with its parts: ${esc([...parts].slice(0, 6).join(', '))}${parts.size > 6 ? ' and more' : ''}.</p>`;
    h += `<canvas class="chart" id="chart" aria-label="Area of ${esc(P[e].n)} over time"></canvas>`;
    h += `<div class="btns"><button data-y="${ls[0]}">Start</button><button data-y="${peak[0]}">Largest: ${esc(fmtYs(peak[0]))}</button><button data-y="${ls[1]}">End</button><button data-fit="1">Zoom to it</button>${wikiLink(e)}</div>`;
  } else if (picked) {
    h += `<h2>No state here</h2><p class="sub">Cliopatria has no state holding this place in ${fmtY(year)}.</p>`;
  }
  if (picked) {
    h += `<h3>Who ruled here</h3>`;
    if (!picked.hist) h += `<p class="mute">Looking through all 5,400 years…</p>`;
    else if (!picked.hist.length) h += `<p class="mute">No state in the dataset ever covered this spot.</p>`;
    else {
      h += '<ul class="rulers">';
      let last = null;
      if (picked.hist[0].from > MINY + 50) h += `<li class="gap">No state recorded before ${esc(fmtY(picked.hist[0].from))}</li>`;
      for (const s of picked.hist) {
        if (last !== null && s.from - last > 50) h += `<li class="gap">No state recorded, ${esc(fmtRange(last + 1, s.from - 1))}</li>`;
        const now = s.from <= year && year <= s.to;
        const sub = s.own !== s.e ? ` <span class="mute">(${esc(P[s.own].n)})</span>` : '';
        h += `<li data-e="${s.e}" data-y="${Math.max(s.from, Math.min(s.to, year))}" class="${now ? 'now' : ''}"><span><span class="sw" style="background:${P[s.e].c}"></span>${esc(P[s.e].n)}${sub}</span><span class="yrs">${esc(fmtRange(s.from, s.to))}</span></li>`;
        last = Math.max(last ?? -1e9, s.to);
      }
      if (last < MAXY - 50) h += `<li class="gap">No state recorded after ${esc(fmtY(last))}</li>`;
      h += '</ul>';
    }
  }
  body.innerHTML = h;
  if (follow >= 0) drawChart();
}
body.addEventListener('click', ev => {
  const t = ev.target.closest('[data-y],[data-fit]'); if (!t) return;
  if (t.dataset.fit) return fitTo(follow);
  if (t.dataset.e) { follow = +t.dataset.e; }
  setYear(+t.dataset.y).then(() => { if (t.dataset.e) { updateSheet(); draw(); } });
});

function drawChart() {
  const cv = $('chart'); if (!cv) return;
  const e = follow, s = series(e), ls = lifespan(e); if (!s.length) return;
  const w = cv.clientWidth, hgt = cv.clientHeight, r = Math.min(devicePixelRatio || 1, 2);
  cv.width = w * r; cv.height = hgt * r;
  const c = cv.getContext('2d'); c.setTransform(r, 0, 0, r, 0, 0);
  const pad = { l: 4, r: 4, t: 8, b: 18 };
  const x0 = ls[0], x1 = Math.max(ls[1], ls[0] + 1);
  const max = Math.max(...s.map(v => v[2]));
  const X = y => pad.l + (y - x0) / (x1 - x0) * (w - pad.l - pad.r);
  const Y = a => hgt - pad.b - a / max * (hgt - pad.t - pad.b);
  const ink = getComputedStyle(document.body).color;
  // step line through Cliopatria's areas; gaps in the record drop to zero
  const line = new Path2D(), area = new Path2D();
  let prevT = null, startX = 0;
  for (const [f, t, a] of s) {
    if (prevT === null || f > prevT + 1) {
      if (prevT !== null) { line.lineTo(X(prevT + 1), Y(0)); area.lineTo(X(prevT + 1), Y(0)); area.closePath(); }
      line.moveTo(X(f), Y(0)); area.moveTo(X(f), Y(0));
    }
    line.lineTo(X(f), Y(a)); line.lineTo(X(t + 1), Y(a));
    area.lineTo(X(f), Y(a)); area.lineTo(X(t + 1), Y(a));
    prevT = t;
  }
  line.lineTo(X(prevT + 1), Y(0)); area.lineTo(X(prevT + 1), Y(0)); area.closePath();
  c.fillStyle = P[e].c; c.globalAlpha = .55; c.fill(area);
  c.globalAlpha = 1; c.strokeStyle = ink; c.lineWidth = 1.5; c.lineJoin = 'round'; c.stroke(line);
  c.fillStyle = ink; c.font = '11px system-ui,sans-serif'; c.textBaseline = 'top';
  c.textAlign = 'left'; c.fillText(fmtYs(x0), pad.l, hgt - pad.b + 4);
  c.textAlign = 'right'; c.fillText(fmtYs(x1), w - pad.r, hgt - pad.b + 4);
  c.textAlign = 'left'; c.fillText(fmtArea(max).replace(' km²', ' km² peak'), pad.l + 2, 0);
  if (year >= x0 && year <= x1) {
    c.strokeStyle = '#c0392b'; c.lineWidth = 2; c.beginPath(); c.moveTo(X(year), pad.t - 4); c.lineTo(X(year), Y(0)); c.stroke();
  }
  const pick = ev => {
    const rect = cv.getBoundingClientRect();
    const y = x0 + (ev.clientX - rect.left - pad.l) / (w - pad.l - pad.r) * (x1 - x0);
    setYear(Math.max(x0, Math.min(x1, y)));
  };
  cv.onpointerdown = ev => { cv.setPointerCapture(ev.pointerId); stopPlay(); pick(ev); cv.onpointermove = pick; };
  cv.onpointerup = cv.onpointercancel = () => { cv.onpointermove = null; };
}

async function fitTo(e) {
  const rows = active.filter(r => entityOf(r) === e || R[r][0] === e);
  if (!rows.length) return;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rows) { const b = pathOf(r).b; x0 = Math.min(x0, b[0][0]); y0 = Math.min(y0, b[0][1]); x1 = Math.max(x1, b[1][0]); y1 = Math.max(y1, b[1][1]); }
  const top = 70, low = (sheet.hidden ? document.querySelector('.bar') : sheet).getBoundingClientRect().top;
  const availH = Math.max(120, low - top - 10), availW = Wc - (Wc < 640 ? 70 : 140);
  const k = Math.min(availW / (x1 - x0), availH / (y1 - y0), 40) * 0.9;
  const t = d3.zoomIdentity.translate(availW / 2 + 10 - (x0 + x1) / 2 * k, top + availH / 2 - (y0 + y1) / 2 * k).scale(k);
  sel.transition().duration(600).call(zoom.transform, t);
}

// ---------- search ----------
const q = $('q'), res = $('res');
let searchList = null;
function buildSearch() {
  searchList = [];
  P.forEach((p, i) => { if (p.k < 2) { const ls = lifespan(i); if (ls) searchList.push({ i, n: p.n, l: p.n.toLowerCase(), ls }); } });
}
let selIdx = -1, shown = [];
q.addEventListener('input', () => {
  if (!searchList) buildSearch();
  const s = q.value.trim().toLowerCase();
  selIdx = -1;
  if (!s) { shown = []; res.innerHTML = ''; return; }
  shown = searchList.filter(x => x.l.includes(s))
    .sort((a, b) => (b.l.startsWith(s) - a.l.startsWith(s)) || ((b.ls[1] - b.ls[0]) - (a.ls[1] - a.ls[0])))
    .slice(0, 12);
  res.innerHTML = shown.map((x, k) => `<li role="option" data-k="${k}">${esc(x.n)}<small>${esc(fmtRange(x.ls[0], x.ls[1]))}</small></li>`).join('');
});
q.addEventListener('keydown', ev => {
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
    ev.preventDefault(); if (!shown.length) return;
    selIdx = (selIdx + (ev.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length;
    [...res.children].forEach((li, k) => li.setAttribute('aria-selected', k === selIdx));
  } else if (ev.key === 'Enter') { if (shown.length) choose(shown[Math.max(0, selIdx)]); }
  else if (ev.key === 'Escape') { q.value = ''; res.innerHTML = ''; }
});
res.addEventListener('click', ev => { const li = ev.target.closest('li'); if (li) choose(shown[+li.dataset.k]); });
async function choose(x) {
  res.innerHTML = ''; q.value = ''; q.blur();
  follow = x.i; picked = null; sheet.hidden = false;
  const s = series(x.i);
  let y = year;
  if (!areaAt(s, year)) { let peak = s[0]; for (const v of s) if (v[2] > peak[2]) peak = v; y = peak[0]; }
  await setYear(y);
  updateSheet(); draw(); fitTo(x.i);
}

// ---------- about ----------
$('infoBtn').onclick = () => $('about').showModal();

// ---------- link to the current view ----------
let hashT = 0;
function saveHash() {
  clearTimeout(hashT);
  hashT = setTimeout(() => {
    const h = new URLSearchParams(); h.set('y', year);
    if (follow >= 0) h.set('f', P[follow].n);
    history.replaceState(null, '', '#' + h.toString());
  }, 300);
}
function readHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  const y = parseInt(h.get('y'), 10);
  const f = h.get('f');
  return { y: Number.isFinite(y) ? y : null, f };
}

// ---------- start ----------
addEventListener('resize', resize);
addEventListener('hashchange', () => {
  const h = readHash();
  if (h.f) { const i = P.findIndex(p => p.n === h.f); if (i >= 0 && i !== follow) { follow = i; sheet.hidden = false; } }
  if (h.y !== null && h.y !== year) setYear(h.y); else { updateSheet(); draw(); }
});
(async function start() {
  setColours();
  makeTicks();
  const hs = readHash();
  if (hs.y !== null) year = Math.max(MINY, Math.min(MAXY, hs.y));
  $('loading').hidden = false;
  sphere = new Path2D(pathGen({ type: 'Sphere' }));
  resize();
  T = homeTransform(); sel.call(zoom.transform, T);
  const metaP = fetch('data/meta.json').then(r => r.json());
  const landP = fetch('data/land.json').then(r => r.json());
  const m = await metaP;
  META = m; P = m.P; R = m.R; G = m.G; ERAS = m.eras;
  const eraP = loadEra(eraOf(year));
  landP.then(l => {
    const arcs = decodeArcs(l.t, l.a);
    const geo = { type: 'GeometryCollection', geometries: l.f.map(([, polys]) => buildGeom(arcs, polys)) };
    land = new Path2D(pathGen(geo)); draw();
  });
  await eraP;
  if (hs.f) { const i = P.findIndex(p => p.n === hs.f); if (i >= 0) { follow = i; sheet.hidden = false; } }
  await setYear(year);
})();
})();
