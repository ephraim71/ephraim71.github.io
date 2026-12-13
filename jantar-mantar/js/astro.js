// Sun position and sky geometry for Jantar Mantar, Jaipur.
//
// Sun: the low-precision solar coordinates from Jean Meeus, "Astronomical
// Algorithms" (2nd ed., ch. 25), the same equations NOAA's solar calculator uses.
// Accurate to about 0.01 degrees, or a few seconds of time, for centuries around today.
//
// Scene frame used everywhere on the site: x = east, y = up, z = south (north is -z).

export const D = Math.PI / 180;
export const LAT = 26.9247;            // degrees north
export const LON = 75.8245;            // degrees east
export const IST_MERIDIAN = 82.5;      // degrees east; IST = UTC + 5:30
export const IST_OFFSET_MIN = 330;
// Earth's axial tilt in 1734, when the Jaipur instruments were being built
// (IAU 2006 expression). Used to set the stone geometry of the Rashivalayas.
export const EPS_1734 = obliquity(julianDay(Date.UTC(1734, 0, 1)));

const PHI = LAT * D, sP = Math.sin(PHI), cP = Math.cos(PHI);
const norm360 = x => ((x % 360) + 360) % 360;

export function julianDay(ms) { return ms / 864e5 + 2440587.5; }

// Mean obliquity of the ecliptic in degrees (IAU 2006, first terms).
export function obliquity(jd) {
  const t = (jd - 2451545) / 36525;
  return 23.439279444 - 0.013010214 * t - 5.086e-8 * t * t;
}

// Local apparent sidereal time at Jaipur, in degrees.
export function localSiderealDeg(ms) {
  const jd = julianDay(ms), t = (jd - 2451545) / 36525;
  const gmst = 280.46061837 + 360.98564736629 * (jd - 2451545) + t * t * (0.000387933 - t / 38710000);
  // equation of the equinoxes (nutation in right ascension), small
  const om = (125.04452 - 1934.136261 * t) * D, L = (280.4665 + 36000.7698 * t) * D;
  const dpsi = (-17.2 * Math.sin(om) - 1.32 * Math.sin(2 * L)) / 3600;
  const eps = obliquity(jd);
  return norm360(gmst + dpsi * Math.cos(eps * D) + LON);
}

// Apparent position of the sun at time ms (Unix milliseconds, UTC).
export function sun(ms) {
  const jd = julianDay(ms), t = (jd - 2451545) / 36525;
  const L0 = norm360(280.46646 + t * (36000.76983 + t * 0.0003032));
  const M = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const C = Math.sin(M * D) * (1.914602 - t * (0.004817 + 0.000014 * t))
          + Math.sin(2 * M * D) * (0.019993 - 0.000101 * t)
          + Math.sin(3 * M * D) * 0.000289;
  const om = 125.04 - 1934.136 * t;
  const lam = norm360(L0 + C - 0.00569 - 0.00478 * Math.sin(om * D));   // apparent longitude
  const eps = obliquity(jd) + 0.00256 * Math.cos(om * D);               // apparent obliquity
  const ra = norm360(Math.atan2(Math.cos(eps * D) * Math.sin(lam * D), Math.cos(lam * D)) / D);
  const dec = Math.asin(Math.sin(eps * D) * Math.sin(lam * D));
  const lst = localSiderealDeg(ms);
  let H = norm360(lst - ra); if (H > 180) H -= 360;                      // hour angle, degrees, + = west
  const solarMin = norm360(H + 180) * 4;                                 // local apparent solar time, minutes
  const meanMin = norm360((ms / 6e4) / 4 + LON) * 4;                     // local mean time, minutes
  let eot = solarMin - meanMin; if (eot > 720) eot -= 1440; if (eot < -720) eot += 1440;
  return { lam, ra, dec, H: H * D, eps, lst, solarMin, eot };
}

// Unit vector in the scene frame for a body at declination dec and hour angle H (radians).
export function skyVec(dec, H) {
  return [
    -Math.cos(dec) * Math.sin(H),
    Math.cos(dec) * Math.cos(H) * cP + Math.sin(dec) * sP,
    Math.cos(dec) * Math.cos(H) * sP - Math.sin(dec) * cP,
  ];
}

export function altAz(v) {
  const alt = Math.asin(Math.max(-1, Math.min(1, v[1]))) / D;
  const az = norm360(Math.atan2(v[0], -v[2]) / D);   // from north, through east
  return { alt, az };
}

// Right ascension (degrees) of the ecliptic point at longitude lamDeg.
export function eclipticRA(lamDeg, epsDeg) {
  return norm360(Math.atan2(Math.cos(epsDeg * D) * Math.sin(lamDeg * D), Math.cos(lamDeg * D)) / D);
}

// Direction of the north ecliptic pole when the local sidereal time is lstDeg.
export function eclipticPoleVec(lstDeg, epsDeg) {
  return skyVec((90 - epsDeg) * D, (lstDeg - 270) * D);
}

// Next time (ms) after fromMs when the local sidereal time equals lstDeg.
export function nextSiderealTime(lstDeg, fromMs) {
  const now = localSiderealDeg(fromMs);
  const dDeg = norm360(lstDeg - now);
  return fromMs + dDeg / 360.98564736629 * 864e5;
}

// ---- time helpers (IST) ----
export const pad = n => String(n).padStart(2, '0');
export function istNow() {
  const n = new Date(Date.now() + IST_OFFSET_MIN * 6e4);
  return { date: n.toISOString().slice(0, 10), min: n.getUTCHours() * 60 + n.getUTCMinutes() + n.getUTCSeconds() / 60 + n.getUTCMilliseconds() / 6e4 };
}
export function istToMs(dateStr, min) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d) + (min - IST_OFFSET_MIN) * 6e4;
}
export function msToIst(ms) {
  const n = new Date(ms + IST_OFFSET_MIN * 6e4);
  return { date: n.toISOString().slice(0, 10), min: n.getUTCHours() * 60 + n.getUTCMinutes() + n.getUTCSeconds() / 60 };
}
export function fmtClock(min, sec = true) {
  min = norm360(min / 4) * 4;
  const t = Math.floor(min * 60 + 1e-6), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
  return `${h % 12 || 12}:${pad(m)}${sec ? ':' + pad(s) : ''} ${h < 12 ? 'am' : 'pm'}`;
}
export function fmtDur(min) {
  const a = Math.abs(min), m = Math.floor(a), s = Math.round((a - m) * 60);
  return s === 60 ? `${m + 1} min` : `${m} min ${pad(s)} s`;
}
export function fmtDeg(x) {
  const a = Math.abs(x), d = Math.floor(a), m = Math.round((a - d) * 60);
  return m === 60 ? `${d + 1}°` : `${d}° ${pad(m)}′`;
}

export const SIGNS = [
  ['Aries', 'Mesha'], ['Taurus', 'Vrishabha'], ['Gemini', 'Mithuna'], ['Cancer', 'Karka'],
  ['Leo', 'Simha'], ['Virgo', 'Kanya'], ['Libra', 'Tula'], ['Scorpio', 'Vrishchika'],
  ['Sagittarius', 'Dhanu'], ['Capricorn', 'Makara'], ['Aquarius', 'Kumbha'], ['Pisces', 'Meena'],
];
export const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const compass = az => COMPASS[Math.round(az / 22.5) % 16];
