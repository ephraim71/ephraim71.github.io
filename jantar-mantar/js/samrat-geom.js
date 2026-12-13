// Geometry of the Vrihat (great) Samrat Yantra, in metres, scene frame x = east, y = up, z = south.
// Main figures from the ICOMOS evaluation of the World Heritage nomination (2010):
// hypotenuse 50.1 m, quadrant radius 15.15 m. Scale width about 9 ft (2.75 m) per B. Perlus.
import { D, LAT } from './astro.js';

const PHI = LAT * D, sP = Math.sin(PHI), cP = Math.cos(PHI);
export const HYP = 50.1;          // length of the sloping edge
export const R = 15.15;           // radius of each quadrant scale
export const W = 2.75;            // width of the marble scale band
export const T = 1.8;             // half the thickness of the gnomon wall
export const HG = HYP * sP;       // rise of the edge
export const BASE = HYP * cP;     // horizontal run of the edge
export const ZS = BASE / 2, ZN = -BASE / 2;   // south and north ends of the edge
export const SC = 30.25;          // distance up the edge to the quadrants' centre
export const P = [0, sP, -cP];    // polar axis (up and north)
export const Q = [0, -cP, -sP];   // in the equator's plane, pointing down from the edge (the noon shadow)
export const E = [1, 0, 0];

const add = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
export const axisPt = s => add([0, 0, ZS], P, s);

// Point on a quadrant. side +1 = east quadrant (afternoon), -1 = west (morning).
// th = angle from the bottom of the scale (0 = noon, 90 deg = 6 o'clock), a = offset across the band, r = radius.
export function quadPoint(side, th, a = 0, r = R) {
  let p = add(axisPt(SC), E, side * T);
  p = add(p, P, a);
  p = add(p, Q, r * Math.cos(th));
  return add(p, E, side * r * Math.sin(th));
}
// Centre of the quadrant arcs (on the top edge of the wall facing that quadrant).
export const quadCentre = side => add(axisPt(SC), E, side * T);

// Where the shadow of the edge falls for a sun at hour angle H (radians, + = west/afternoon).
// Returns null when the shadow is off the scale (sun north of the east-west line, |H| > 90 deg).
export function shadowOnScale(H) {
  const th = Math.abs(H);
  if (th > Math.PI / 2) return null;
  return { side: H >= 0 ? 1 : -1, th };
}
