import { THREE, V, vec, $, COLORS, createStage, label, relabel, mesh, triGeometry, lineSegments, compassLetters, TimeControl, failStatus } from './common.js';
import { D, sun, skyVec, altAz, istToMs, fmtClock, fmtDur, compass, SIGNS, IST_MERIDIAN, LON } from './astro.js';

const statusEl = $('status');
try {
  // Bowl diameter 5.4 m (ICOMOS evaluation); rim 17.5 ft per jantarmantar.org.
  const R = 2.7, RIM = 0.6, GAP = 0.32, SEC = 15 * D;
  const BOWLS = [{ name: 'A', side: 'west', c: V(-3.8, RIM, 0) }, { name: 'B', side: 'east', c: V(3.8, RIM, 0) }];
  const stage = $('stage');
  const HOME = { pos: V(0, 9.5, 11.5), tgt: V(0, -0.3, 0) };
  const S = createStage(stage, { camPos: HOME.pos, target: HOME.tgt, shadowExtent: 9, near: 0.05, minDist: 0.6, maxDist: 60 });
  const { scene } = S;
  S.sunL.target.position.set(0, 0, 0);

  const horVec = (alt, az) => V(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt));
  const sky = (dec, H) => vec(skyVec(dec, H));
  // which bowl has marble at bowl-direction d (d points from the centre into the bowl)
  const owner = d => { const p = ((Math.atan2(d.z, -d.x)) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI); return Math.floor(p / SEC) % 2; };

  const mStone = new THREE.MeshStandardMaterial({ color: COLORS.stone, roughness: 0.95, side: THREE.DoubleSide });
  const mMarble = new THREE.MeshStandardMaterial({ color: COLORS.marble, roughness: 0.6, side: THREE.BackSide });
  const mWalk = new THREE.MeshStandardMaterial({ color: 0xb08458, roughness: 1, side: THREE.BackSide });
  const mWall = new THREE.MeshStandardMaterial({ color: COLORS.wall, roughness: 1, side: THREE.DoubleSide });
  const mMetal = new THREE.MeshStandardMaterial({ color: COLORS.metal, roughness: 0.5, metalness: 0.6 });

  // ground with two round holes
  const gS = new THREE.Shape(); gS.moveTo(-60, -60); gS.lineTo(60, -60); gS.lineTo(60, 60); gS.lineTo(-60, 60); gS.lineTo(-60, -60);
  BOWLS.forEach(b => { const h = new THREE.Path(); h.absarc(b.c.x, -b.c.z, R + 0.35, 0, Math.PI * 2, true); gS.holes.push(h); });
  const ground = mesh(new THREE.ShapeGeometry(gS, 64), new THREE.MeshStandardMaterial({ color: COLORS.ground, roughness: 1 }), { cast: false });
  ground.rotation.x = -Math.PI / 2; scene.add(ground);

  // coordinate grids, drawn only on each bowl's own marble
  function lineSet(bi, curves, color) {
    const pairs = [], c = BOWLS[bi].c, r = R - 0.008;
    for (const pts of curves) for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1]; if (!a || !b) continue;
      if (owner(a) !== bi || owner(b) !== bi) continue;
      pairs.push(c.clone().addScaledVector(a, r), c.clone().addScaledVector(b, r));
    }
    return lineSegments(pairs, color);
  }
  const flip = v => v.y > 0.001 ? v.clone().negate() : null;
  const horC = [], eqC = [];
  for (let a = 10; a <= 80; a += 10) { const pts = []; for (let z = 0; z <= 360; z += 1.5) pts.push(flip(horVec(a * D, z * D))); horC.push(pts); }
  for (let z = 0; z < 360; z += 15) { const pts = []; for (let a = 0.5; a <= 86; a += 1) pts.push(flip(horVec(a * D, z * D))); horC.push(pts); }
  for (const d of [-23.44, 0, 23.44]) { const pts = []; for (let H = -180; H <= 180; H += 1) pts.push(flip(sky(d * D, H * D))); eqC.push(pts); }
  for (let H = -180; H < 180; H += 15) { const pts = []; for (let d = -23.44; d <= 23.44; d += 0.5) pts.push(flip(sky(d * D, H * D))); eqC.push(pts); }
  const gridH = new THREE.Group(), gridE = new THREE.Group();

  BOWLS.forEach((b, bi) => {
    const c = b.c;
    for (let k = 0; k < 24; k++) {
      const mine = k % 2 === bi, rad = mine ? R : R + GAP;
      const m = mesh(new THREE.SphereGeometry(rad, 12, 24, k * SEC, SEC, Math.PI / 2, Math.PI / 2), mine ? mMarble : mWalk, { cast: false });
      m.position.copy(c); scene.add(m);
      // step wall where a marble slice meets a walkway
      const tri = [], ph = k * SEC;
      const Pt = (r, t) => V(-r * Math.cos(ph) * Math.sin(t), r * Math.cos(t), r * Math.sin(ph) * Math.sin(t)).add(c);
      for (let i = 0; i < 24; i++) {
        const t1 = Math.PI / 2 + i / 24 * Math.PI / 2, t2 = Math.PI / 2 + (i + 1) / 24 * Math.PI / 2;
        const a = Pt(R, t1), bb = Pt(R, t2), cc = Pt(R + GAP, t2), dd = Pt(R + GAP, t1);
        tri.push(a, bb, cc, a, cc, dd);
      }
      scene.add(mesh(triGeometry(tri), mWall, { cast: false }));
    }
    const out = mesh(new THREE.CylinderGeometry(R + 0.35, R + 0.35, RIM, 64, 1, true), mStone); out.position.set(c.x, RIM / 2, c.z); scene.add(out);
    const top = mesh(new THREE.RingGeometry(R - 0.02, R + 0.35, 64), mStone); top.rotation.x = -Math.PI / 2; top.position.set(c.x, RIM, c.z); scene.add(top);
    for (const ang of [0, Math.PI / 2]) {
      const w = mesh(new THREE.CylinderGeometry(0.006, 0.006, 2 * R, 4), mMetal, { receive: false }); w.rotation.z = Math.PI / 2; w.rotation.y = ang; w.position.copy(c); scene.add(w);
    }
    const ring = mesh(new THREE.TorusGeometry(0.07, 0.022, 8, 24), mMetal, { receive: false }); ring.rotation.x = Math.PI / 2; ring.position.copy(c); scene.add(ring);
    gridH.add(lineSet(bi, horC, 0x7a4a24)); gridE.add(lineSet(bi, eqC, COLORS.blue));
    const s = label('Bowl ' + b.name, 0.6); s.position.set(c.x, RIM + 0.9, c.z + R + 0.9); scene.add(s);
  });
  scene.add(gridH, gridE);
  compassLetters(scene, 11, 0.9, 0.6);
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(0.9, 20, 14), new THREE.MeshBasicMaterial({ color: COLORS.sunDisc })); scene.add(sunMesh);
  const mk = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.21, 32), new THREE.MeshBasicMaterial({ color: COLORS.blue, side: THREE.DoubleSide })); scene.add(mk);
  const labels = {};

  const tc = new TimeControl();
  let lastDot = null;
  function update() {
    const s = sun(istToMs(tc.date, tc.min)), v = sky(s.dec, s.H), { alt, az } = altAz([v.x, v.y, v.z]);
    S.setSun(v, alt);
    sunMesh.position.copy(v).multiplyScalar(45); sunMesh.visible = alt > -2;
    if (alt > 0) {
      const d = v.clone().negate(), bi = owner(d), b = BOWLS[bi], p = b.c.clone().addScaledVector(d, R - 0.02);
      mk.position.copy(p); mk.lookAt(b.c); mk.visible = true; lastDot = { bi, p };
      const lab = relabel(labels, 'mk', `Bowl ${b.name}, ${fmtClock(s.solarMin, false)}`, 0.42, '#fff', 'rgba(29,79,216,.95)', scene);
      lab.position.copy(b.c).addScaledVector(d, R * 0.55).add(V(0, 0.35, 0)); lab.visible = true;
      $('rBowl').textContent = 'Bowl ' + b.name; $('rBowlK').textContent = `the ${b.side} bowl, on its marble`;
      $('rLat').textContent = fmtClock(s.solarMin);
      let diff = tc.min - s.solarMin; if (diff > 720) diff -= 1440; if (diff < -720) diff += 1440;
      $('rDiff').textContent = `Your watch says ${fmtClock(tc.min, false)} IST. The bowl is ${fmtDur(diff)} ${diff >= 0 ? 'behind' : 'ahead'}: ${fmtDur((IST_MERIDIAN - LON) * 4)} because Jaipur is west of 82.5°E, ${s.eot >= 0 ? 'minus' : 'plus'} ${fmtDur(s.eot)} for the equation of time.`;
    } else {
      mk.visible = false; if (labels.mk) labels.mk.visible = false; lastDot = null;
      $('rBowl').textContent = '–'; $('rBowlK').textContent = 'no sun, no dot'; $('rLat').textContent = '–'; $('rDiff').textContent = '';
    }
    $('rAlt').textContent = alt.toFixed(1) + '°';
    $('rAz').textContent = `${az.toFixed(0)}° ${compass(az)}`;
    $('rDec').textContent = `${Math.abs(s.dec / D).toFixed(1)}° ${s.dec >= 0 ? 'N' : 'S'}`;
    $('rSign').textContent = SIGNS[Math.floor(s.lam / 30) % 12].join(', ');
    statusEl.textContent = alt > 0 ? (tc.live && !tc.playing ? `Live: the sun is ${compass(az)}, so the dot sits on the opposite side of bowl ${BOWLS[lastDot.bi].name}.` : '')
      : 'The sun is below the horizon. At night the ring is used as a sight for stars. Drag the time slider or press Play the day.';
  }

  const vB = ['vOver', 'vInto', 'vTop'].map($);
  const press = b => vB.forEach(x => x.setAttribute('aria-pressed', x === b));
  $('vOver').onclick = e => { press(e.currentTarget); S.flyTo(HOME.pos, HOME.tgt); };
  $('vTop').onclick = e => { press(e.currentTarget); S.flyTo(V(0, 15, 0.05), V(0, 0, 0)); };
  $('vInto').onclick = e => {
    if (!lastDot) { statusEl.textContent = 'No shadow dot right now. Pick a daytime hour first.'; return; }
    press(e.currentTarget);
    const c = BOWLS[lastDot.bi].c, h = lastDot.p.clone().sub(c); h.y = 0;
    const back = h.lengthSq() > 1e-4 ? h.normalize().multiplyScalar(-R * 1.1) : V(0, 0, R * 1.1);
    S.flyTo(c.clone().add(back).add(V(0, 2.4, 0)), lastDot.p);
  };
  const tog = (id, g) => { const b = $(id); b.onclick = () => { g.visible = !g.visible; b.setAttribute('aria-pressed', g.visible); }; };
  tog('gH', gridH); tog('gE', gridE);

  S.run(dt => { if (tc.tick(dt)) update(); });
} catch (err) { failStatus(statusEl, err); console.error(err); }
