// Builds the data files for the empires map from Cliopatria.
//
//   node build.mjs path/to/cliopatria.geojson ../data
//
// Cliopatria: https://github.com/Seshat-Global-History-Databank/cliopatria (CC BY 4.0).
// Nothing is added or edited by hand. The only changes are:
//   - borders simplified (mapshaper, about 5 km) and rounded, so phones can draw them
//   - rows split into time chunks, so the app loads only the era on screen
//   - a label point and a colour picked for each polity
// Names, years, areas and memberships are copied as they are.

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { geoArea } from 'd3-geo';
import polylabel from 'polylabel';
const require = createRequire(import.meta.url);
const mapshaper = require('mapshaper');

const [src, outDir] = process.argv.slice(2);
if (!src || !outDir) { console.error('usage: node build.mjs cliopatria.geojson outDir'); process.exit(1); }
fs.mkdirSync(outDir, { recursive: true });

// Time chunks. Each row goes in every chunk its years touch.
export const ERAS = [[-3400, -801], [-800, -301], [-300, 199], [200, 599], [600, 999], [1000, 1299],
  [1300, 1499], [1500, 1699], [1700, 1799], [1800, 1899], [1900, 2024]];
const SIMPLIFY_M = 5000;      // simplification interval in metres
const QUANT = 40000;          // grid for rounding coordinates

console.log('reading', src);
const fc = JSON.parse(fs.readFileSync(src, 'utf8'));
const feats = fc.features;
console.log(feats.length, 'rows');

const isGroup = n => n.startsWith('(');
const display = n => n.replace(/[()]/g, '');

// ---- polity table ----
const pIndex = new Map(); const P = [];
function pid(name, props) {
  if (!pIndex.has(name)) {
    pIndex.set(name, P.length);
    P.push({ n: display(name), k: !isGroup(name) ? 0 : props.Type === 'POLITY' ? 1 : 2, w: props.Wikipedia || '' });
  }
  return pIndex.get(name);
}
feats.forEach(f => pid(f.properties.Name, f.properties));

// group rows by name, for finding the group a base row belongs to in a given year
const groupRows = new Map();
feats.forEach(f => {
  const p = f.properties;
  if (isGroup(p.Name)) {
    if (!groupRows.has(p.Name)) groupRows.set(p.Name, []);
    groupRows.get(p.Name).push(p);
  }
});
function groupAt(name, year) {
  const rows = groupRows.get(name); if (!rows) return null;
  return rows.find(r => r.FromYear <= year && year <= r.ToYear) || null;
}

// colour: from the name of the polity, or of the group it is drawn as part of
function hash(s) { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function hsl2hex(h, s, l) {
  s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
}
function colour(name) {
  const h = hash(name);
  return hsl2hex((h % 3600) / 10, 42 + (h >>> 12) % 22, 50 + (h >>> 20) % 16);
}
P.forEach(p => { p.c = colour(p.n); });

// ---- simplify all base rows together, then cut into chunks ----
const base = []; const groups = [];
feats.forEach((f, i) => { (isGroup(f.properties.Name) ? groups : base).push(i); });
console.log(base.length, 'base rows,', groups.length, 'group rows');

const slim = { type: 'FeatureCollection', features: base.map(i => ({ type: 'Feature', properties: { r: i }, geometry: feats[i].geometry })) };
const msOut = await mapshaper.applyCommands(
  `-i in.json -simplify interval=${SIMPLIFY_M} keep-shapes -o out.json format=geojson precision=0.0001`,
  { 'in.json': slim });
const simple = JSON.parse(msOut['out.json']);
const simpleGeom = new Map(simple.features.map(f => [f.properties.r, f.geometry]));

// make sure every polygon is wound the way d3 expects (area < half the sphere)
function fixWinding(g) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  for (const poly of polys) {
    const a = geoArea({ type: 'Polygon', coordinates: [poly[0]] });
    if (a > 2 * Math.PI) poly.forEach(r => r.reverse());
  }
  return g;
}

