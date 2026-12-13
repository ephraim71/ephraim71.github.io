// Shared 3D stage, labels and time controls for every instrument page.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { D, istNow, fmtClock } from './astro.js';

export { THREE };
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const vec = a => new THREE.Vector3(a[0], a[1], a[2]);
export const $ = id => document.getElementById(id);
export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

export const COLORS = {
  stone: 0xd9a877, marble: 0xf4efe6, wall: 0xc8946a, ground: 0xc9a27a, metal: 0x3a3530,
  tick: 0x5a4636, blue: 0x1d4fd8, sunDisc: 0xffd257,
};

// A WebGL stage with orbit controls, a sun light and sky colours that follow the sun.
export function createStage(el, { camPos, target, shadowExtent, near = 0.1, far = 1500, minDist = 1, maxDist = 300 }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  } catch (err) {
    // No WebGL: keep the readings and controls working, show a note in place of the 3D view.
    console.error(err);
    const note = document.createElement('div');
    note.className = 'nogl';
    note.textContent = "This browser can't show the 3D view (WebGL is off or not supported). The readings below still work.";
    renderer = { domElement: note, shadowMap: {}, setSize() {}, render() {}, noGL: true };
  }
  el.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(45, 1, near, far);
  cam.position.copy(camPos);
  const ctl = new OrbitControls(cam, renderer.domElement);
  ctl.target.copy(target);
  ctl.enableDamping = true;
  ctl.maxPolarAngle = 88 * D;
  ctl.minDistance = minDist;
  ctl.maxDistance = maxDist;

  const hemi = new THREE.HemisphereLight(0xe4eeff, 0x8a6a4a, 1.6);
  const sunL = new THREE.DirectionalLight(0xfff1dc, 3);
  sunL.castShadow = true;
  const big = Math.min(window.innerWidth, window.innerHeight) > 700;
  sunL.shadow.mapSize.set(big ? 4096 : 2048, big ? 4096 : 2048);
  const e = shadowExtent;
  Object.assign(sunL.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: e * 5 });
  sunL.shadow.bias = -0.0002;
  sunL.shadow.normalBias = 0.02;
  sunL.target.position.copy(target);
  scene.add(hemi, sunL, sunL.target);

  const cNight = new THREE.Color(0x0f1b2d), cLow = new THREE.Color(0xeaa47c), cDay = new THREE.Color(0x9cc4e6);
  // Light the scene for a sun at altitude alt (degrees) in direction v.
  function setSun(v, alt) {
    sunL.position.copy(sunL.target.position).addScaledVector(v, e * 2.2);
    const k = Math.max(0, Math.min(1, alt / 20));
    sunL.intensity = alt > 0 ? 1 + 2.2 * k : 0;
    sunL.color.setHSL(0.09, 0.9 - 0.5 * k, 0.75 + 0.15 * k);
    hemi.intensity = alt > 0 ? 1.3 + 0.6 * k : 0.6 + Math.max(0, (alt + 8) / 8) * 0.6;
    const bg = new THREE.Color();
    if (alt < -6) bg.copy(cNight);
    else if (alt < 0) bg.copy(cNight).lerp(cLow, (alt + 6) / 6);
    else if (alt < 15) bg.copy(cLow).lerp(cDay, alt / 15);
    else bg.copy(cDay);
    scene.background = bg;
    el.style.background = '#' + bg.getHexString();
  }

  let tween = null;
  function flyTo(pos, tgt) {
    if (reduceMotion) { cam.position.copy(pos); ctl.target.copy(tgt); return; }
    tween = { p0: cam.position.clone(), t0: ctl.target.clone(), p1: pos.clone(), t1: tgt.clone(), start: performance.now() };
  }
  ctl.addEventListener('start', () => { tween = null; });

  function resize() {
    const w = el.clientWidth, h = el.clientHeight;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(el);
  resize();

  function run(onFrame) {
    let last = performance.now();
    function frame(now) {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      onFrame(dt);
      if (tween) {
        const u = Math.min(1, (now - tween.start) / 900), k = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
        cam.position.lerpVectors(tween.p0, tween.p1, k);
        ctl.target.lerpVectors(tween.t0, tween.t1, k);
        if (u >= 1) tween = null;
      }
      ctl.update();
      renderer.render(scene, cam);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  return { renderer, scene, cam, ctl, sunL, hemi, setSun, flyTo, run };
}

// A rounded text label that always faces the camera.
export function label(txt, h = 1, fg = '#2b1d14', bg = 'rgba(255,250,242,.92)') {
  const c = document.createElement('canvas'), x = c.getContext('2d'), f = 56;
  const font = `700 ${f}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  x.font = font;
  const w = Math.ceil(x.measureText(txt).width) + 36;
  c.width = w; c.height = f + 24;
  x.fillStyle = bg;
  const r = c.height / 2;
  x.beginPath(); x.moveTo(r, 0); x.lineTo(w - r, 0); x.arc(w - r, r, r, -Math.PI / 2, Math.PI / 2);
  x.lineTo(r, c.height); x.arc(r, r, r, Math.PI / 2, Math.PI * 1.5); x.fill();
  x.font = font; x.fillStyle = fg; x.textBaseline = 'middle'; x.fillText(txt, 18, c.height / 2 + 3);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
  s.scale.set(h * w / c.height, h, 1);
  s.userData.text = txt;
  return s;
}

// Replace a label sprite's text in place (keeps position).
export function relabel(holder, key, txt, h, fg, bg, scene) {
  const old = holder[key];
  if (old && old.userData.text === txt) return old;
  const s = label(txt, h, fg, bg);
  if (old) { s.position.copy(old.position); s.visible = old.visible; scene.remove(old); old.material.map.dispose(); old.material.dispose(); }
  scene.add(s);
  holder[key] = s;
  return s;
}

export function mesh(geo, mat, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast; m.receiveShadow = receive;
  return m;
}

// Triangle list (array of Vector3, three per triangle) to a mesh geometry.
export function triGeometry(points) {
  const pos = new Float32Array(points.length * 3);
  points.forEach((p, i) => { pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function lineSegments(pairs, color) {
  const pos = new Float32Array(pairs.length * 3);
  pairs.forEach((p, i) => { pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color }));
}

// Compass letters around the scene.
export function compassLetters(scene, dist, h, y = 1) {
  for (const [t, x, z] of [['N', 0, -dist], ['S', 0, dist], ['E', dist, 0], ['W', -dist, 0]]) {
    const s = label(t, h); s.position.set(x, y, z); scene.add(s);
  }
}

// Date, time slider, Live and Play buttons. Calls onChange whenever the time moves.
export class TimeControl {
  constructor({ playFrom = 330, playTo = 1140, speed = 15 } = {}) {
    this.iDate = $('iDate'); this.iTime = $('iTime'); this.bLive = $('bLive'); this.bPlay = $('bPlay'); this.tLab = $('tLab');
    this.live = true; this.playing = false; this.playFrom = playFrom; this.playTo = playTo; this.speed = speed;
    const n = istNow(); this.date = n.date; this.min = n.min;
    this.bLive.onclick = () => this.setLive(true);
    this.bPlay.onclick = () => {
      const p = !this.playing;
      if (p) { this.setLive(false); if (this.min > this.playTo || this.min < this.playFrom - 30) this.min = this.playFrom; }
      this.playing = p;
      this.bPlay.setAttribute('aria-pressed', p);
      this.bPlay.textContent = p ? 'Pause' : 'Play the day';
    };
    this.iTime.oninput = () => { this.setLive(false); this.min = +this.iTime.value; };
    this.iDate.onchange = () => { if (this.iDate.value) { this.setLive(false); this.date = this.iDate.value; } };
    this.acc = 1;
  }
  setLive(on) {
    this.live = on;
    this.bLive.setAttribute('aria-pressed', on);
    if (on) { this.playing = false; this.bPlay.setAttribute('aria-pressed', false); this.bPlay.textContent = 'Play the day'; }
  }
  set(date, min) { this.setLive(false); this.date = date; this.min = min; this.acc = 1; }
  // Advance by dt seconds. Returns true when the caller should redraw.
  tick(dt) {
    if (this.playing) { this.min += dt * this.speed; if (this.min > this.playTo) this.min = this.playFrom; }
    this.acc += dt;
    if (!(this.playing || this.acc > 0.25)) return false;
    this.acc = 0;
    if (this.live) { const n = istNow(); this.date = n.date; this.min = n.min; }
    if (document.activeElement !== this.iDate) this.iDate.value = this.date;
    if (document.activeElement !== this.iTime) this.iTime.value = Math.floor(this.min);
    this.tLab.textContent = fmtClock(this.min, false) + ' IST';
    return true;
  }
}

export function failStatus(statusEl, err) {
  statusEl.textContent = '3D view could not start on this device (' + (err && err.message || err) + ').';
}
