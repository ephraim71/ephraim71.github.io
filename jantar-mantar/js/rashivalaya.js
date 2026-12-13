import { THREE, V, vec, $, COLORS, createStage, label, relabel, mesh, triGeometry, lineSegments, compassLetters, TimeControl, failStatus } from './common.js';
import { D, sun, skyVec, altAz, istToMs, msToIst, fmtClock, fmtDeg, compass, SIGNS, localSiderealDeg, eclipticPoleVec, nextSiderealTime, obliquity, julianDay } from './astro.js';
import * as G from './rashi-geom.js';

const statusEl = $('status');
const signText = lam => { const k = Math.floor(lam / 30) % 12; return `${Math.floor(lam - 30 * k)}° ${SIGNS[k][0]} (${SIGNS[k][1]})`; };
try {
  const stage = $('stage');
  const HOME = { pos: V(18, 30, 52), tgt: V(0, 2, 0) };
  const S = createStage(stage, { camPos: HOME.pos, target: HOME.tgt, shadowExtent: 42, minDist: 2, maxDist: 160 });
  const { scene } = S;
  S.sunL.target.position.set(0, 0, 0);

  const ground = mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: COLORS.ground, roughness: 1 }), { cast: false });
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  const mMarble = new THREE.MeshStandardMaterial({ color: COLORS.marble, roughness: 0.65, side: THREE.DoubleSide });
  // the observatory's southern boundary wall, behind the group
  const bwall = mesh(new THREE.BoxGeometry(70, 4, 0.8), new THREE.MeshStandardMaterial({ color: COLORS.wall, roughness: 1 }));
  bwall.position.set(0, 2, 16); scene.add(bwall);

  const list = G.instruments();
  const q = (ins, side, th, a = 0, r = ins.r) => vec(G.quadPoint(ins, side, th, a, r));

  // Prism: a planar convex polygon thickened by +-t along n.
  function prism(poly, n, t) {
    const f = poly.map(p => p.clone().addScaledVector(n, t)), b = poly.map(p => p.clone().addScaledVector(n, -t)), tri = [];
    for (let i = 1; i + 1 < poly.length; i++) tri.push(f[0], f[i], f[i + 1], b[0], b[i + 1], b[i]);
    for (let i = 0; i < poly.length; i++) { const j = (i + 1) % poly.length; tri.push(f[i], b[i], b[j], f[i], b[j], f[j]); }
    return triGeometry(tri);
  }

  for (const ins of list) {
    ins.mat = new THREE.MeshStandardMaterial({ color: COLORS.stone, roughness: 0.95, side: THREE.DoubleSide, emissive: 0x1d4fd8, emissiveIntensity: 0 });
    const A = vec(ins.A), B = vec(ins.B), Sv = vec(ins.S);
    // gnomon wall in the vertical plane through the edge
    scene.add(mesh(prism([V(A.x, 0, A.z), A, B, V(B.x, 0, B.z)], Sv, G.T), ins.mat));
    // quadrant scales and the walls that hold them up
    const BW = Math.min(0.55, ins.r * 0.36), N = 45, dn = p => V(p.x, 0, p.z);
    for (const side of [1, -1]) {
      const scale = [], walls = [], ticks = [];
      for (let i = 0; i < N; i++) {
        const t1 = i / N * Math.PI / 2, t2 = (i + 1) / N * Math.PI / 2;
        const a1 = q(ins, side, t1, -BW / 2), b1 = q(ins, side, t1, BW / 2), a2 = q(ins, side, t2, -BW / 2), b2 = q(ins, side, t2, BW / 2);
        scale.push(a1, b1, b2, a1, b2, a2);
        for (const [p1, p2] of [[a1, a2], [b1, b2]]) walls.push(p1, p2, dn(p2), p1, dn(p2), dn(p1));
      }
      const e1 = q(ins, side, Math.PI / 2, -BW / 2), e2 = q(ins, side, Math.PI / 2, BW / 2);
      walls.push(e1, e2, dn(e2), e1, dn(e2), dn(e1));
      scene.add(mesh(triGeometry(scale), mMarble, { cast: false }));
      scene.add(mesh(triGeometry(walls), ins.mat));
      // ticks every degree of ecliptic longitude, longer every 5 and 30
      for (let d = 0; d <= 90; d++) {
        const th = d * D, lam = Math.round(G.scaleLongitude(ins, side, th)) % 360;
        const len = lam % 30 === 0 ? 1 : lam % 5 === 0 ? 0.4 : 0.15, r = ins.r - 0.01;
        const segs = len === 1 ? [[-BW / 2, BW / 2]] : [[-BW / 2, -BW / 2 + BW * len], [BW / 2 - BW * len, BW / 2]];
        for (const [a, b] of segs) ticks.push(q(ins, side, th, a, r), q(ins, side, th, b, r));
        if (lam % 30 === 0) {
          const k = (lam / 30) % 12;
          const s = label(SIGNS[k][1], 0.22); s.position.copy(q(ins, side, th, -BW / 2 - 0.25, ins.r - 0.12)); scene.add(s);
        }
      }
      scene.add(lineSegments(ticks, COLORS.tick));
    }
    // the instrument's own axis, extended toward the sky point it was built for
    const axis = new THREE.Line(new THREE.BufferGeometry().setFromPoints([B, B.clone().addScaledVector(vec(ins.P), 14)]),
      new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.6, gapSize: 0.5, transparent: true, opacity: 0.7 }));
    axis.computeLineDistances(); scene.add(axis); ins.axisLine = axis;
    const nm = label(`${ins.sign[1]} · ${ins.sign[0]}`, 0.75); nm.position.copy(B).add(V(0, 1.1, 0)); scene.add(nm); ins.nameLabel = nm;
  }
  compassLetters(scene, 46, 2.2, 1.2);

  // The daily circle of the ecliptic pole around the celestial pole, drawn on a sky dome.
  const DOME = 70, centre = V(0, 0, 0);
  const epsNow = obliquity(julianDay(Date.now()));
  {
    const pts = [];
    for (let l = 0; l <= 360; l += 2) pts.push(vec(eclipticPoleVec(l, epsNow)).multiplyScalar(DOME));
    const circ = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: 0xfff3c4, dashSize: 2, gapSize: 1.5 }));
    circ.computeLineDistances(); scene.add(circ);
    for (const ins of list) {
      const p = vec(ins.P).multiplyScalar(DOME);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff3c4 })); dot.position.copy(p); scene.add(dot);
      const s = label(ins.sign[1], 2.2); s.position.copy(p).add(V(0, 2.4, 0)); scene.add(s);
    }
    const cp = vec(skyVec(90 * D, 0)).multiplyScalar(DOME);
    const s = label('celestial pole', 2.2, '#fff', 'rgba(29,79,216,.9)'); s.position.copy(cp); scene.add(s);
  }
  const poleDot = new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 12), new THREE.MeshBasicMaterial({ color: COLORS.blue }));
  scene.add(poleDot);
  const labels = {};
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(2.4, 24, 16), new THREE.MeshBasicMaterial({ color: COLORS.sunDisc }));
  scene.add(sunMesh);
  const mk = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 8), new THREE.MeshBasicMaterial({ color: COLORS.blue }));
  scene.add(mk);
  function setCyl(m, a, b) { const d = b.clone().sub(a); m.position.copy(a).add(b).multiplyScalar(0.5); m.scale.set(1, d.length(), 1); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); }

  // table of instruments
  const tbody = $('tbody'), sel = $('iSign');
  list.forEach(ins => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${ins.sign[1]} <span class="mute">${ins.sign[0]}</span></td><td>${fmtDeg(ins.alt)}</td><td>${ins.az < 180 ? ins.az.toFixed(1) + '° east' : (360 - ins.az).toFixed(1) + '° west'} of north</td><td class="nx"></td><td class="off"></td>`;
    tbody.append(tr); ins.row = tr;
    const o = document.createElement('option'); o.value = ins.k; o.textContent = `${ins.sign[1]} (${ins.sign[0]})`; sel.append(o);
  });

  const tc = new TimeControl({ playFrom: 0, playTo: 1440, speed: 20 });
  let focus = null;   // instrument the camera is looking at, if any
  let nearest = null;
  function update() {
    const ms = istToMs(tc.date, tc.min);
    const s = sun(ms), sv = vec(skyVec(s.dec, s.H)), { alt, az } = altAz([sv.x, sv.y, sv.z]);
    S.setSun(sv, alt);
    sunMesh.position.copy(sv).multiplyScalar(DOME * 0.97); sunMesh.visible = alt > -2;
    const lst = localSiderealDeg(ms), pole = eclipticPoleVec(lst, s.eps), pv = vec(pole);
    poleDot.position.copy(pv).multiplyScalar(DOME);
    const pl = relabel(labels, 'pole', 'ecliptic pole now', 2.4, '#fff', 'rgba(29,79,216,.95)', scene);
    pl.position.copy(poleDot.position).add(V(0, -3, 0));

    let best = null;
    for (const ins of list) {
      ins.off = Math.acos(Math.min(1, G.dot(pole, ins.P))) / D;
      if (!best || ins.off < best.off) best = ins;
      const nx = msToIst(nextSiderealTime(ins.lst, ms));
      ins.row.querySelector('.nx').textContent = (nx.date === tc.date ? '' : 'tomorrow ') + fmtClock(nx.min, false);
      ins.row.querySelector('.off').textContent = ins.off < 0.05 ? 'aligned' : ins.off.toFixed(1) + '°';
    }
    nearest = best;
    for (const ins of list) {
      const on = ins === best, k = on ? Math.max(0, 1 - ins.off / 8) : 0;
      ins.mat.emissiveIntensity = 0.55 * k;
      ins.axisLine.material.color.set(on ? COLORS.blue : 0xffffff);
      ins.row.classList.toggle('on', on);
    }
    const sh = alt > 0 ? G.shadowOn(best, [sv.x, sv.y, sv.z]) : null;
    mk.visible = !!sh;
    $('rNear').textContent = `${best.sign[1]}`;
    $('rNearK').textContent = best.off < 0.05 ? `${best.sign[0]}, lined up with the ecliptic` : `${best.sign[0]}, its edge ${best.off.toFixed(1)}° off the ecliptic pole`;
    $('rTrue').textContent = signText(s.lam);
    if (sh) {
      const BW = Math.min(0.55, best.r * 0.36);
      setCyl(mk, q(best, sh.side, sh.th, -BW / 2 - 0.1, best.r - 0.03), q(best, sh.side, sh.th, BW / 2 + 0.1, best.r - 0.03));
      const lamRead = G.scaleLongitude(best, sh.side, sh.th);
      let err = ((lamRead - s.lam + 540) % 360) - 180;
      $('rRead').textContent = signText(lamRead);
      $('rErr').textContent = Math.abs(err) < 0.05 ? 'The reading matches the sun.' : `The reading is ${Math.abs(err).toFixed(1)}° ${err > 0 ? 'ahead of' : 'behind'} the sun's true place, because the instrument is ${best.off.toFixed(1)}° out of line right now.`;
      const lab = relabel(labels, 'mk', signText(lamRead).replace(/ \(.*\)/, ''), 0.35, '#fff', 'rgba(29,79,216,.95)', scene);
      lab.position.copy(q(best, sh.side, sh.th, BW / 2 + 0.45, best.r - 0.1)); lab.visible = true;
    } else {
      $('rRead').textContent = '–';
      $('rErr').textContent = alt <= 0 ? 'The sun is down. At night astronomers sighted planets and stars along the edge instead.' : `The sun is on the wrong side of the ${best.sign[1]} instrument to cast a shadow on its scale right now.`;
      if (labels.mk) labels.mk.visible = false;
    }
    $('fSun').textContent = `${alt.toFixed(1)}° up, ${az.toFixed(0)}° ${compass(az)}`;
    $('fLst').textContent = `${Math.floor(lst / 15)}h ${String(Math.floor((lst / 15 % 1) * 60)).padStart(2, '0')}m`;
    statusEl.textContent = tc.live && !tc.playing ? `Live: the ecliptic pole is nearest the ${best.sign[1]} (${best.sign[0]}) instrument's edge.` : '';
  }

  function goTo(ins, setTime) {
    if (setTime) {
      const t = msToIst(nextSiderealTime(ins.lst, istToMs(tc.date, tc.min) + 60e3));
      tc.set(t.date, t.min);
    }
    const B = vec(ins.B), C = vec(ins.C), h = vec(ins.h), Sv = vec(ins.S);
    S.flyTo(C.clone().addScaledVector(h, -7).addScaledVector(Sv, 4).add(V(0, 4, 0)), C);
    focus = ins;
  }
  $('bGo').onclick = () => goTo(list[+sel.value], true);
  $('bHome').onclick = () => { S.flyTo(HOME.pos, HOME.tgt); focus = null; };
  $('bSky').onclick = () => { S.flyTo(V(0, 6, 40), V(0, 30, -40)); focus = null; };
  $('bNear').onclick = () => { if (nearest) goTo(nearest, false); };
  sel.value = 2;

  S.run(dt => { if (tc.tick(dt)) update(); });
} catch (err) { failStatus(statusEl, err); console.error(err); }
