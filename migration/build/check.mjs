// Sanity checks for ../data/land.json and ../data/shelf.json using d3-geo + topojson-client.
// Usage: node check.mjs [svgOut]
import fs from 'node:fs';
import { feature } from 'topojson-client';
import { geoContains, geoArea, geoPath, geoEqualEarth, geoGraticule10 } from 'd3-geo';

const load = (f) => {
  const topo = JSON.parse(fs.readFileSync(new URL(`../data/${f}.json`, import.meta.url)));
  const name = Object.keys(topo.objects)[0];
  return { name, fc: feature(topo, topo.objects[name]) };
};
const land = load('land'), shelf = load('shelf');
const sr = (fc) => fc.features.reduce((s, f) => s + geoArea(f), 0);
const pct = (x) => (100 * x / (4 * Math.PI)).toFixed(1) + '% of globe';
console.log(`land: object "${land.name}", ${land.fc.features.length} feature(s), area ${pct(sr(land.fc))}`);
console.log(`shelf: object "${shelf.name}", ${shelf.fc.features.length} feature(s), area ${pct(sr(shelf.fc))}`);

const inside = (fc, p) => fc.features.some((f) => geoContains(f, p));
const tests = [
  ['Doggerland', [3, 54.5], true],
  ['Bering Strait', [-168.5, 65.5], true],
  ['Sunda (Borneo-Sumatra)', [106, 0], true],
  ['Torres Strait', [142.5, -10], true],
  ['Persian Gulf', [51, 27], true],
  ['Yellow Sea', [123, 36], true],
  ['Mid-Atlantic (deep)', [-30, 0], false],
  ['Central Pacific (deep)', [-150, 0], false],
  ['Interior Australia', [134, -25], true],
  ['Antarctica interior', [0, -85], true],
];
let ok = true;
for (const [name, p, want] of tests) {
  const s = inside(shelf.fc, p), l = inside(land.fc, p);
  const pass = s === want;
  ok &&= pass;
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name} [${p}] shelf=${s} land=${l}`);
}
// What the source polygons mean: K_200 polygons must contain the deep points and none of the shelf points.
const k200 = JSON.parse(fs.readFileSync(new URL('src/ne_10m_bathymetry_K_200.geojson', import.meta.url)));
const inK = (p) => k200.features.some((f) => geoContains(f, p));
console.log(`source K_200: ${k200.features.length} polygons, area ${pct(sr(k200))}`);
for (const [name, p, want] of tests) {
  const k = inK(p), pass = k === !want;
  ok &&= pass;
  console.log(`${pass ? 'PASS' : 'FAIL'} source K_200 contains ${name}: ${k}`);
}
if (process.argv[2]) {
  const W = 1600, H = 820;
  const proj = geoEqualEarth().fitSize([W, H], { type: 'Sphere' });
  const path = geoPath(proj);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
<path d="${path({ type: 'Sphere' })}" fill="#1d3557"/>
<path d="${path(geoGraticule10())}" fill="none" stroke="#2b4c7e" stroke-width="0.5"/>
<path d="${shelf.fc.features.map(path).join('')}" fill="#9cc5d8"/>
<path d="${land.fc.features.map(path).join('')}" fill="#e9dcc0"/>
</svg>`;
  fs.writeFileSync(process.argv[2], svg);
}
process.exit(ok ? 0 : 1);
