import { THREE, V, vec, $, COLORS, createStage, label, relabel, mesh, triGeometry, lineSegments, compassLetters, TimeControl, failStatus } from './common.js';
import { D, LON, IST_MERIDIAN, sun, skyVec, altAz, istToMs, fmtClock, fmtDur, compass } from './astro.js';
import * as G from './samrat-geom.js';

const statusEl = $('status');
try {
  const GROUND = -0.8;
  const stage = $('stage');
  const S = createStage(stage, { camPos: V(40, 26, 46), target: V(0, 8, -4), shadowExtent: 50, minDist: 3, maxDist: 170 });
  const { scene } = S;
  const P = vec(G.P);

  const mStone = new THREE.MeshStandardMaterial({ color: COLORS.stone, roughness: 0.95, side: THREE.DoubleSide });
  const mMarble = new THREE.MeshStandardMaterial({ color: COLORS.marble, roughness: 0.65, side: THREE.DoubleSide });
  const ground = mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: COLORS.ground, roughness: 1 }), { cast: false });
  ground.rotation.x = -Math.PI / 2; ground.position.y = GROUND; scene.add(ground);

  // Gnomon: a right-triangle wall in the meridian, its top edge parallel to Earth's axis.
  const shape = new THREE.Shape([[G.ZS, GROUND], [G.ZS, 0], [G.ZN, G.HG], [G.ZN, GROUND]].map(([z, y]) => new THREE.Vector2(-z, y)));
  const gg = new THREE.ExtrudeGeometry(shape, { depth: 2 * G.T, bevelEnabled: false });
  gg.rotateY(Math.PI / 2); gg.translate(-G.T, 0, 0);
  scene.add(mesh(gg, mStone));
  // Steps up the edge, drawn as lines
  const steps = [];
  for (let s = 0.6; s < G.HYP - 0.5; s += 0.6) {
    const p = vec(G.axisPt(s)).add(V(0, 0.01, 0));
    steps.push(p.clone().add(V(-G.T * 0.7, 0, 0)), p.clone().add(V(G.T * 0.7, 0, 0)));
  }
  scene.add(lineSegments(steps, 0x9c7650));
  // Small pavilion on top
  const kiosk = mesh(new THREE.BoxGeometry(2 * G.T, 2.4, 2.6), mStone); kiosk.position.set(0, G.HG + 1.2, G.ZN + 1.4);
  const roof = mesh(new THREE.ConeGeometry(2.7, 1.8, 4), mStone); roof.rotation.y = Math.PI / 4; roof.position.set(0, G.HG + 3.3, G.ZN + 1.4);
  scene.add(kiosk, roof);

  // Quadrant scales
  const q = (side, th, a = 0, r = G.R) => vec(G.quadPoint(side, th, a, r));
  function quadrant(side) {
    const N = 90, W = G.W, scale = [], walls = [], ticks = [];
    const dn = p => V(p.x, GROUND, p.z);
    for (let i = 0; i < N; i++) {
      const t1 = i / N * Math.PI / 2, t2 = (i + 1) / N * Math.PI / 2;
      const a1 = q(side, t1, -W / 2), b1 = q(side, t1, W / 2), a2 = q(side, t2, -W / 2), b2 = q(side, t2, W / 2);
      scale.push(a1, b1, b2, a1, b2, a2);
      for (const [p1, p2] of [[a1, a2], [b1, b2]]) walls.push(p1, p2, dn(p2), p1, dn(p2), dn(p1));
    }
    const e1 = q(side, Math.PI / 2, -W / 2), e2 = q(side, Math.PI / 2, W / 2);
    walls.push(e1, e2, dn(e2), e1, dn(e2), dn(e1));
    scene.add(mesh(triGeometry(scale), mMarble, { cast: false }));
    scene.add(mesh(triGeometry(walls), mStone));
    // one tick per minute of time (0.25 degrees); longer every 5, 15 and 60 minutes
    for (let m = 0; m <= 360; m++) {
      const th = m * 0.25 * D, len = m % 60 === 0 ? 1 : m % 15 === 0 ? 0.42 : m % 5 === 0 ? 0.2 : 0.09, r = G.R - 0.02;
      const segs = len === 1 ? [[-W / 2, W / 2]] : [[-W / 2, -W / 2 + W * len], [W / 2 - W * len, W / 2]];
      for (const [a, b] of segs) ticks.push(q(side, th, a, r), q(side, th, b, r));
    }
    scene.add(lineSegments(ticks, COLORS.tick));
    for (let h = 0; h <= 6; h++) {
      const t = side > 0 ? (h === 0 ? '12' : h === 6 ? '6 pm' : String(h)) : (h === 0 ? '12' : h === 6 ? '6 am' : String(12 - h));
      const s = label(t, 1.3); s.position.copy(q(side, h * 15 * D, -W / 2 - 1.1, G.R - 0.6)); scene.add(s);
    }
  }
  quadrant(1); quadrant(-1);
  for (const [t, side] of [['East quadrant: afternoon', 1], ['West quadrant: morning', -1]]) {
    const s = label(t, 1.4); s.position.copy(q(side, Math.PI / 2, 0, G.R + 1)).add(V(0, 3, 0)); scene.add(s);
  }
  compassLetters(scene, 62, 3, 2);

  // Pole axis
  const axisGrp = new THREE.Group();
  const axL = new THREE.Line(new THREE.BufferGeometry().setFromPoints([vec(G.axisPt(G.HYP)).add(V(0, 0.3, 0)), vec(G.axisPt(G.HYP + 75))]),
    new THREE.LineDashedMaterial({ color: COLORS.blue, dashSize: 1.4, gapSize: 0.9 }));
  axL.computeLineDistances();
  const axLab = label('to the celestial pole, near Polaris', 2, '#fff', 'rgba(29,79,216,.92)'); axLab.position.copy(vec(G.axisPt(G.HYP + 78)));
  axisGrp.add(axL, axLab); scene.add(axisGrp);

  // Sun, its path for the day, and the shadow marker
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(2.4, 24, 16), new THREE.MeshBasicMaterial({ color: COLORS.sunDisc }));
  scene.add(sunMesh);
  const centre = S.sunL.target.position;
  let pathLine = null, pathDate = '';
  function drawPath(dateStr) {
    if (pathLine) { scene.remove(pathLine); pathLine.geometry.dispose(); }
    const pts = [];
    for (let m = 0; m <= 1440; m += 6) { const s = sun(istToMs(dateStr, m)), v = vec(skyVec(s.dec, s.H)); if (v.y > -0.03) pts.push(centre.clone().addScaledVector(v, 95)); }
    pathLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: 0xfff3c4, dashSize: 2, gapSize: 1.5 }));
    pathLine.computeLineDistances(); scene.add(pathLine); pathDate = dateStr;
  }
  const mk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1, 10), new THREE.MeshBasicMaterial({ color: COLORS.blue }));
  scene.add(mk);
  const labels = {};
  function setCyl(m, a, b) { const d = b.clone().sub(a); m.position.copy(a).add(b).multiplyScalar(0.5); m.scale.set(1, d.length(), 1); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); }

  const tc = new TimeControl();
  let lastShadow = null;
  function update() {
    if (pathDate !== tc.date) drawPath(tc.date);
    const s = sun(istToMs(tc.date, tc.min)), v = vec(skyVec(s.dec, s.H)), { alt, az } = altAz([v.x, v.y, v.z]);
    S.setSun(v, alt);
    sunMesh.position.copy(centre).addScaledVector(v, 95); sunMesh.visible = alt > -2;
    const sh = alt > 0 ? G.shadowOnScale(s.H) : null;
    mk.visible = !!sh;
    if (sh) {
      setCyl(mk, q(sh.side, sh.th, -G.W / 2 - 0.3, G.R - 0.07), q(sh.side, sh.th, G.W / 2 + 0.3, G.R - 0.07));
      const lab = relabel(labels, 'mk', fmtClock(s.solarMin, false), 1.6, '#fff', 'rgba(29,79,216,.95)', scene);
      lab.position.copy(q(sh.side, sh.th, G.W / 2 + 1.4, G.R - 0.8)); lab.visible = true;
    } else if (labels.mk) labels.mk.visible = false;
    lastShadow = sh;
    $('rLat').textContent = sh ? fmtClock(s.solarMin) : '–';
    $('rIst').textContent = fmtClock(tc.min);
    let diff = tc.min - s.solarMin; if (diff > 720) diff -= 1440; if (diff < -720) diff += 1440;
    $('rDiff').textContent = sh ? `The stone is ${fmtDur(diff)} ${diff >= 0 ? 'behind' : 'ahead of'} your watch. Add that to its reading to get IST.` : 'No shadow on the scale right now.';
    $('fLon').textContent = `+${fmtDur((IST_MERIDIAN - LON) * 4)}`;
    $('fEot').textContent = `${s.eot >= 0 ? '+' : '−'}${fmtDur(s.eot)}`;
    $('fEotK').textContent = s.eot >= 0 ? 'the sun runs fast today, so this comes off' : 'the sun runs slow today, so this is added';
    $('fSun').textContent = `${alt.toFixed(1)}° up, ${az.toFixed(0)}° ${compass(az)}`;
    $('fDec').textContent = `${Math.abs(s.dec / D).toFixed(1)}° ${s.dec >= 0 ? 'N' : 'S'}`;
    statusEl.textContent = alt <= 0 ? 'The sun is below the horizon, so there is no shadow to read. Drag the time slider or press Play the day.'
      : !sh ? 'The sun is north of due east or west, so the shadow falls past the end of the scale. This happens only near summer sunrise and sunset.'
      : tc.live && !tc.playing ? `Live: the shadow is on the ${sh.side > 0 ? 'east' : 'west'} quadrant, ${sh.side > 0 ? 'climbing toward 6 pm' : 'sliding down toward noon'}.` : '';
  }

  // Camera views
  const vBtns = ['vOver', 'vGround', 'vShadow'].map($);
  const press = b => vBtns.forEach(x => x.setAttribute('aria-pressed', x === b));
  $('vOver').onclick = e => { press(e.currentTarget); S.flyTo(V(40, 26, 46), V(0, 8, -4)); };
  $('vGround').onclick = e => { press(e.currentTarget); S.flyTo(V(0, 1.7, 36), V(0, 13, -12)); };
  $('vShadow').onclick = e => {
    if (!lastShadow) { statusEl.textContent = 'No shadow on the scale at this time. Pick a daytime hour first.'; return; }
    press(e.currentTarget);
    const { side, th } = lastShadow, sp = q(side, th, 0), c = vec(G.quadCentre(side));
    S.flyTo(c.clone().lerp(sp, 0.3).add(V(side * 2, 4, 11)), sp);
  };
  const vAxis = $('vAxis');
  vAxis.onclick = () => { axisGrp.visible = !axisGrp.visible; vAxis.setAttribute('aria-pressed', axisGrp.visible); };

  S.run(dt => { if (tc.tick(dt)) update(); });
} catch (err) { failStatus(statusEl, err); console.error(err); }