// ---- base row table ----
// R[i] = [polity, from, to, areaKm2, groupPolity or -1, labelLon, labelLat]
const rowOf = new Map(); const R = []; const BB = [];   // BB[i] = lon/lat box of row i, for "who ruled here"
for (const i of base) {
  const p = feats[i].properties;
  const g = simpleGeom.get(i);
  if (!g) continue;
  fixWinding(g);
  // group it is drawn as part of: the largest POLITY-type group that lists it
  let parent = -1, best = -1;
  for (const m of (p.MemberOf || '').split(';').map(s => s.trim()).filter(Boolean)) {
    const gr = groupAt(m, p.FromYear);
    if (gr && gr.Type === 'POLITY' && gr.Area > best) { best = gr.Area; parent = pIndex.get(m); }
  }
  // label point: pole of inaccessibility of the biggest piece
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  let big = polys[0], bigA = -1;
  for (const poly of polys) { const a = geoArea({ type: 'Polygon', coordinates: [poly[0]] }); if (a > bigA) { bigA = a; big = poly; } }
  const lp = polylabel(big, 0.05);
  let bx0 = 180, by0 = 90, bx1 = -180, by1 = -90;
  for (const poly of polys) for (const [x, y] of poly[0]) { bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y); }
  BB.push([Math.floor(bx0 * 10) / 10, Math.floor(by0 * 10) / 10, Math.ceil(bx1 * 10) / 10, Math.ceil(by1 * 10) / 10]);
  rowOf.set(i, R.length);
  R.push([pIndex.get(p.Name), p.FromYear, p.ToYear, Math.round(p.Area), parent, +lp[0].toFixed(2), +lp[1].toFixed(2)]);
}

// group rows (for area charts and "who ruled here"): G[j] = [polity, from, to, areaKm2]
const G = groups.map(i => { const p = feats[i].properties; return [pIndex.get(p.Name), p.FromYear, p.ToYear, Math.round(p.Area)]; });

// ---- chunks: one TopoJSON-like file per era ----
let total = 0;
for (let e = 0; e < ERAS.length; e++) {
  const [a, b] = ERAS[e];
  const ids = base.filter(i => rowOf.has(i) && feats[i].properties.FromYear <= b && feats[i].properties.ToYear >= a);
  const fcE = { type: 'FeatureCollection', features: ids.map(i => ({ type: 'Feature', properties: { r: rowOf.get(i) }, geometry: simpleGeom.get(i) })) };
  const out = await mapshaper.applyCommands(`-i e.json -o e.topo.json format=topojson quantization=${QUANT}`, { 'e.json': fcE });
  const topo = JSON.parse(out['e.topo.json']);
  const file = { era: [a, b], t: topo.transform, a: topo.arcs, f: [] };
  const deltas = ring => { const o = []; let prev = 0; for (const x of ring) { o.push(x - prev); prev = x; } return o; };
  for (const o of Object.values(topo.objects)[0].geometries) {
    if (!o.arcs) continue;
    const polys = o.type === 'Polygon' ? [o.arcs] : o.arcs;
    file.f.push([o.properties.r, polys.map(poly => poly.map(deltas))]);
  }
  const name = `era-${e}.json`;
  const s = JSON.stringify(file);
  fs.writeFileSync(path.join(outDir, name), s);
  total += s.length;
  console.log(name, a, b, ids.length, 'rows', (s.length / 1024).toFixed(0), 'KB');
}

// ---- land for the background ----
const landSrc = JSON.parse(fs.readFileSync(require.resolve('world-atlas/land-50m.json'), 'utf8'));
const landOut = await mapshaper.applyCommands('-i l.json -simplify 30% keep-shapes -o l2.json format=topojson quantization=40000',
  { 'l.json': landSrc });
const lt = JSON.parse(landOut['l2.json']);
const land = { t: lt.transform, a: lt.arcs, f: [] };
for (const o of Object.values(lt.objects)[0].geometries) {
  const polys = o.type === 'Polygon' ? [o.arcs] : o.type === 'MultiPolygon' ? o.arcs : [];
  if (polys.length) land.f.push([0, polys]);
}
fs.writeFileSync(path.join(outDir, 'land.json'), JSON.stringify(land));

// ---- metadata ----
const meta = { source: 'Cliopatria (Seshat Global History Databank), CC BY 4.0', eras: ERAS, P, R, G };
const ms = JSON.stringify(meta);
fs.writeFileSync(path.join(outDir, 'meta.json'), ms);
fs.writeFileSync(path.join(outDir, 'bbox.json'), JSON.stringify(BB));
console.log('meta', (ms.length / 1024).toFixed(0), 'KB; chunks total', (total / 1024).toFixed(0), 'KB');
