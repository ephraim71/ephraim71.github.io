// Builds the two base-map layers for the migration map:
//   ../data/land.json   present-day land (Natural Earth 1:50m land, via world-atlas 2.0.2)
//   ../data/shelf.json  land + sea floor shallower than 200 m today
//                   (complement of Natural Earth 1:10m bathymetry K_200, i.e. the -200 m polygons)
// Usage: npm ci && node build-base.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import mapshaper from 'mapshaper';
import { presimplify, simplify, quantile, filter, filterAttachedWeight, sphericalTriangleArea, sphericalRingArea } from 'topojson-simplify';
import { quantize } from 'topojson-client';

const R_KM = 6371;
const LAND_MIN_RING_SR = 40 / (R_KM * R_KM);  // rings smaller than ~40 km2 are dropped
const LAND_KEEP = 0.3;                        // quantile(t, p) keeps roughly a fraction p of vertices

const require = createRequire(import.meta.url);
const here = path.dirname(new URL(import.meta.url).pathname);
const srcDir = path.join(here, 'src');
const outDir = path.join(here, '..', 'data');
fs.mkdirSync(srcDir, { recursive: true });
fs.mkdirSync(outDir, { recursive: true });

// ---- source: Natural Earth bathymetry, pinned to a commit of nvkelso/natural-earth-vector ----
const NE_COMMIT = 'ca96624a56bd078437bca8184e78163e5039ad19';
const K200_URL = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${NE_COMMIT}/geojson/ne_10m_bathymetry_K_200.geojson`;
const K200_SHA256 = '5c6c182da8608153ea2dce22dfb32c987e5390e0bd4a122266143ba181a7b636';
const k200File = path.join(srcDir, 'ne_10m_bathymetry_K_200.geojson');
if (!fs.existsSync(k200File)) {
  console.log('downloading', K200_URL);
  const res = await fetch(K200_URL);
  if (!res.ok) throw new Error(`download failed: ${res.status}`);
  fs.writeFileSync(k200File, Buffer.from(await res.arrayBuffer()));
}
const k200Text = fs.readFileSync(k200File, 'utf8');
const sha = crypto.createHash('sha256').update(k200Text).digest('hex');
if (sha !== K200_SHA256) throw new Error(`sha256 mismatch for ${k200File}: ${sha}`);

const report = (file) => {
  const buf = fs.readFileSync(file);
  console.log(path.basename(file), (buf.length / 1024).toFixed(1), 'KB raw,',
    (zlib.gzipSync(buf, { level: 9 }).length / 1024).toFixed(1), 'KB gzip');
};

// ---- 1. land: Natural Earth 1:50m land from world-atlas, simplified on the sphere ----
// topojson-simplify (spherical areas) keeps world-atlas's antimeridian handling intact; a planar
// simplifier flips rings that cross +-180 (e.g. Wrangel Island) into whole-globe polygons in d3.
{
  const topo = JSON.parse(fs.readFileSync(require.resolve('world-atlas/land-50m.json'), 'utf8'));
  // decode the delta-encoded, quantized arcs to plain lon/lat so they can be re-quantized below
  const [kx, ky] = topo.transform.scale, [dx, dy] = topo.transform.translate;
  topo.arcs = topo.arcs.map((arc) => { let x = 0, y = 0; return arc.map(([px, py]) => [(x += px) * kx + dx, (y += py) * ky + dy]); });
  delete topo.transform;
  let t = presimplify(topo, sphericalTriangleArea);
  t = filter(t, filterAttachedWeight(t, LAND_MIN_RING_SR, sphericalRingArea)); // drop islets < ~40 km2
  t = simplify(t, quantile(t, LAND_KEEP));
  t = quantize(t, 40000);
  fs.writeFileSync(path.join(outDir, 'land.json'), JSON.stringify(t));
  report(path.join(outDir, 'land.json'));
}

// ---- 2. shelf: everything that is NOT sea floor deeper than 200 m ----
// The K_200 polygons are the sea floor deeper than 200 m (verified in check.mjs: mid-ocean points
// fall inside them, shelf seas and land do not). The layer is cut into tiles whose edges stop a hair
// (~0.0002 deg) short of each other and of +-180 (seams at lat 0 and lon -90, 0, +-180), which would
// leave hairline strips in the complement. So snap any coordinate within SNAP degrees of a whole
// degree onto it (moves points by < 50 m), then dissolve the tiles before taking the complement.
const k200 = JSON.parse(k200Text);
const SNAP = 5e-4;
const snap1 = (v) => { const r = Math.round(v); return Math.abs(v - r) < SNAP ? r : v; };
const snap = (c) => {
  if (typeof c[0] === 'number') { c[0] = snap1(c[0]); c[1] = snap1(c[1]); return; }
  c.forEach(snap);
};
for (const f of k200.features) { snap(f.geometry.coordinates); delete f.bbox; }

const shelfOut = await mapshaper.applyCommands(
  '-i deep.json name=deep ' +
  '-dissolve2 target=deep ' +                     // merge the tiles
  '-rectangle bbox=-180,-90,180,90 name=shelf ' +
  '-erase target=shelf deep ' +                 // world minus deep sea = land + shallow sea (+ lakes)
  '-dissolve2 target=shelf ' +
  '-filter-slivers target=shelf min-area=50km2 ' +
  '-filter-islands target=shelf min-area=300km2 ' + // drop tiny seamount/islet rings
  '-simplify target=shelf 8% keep-shapes ' +
  '-filter-fields target=shelf ' +
  '-o target=shelf out.json format=topojson quantization=20000',
  { 'deep.json': JSON.stringify(k200) });
fs.writeFileSync(path.join(outDir, 'shelf.json'), shelfOut['out.json']);
report(path.join(outDir, 'shelf.json'));
