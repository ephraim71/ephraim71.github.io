// Geometry of the twelve Rashivalaya Yantras, in metres, scene frame x = east, y = up, z = south.
//
// Each instrument is a small Samrat Yantra whose edge points at the pole of the ecliptic, and whose
// quadrants lie in the ecliptic's plane, at one moment: when the first point of its sign crosses the
// meridian. The angles here are computed from that rule (latitude 26.9247 N, Earth's tilt in 1734).
// Gnomon heights (4.2 to 6.2 m) and quadrant radii (1.24 to 1.68 m) are the ranges given in the ICOMOS
// evaluation of the World Heritage nomination; which instrument has which size is not published there,
// so this model scales them with the gnomon angle. The ground layout is schematic.
import { D, EPS_1734, SIGNS, eclipticRA, eclipticPoleVec, skyVec, altAz } from './astro.js';

const add = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
const norm360 = x => ((x % 360) + 360) % 360;
export { add, dot, cross, unit, norm360 };

export const T = 0.3;          // half thickness of each gnomon wall
const LMAX = 9;                // longest sloping edge used in the model

export function buildInstrument(k, eps = EPS_1734) {
  const lam0 = 30 * k;
  const lst = eclipticRA(lam0, eps);                 // sidereal time when the sign's first point culminates
  const P = eclipticPoleVec(lst, eps);               // edge direction: the ecliptic pole at that moment
  const { alt, az } = altAz(P);
  const S = unit(cross(P, [0, 1, 0]));               // horizontal, square to the wall (the "east" side for a Samrat)
  const Q = cross(P, S);                             // in the quadrants' plane, pointing down from the edge
  const f = (alt - 3.45) / (50.4 - 3.45);
  const Htop = 4.2 + 2.0 * f;                        // height of the top of the edge
  const r = 1.24 + 0.44 * f;                         // quadrant radius
  const sa = Math.sin(alt * D);
  const hLow = Math.max(0.9, Htop - LMAX * sa);
  const L = (Htop - hLow) / sa;
  // Ecliptic frame at the moment of alignment: X toward the vernal point, Y 90 deg further along the ecliptic.
  const X = skyVec(0, lst * D);
  const Y = cross(P, X);
  return { k, sign: SIGNS[k], lam0, lst, P, S, Q, alt, az, Htop, hLow, L, r, X, Y };
}

// Layout: two rows of six in front of a southern wall, in zodiac order (schematic).
export function placeInstruments(list) {
  list.forEach((ins, i) => {
    const row = i < 6 ? 0 : 1, col = row === 0 ? i : 11 - i;
    ins.site = [(col - 2.5) * 10, 0, row === 0 ? -7 : 7];
    // put the middle of the edge over the site point
    const h = unit([ins.P[0], 0, ins.P[2]]);
    const half = ins.L * Math.cos(ins.alt * D) / 2;
    ins.A = add(add(ins.site, h, -half), [0, ins.hLow, 0]);   // low end of the edge
    ins.B = add(ins.A, ins.P, ins.L);                           // high end
    ins.C = add(ins.A, ins.P, ins.L / 2);                       // quadrant centre on the edge
    ins.h = h;
  });
  return list;
}

// Point on a quadrant: side +1 or -1, th from the bottom of the scale, a along the edge, radius rr.
export function quadPoint(ins, side, th, a = 0, rr = ins.r) {
  let p = add(ins.C, ins.S, side * T);
  p = add(p, ins.P, a);
  p = add(p, ins.Q, rr * Math.cos(th));
  return add(p, ins.S, side * rr * Math.sin(th));
}

// Ecliptic longitude that the scale shows at (side, th): the longitude of the sun that would put
// the shadow there at the instrument's moment.
export function scaleLongitude(ins, side, th) {
  // sun direction in the quadrant plane is opposite the shadow direction
  const u = add([0, 0, 0], ins.Q, -Math.cos(th));
  const v = add(u, ins.S, -side * Math.sin(th));
  return norm360(Math.atan2(dot(v, ins.Y), dot(v, ins.X)) / D);
}

// Where the edge's shadow lands for a sun in direction s (unit vector), or null if off the scale.
export function shadowOn(ins, s) {
  const sp = add(s, ins.P, -dot(s, ins.P));        // sun projected into the quadrants' plane
  const len = Math.hypot(sp[0], sp[1], sp[2]);
  if (len < 1e-6) return null;
  const d = [-sp[0] / len, -sp[1] / len, -sp[2] / len];   // shadow direction
  const c = dot(d, ins.Q), sd = dot(d, ins.S);
  if (c < 0) return null;                          // shadow points up, away from the scale
  return { side: sd >= 0 ? 1 : -1, th: Math.acos(Math.min(1, c)) };
}

export function instruments() {
  return placeInstruments(SIGNS.map((_, k) => buildInstrument(k)));
}
