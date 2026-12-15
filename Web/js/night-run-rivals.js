// Kerrytown Night Run's rivals, drawn and heard: the field night-run-ai.js races (five street racers on the grid with
// the player), each built as the player's own car is (cars.js's lofted body, its lamps lit from the material's state, its
// own steerable wheels), in its own paint and livery (racing stripes and a door number, painted on as a decal that
// follows the body), with neon under it, its headlamps' pool on the road ahead at night, nitrous flames from its pipes,
// tyre smoke when it spins its wheels or locks them, sparks where it touches anything, its name over it, and an engine
// of its own. What it costs: five bodies, twenty wheels, five decals and six instanced meshes for everything else
// (~36 draws); no lights added to the scene; nothing made per frame.
//
// Made by night-run.js for a race (RivalField): build(course, playerSlot) once a course is chosen, place() on the grid,
// go() at the lights, update(dt, playerCar) every frame after the controllers' step (it gives back the contacts with
// the player's car: pushCar applies them), standings() for the order, show(false) / reset() / dispose().
import * as THREE from 'three/webgpu';
import { uv, vec2, vec3, float, smoothstep, mix, attribute, max, abs, length } from 'three/tsl';
import { sound } from '../lamp-game.js';
import { BODY_SPECS, buildCarGeometry, buildSteerableWheelGeo, createLoftedCarMaterial, createCarWheelMaterial, carStyleCode } from './cars.js';
import { cityUniforms, createContactShadowMaterial } from './tsl-materials.js';
import { drawOver } from './terrain.js';
import { createField, stepField, go, resetField, standings, DRIVERS } from './night-run-ai.js';

const TAG_RANGE = 120; // m: names over the cars no further than this
const SLOT0 = 9100; // cars.js material slots of their own (one material each, so each has its own lamps' state)
const SMOKE_N = 128, SPARK_N = 72;
const ENGINE = { volume: 0.5, near: 14, far: 260 };
const _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const _v = new THREE.Vector3(), _c = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

// --- the livery: an atlas of each car's door roundel (its number) and its stripes --------------------------------------
const CELL = 256;
function liveryAtlas(drivers) {
  const c = document.createElement('canvas');
  c.width = CELL * drivers.length; c.height = CELL * 2;
  const g = c.getContext('2d');
  const hex = (h) => `#${h.toString(16).padStart(6, '0')}`;
  drivers.forEach((d, i) => {
    const x0 = i * CELL, accent = hex(d.accent ?? 0x19e6ff), dark = (d.hex ?? 0) < 0x404040;
    // the roundel: a ring in the accent, a white disc, the number in heavy italic
    const cx = x0 + CELL / 2, cy = CELL / 2;
    g.clearRect(x0, 0, CELL, CELL);
    g.fillStyle = accent; g.beginPath(); g.arc(cx, cy, CELL * 0.47, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f4f4f2'; g.beginPath(); g.arc(cx, cy, CELL * 0.39, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#121316';
    g.font = `italic 900 ${Math.round(CELL * (String(d.number).length > 1 ? 0.42 : 0.5))}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(d.number ?? i + 1), cx, cy + CELL * 0.02);
    // the stripe (u across it): a pinstripe each side, the band in the accent (white on a dark car's edges)
    const y0 = CELL;
    g.fillStyle = dark ? '#f2f2f2' : '#111214'; g.fillRect(x0, y0, CELL, CELL);
    g.fillStyle = accent; g.fillRect(x0 + CELL * 0.12, y0, CELL * 0.76, CELL);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// The body's surface found by casting rays at it, through a grid of its triangles (so it's quick): the highest point
// under (x, z), or the outermost on a side at (y, z); each with its surface's normal
function surfaceOf(geo) {
  const pos = geo.attributes.position.array, idx = geo.index ? geo.index.array : null;
  const tris = idx ? idx.length / 3 : pos.length / 9, C = 0.08;
  const vert = (t, k) => (idx ? idx[t * 3 + k] : t * 3 + k) * 3;
  const top = new Map(), side = new Map();
  const add = (map, a0, a1, b0, b1, t) => {
    for (let a = Math.floor(a0 / C); a <= Math.floor(a1 / C); a++) for (let b = Math.floor(b0 / C); b <= Math.floor(b1 / C); b++) {
      const key = a * 4096 + b;
      let list = map.get(key);
      if (!list) map.set(key, list = []);
      list.push(t);
    }
  };
  for (let t = 0; t < tris; t++) {
    const i0 = vert(t, 0), i1 = vert(t, 1), i2 = vert(t, 2);
    const xs = [pos[i0], pos[i1], pos[i2]], ys = [pos[i0 + 1], pos[i1 + 1], pos[i2 + 1]], zs = [pos[i0 + 2], pos[i1 + 2], pos[i2 + 2]];
    add(top, Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), t);
    add(side, Math.min(...ys), Math.max(...ys), Math.min(...zs), Math.max(...zs), t);
  }
  // where a line along axis `along` through (p, q) (the other two axes) meets triangle t: the value along it, or null
  const meet = (t, axis, p, q, out) => {
    const i0 = vert(t, 0), i1 = vert(t, 1), i2 = vert(t, 2);
    // the two other axes: for a ray down y they are x and z; for a ray across x they are y and z
    const u = axis === 1 ? 0 : 1, w = 2;
    const ax = pos[i0 + u], az = pos[i0 + w], bx = pos[i1 + u], bz = pos[i1 + w], cx = pos[i2 + u], cz = pos[i2 + w];
    const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(d) < 1e-12) return null;
    const l0 = ((bz - cz) * (p - cx) + (cx - bx) * (q - cz)) / d, l1 = ((cz - az) * (p - cx) + (ax - cx) * (q - cz)) / d, l2 = 1 - l0 - l1;
    if (l0 < -1e-6 || l1 < -1e-6 || l2 < -1e-6) return null;
    const v = l0 * pos[i0 + axis] + l1 * pos[i1 + axis] + l2 * pos[i2 + axis];
    // the face's normal
    const e1x = pos[i1] - pos[i0], e1y = pos[i1 + 1] - pos[i0 + 1], e1z = pos[i1 + 2] - pos[i0 + 2];
    const e2x = pos[i2] - pos[i0], e2y = pos[i2 + 1] - pos[i0 + 1], e2z = pos[i2 + 2] - pos[i0 + 2];
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    out.v = v; out.nx = nx; out.ny = ny; out.nz = nz;
    return out;
  };
  const hit = { v: 0, nx: 0, ny: 0, nz: 0 };
  return {
    // the top surface over (x, z): [y, nx, ny, nz] (normal up), or null
    down(x, z) {
      const list = top.get(Math.floor(x / C) * 4096 + Math.floor(z / C));
      let best = null;
      for (const t of list || []) {
        if (!meet(t, 1, x, z, hit)) continue;
        if (!best || hit.v > best[0]) { const s = hit.ny < 0 ? -1 : 1; best = [hit.v, hit.nx * s, hit.ny * s, hit.nz * s]; }
      }
      return best;
    },
    // the outermost surface on side `sgn` (+1: +x) at (y, z): [x, nx, ny, nz] (normal outward), or null
    across(y, z, sgn) {
      const list = side.get(Math.floor(y / C) * 4096 + Math.floor(z / C));
      let best = null;
      for (const t of list || []) {
        if (!meet(t, 0, y, z, hit)) continue;
        if (!best || hit.v * sgn > best[0] * sgn) { const s = hit.nx * sgn < 0 ? -1 : 1; best = [hit.v, hit.nx * s, hit.ny * s, hit.nz * s]; }
      }
      return best;
    }
  };
}

// The decal for car `i` of `n` (its cell of the atlas): a roundel on each door, and twin stripes nose to tail over the
// bonnet, roof and boot (not over the glass: where the surface turns steep), a few millimetres off the paint
function liveryGeometry(spec, i, n, stripes) {
  const shell = buildCarGeometry(spec, false), surf = surfaceOf(shell);
  shell.dispose();
  const pos = [], uvs = [], nor = [], index = [];
  const u0 = i / n, du = 1 / n;
  const push = (x, y, z, nx, ny, nz, u, v) => { pos.push(x + nx * 0.008, y + ny * 0.008, z + nz * 0.008); nor.push(nx, ny, nz); uvs.push(u, v); };
  // the roundels: 0.27 m across the middle of each door, up from the sill
  const sillAt = (z) => {
    const s = spec.sill || [[0, 0.2]];
    for (let k = 1; k < s.length; k++) if (z >= Math.min(s[k][0], s[k - 1][0]) && z <= Math.max(s[k][0], s[k - 1][0])) {
      const f = (z - s[k - 1][0]) / ((s[k][0] - s[k - 1][0]) || 1);
      return s[k - 1][1] + (s[k][1] - s[k - 1][1]) * f;
    }
    return s[Math.floor(s.length / 2)][1];
  };
  const R = 0.27, zc = -0.12, yc = sillAt(zc) + 0.36, N = 7;
  for (const sgn of [1, -1]) {
    const base = pos.length / 3, ok = [];
    for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) {
      const z = zc + (a / (N - 1) * 2 - 1) * R, y = yc + (b / (N - 1) * 2 - 1) * R;
      const h = surf.across(y, z, sgn);
      ok.push(!!h);
      // read from outside: on the +x side the number runs toward -z
      const u = 0.5 + (sgn > 0 ? -1 : 1) * (z - zc) / (2 * R), v = 0.5 + (y - yc) / (2 * R);
      if (h) push(h[0], y, z, h[1], h[2], h[3], u0 + u * du, 0.5 + v * 0.5);
      else push(sgn * 0.9, y, z, sgn, 0, 0, u0 + u * du, 0.5 + v * 0.5);
    }
    if (ok.every(Boolean)) {
      for (let a = 0; a < N - 1; a++) for (let b = 0; b < N - 1; b++) {
        const p0 = base + a * N + b, p1 = p0 + N, p2 = p0 + 1, p3 = p1 + 1;
        // (facing out: +x on the left side, -x on the right)
        if (sgn > 0) index.push(p0, p2, p1, p2, p3, p1); else index.push(p0, p1, p2, p2, p1, p3);
      }
    }
  }
  // the stripes: 0.17 m either side of the middle, 0.2 m wide, every 8 cm from tail to nose
  if (stripes) {
    const zA = spec.zRear + 0.05, zB = spec.zFront - 0.05, rows = Math.ceil((zB - zA) / 0.08);
    for (const xc of [-0.17, 0.17]) {
      const base = pos.length / 3, good = [];
      for (let k = 0; k <= rows; k++) {
        const z = zA + (zB - zA) * k / rows;
        const a = surf.down(xc - 0.1, z), b = surf.down(xc + 0.1, z);
        good.push(!!a && !!b && a[2] > 0.72 && b[2] > 0.72 ? Math.max(a[0], b[0]) : null);
        for (const [h, x, u] of [[a, xc - 0.1, 0], [b, xc + 0.1, 1]]) {
          if (h) push(x, h[0], z, h[1], h[2], h[3], u0 + (0.02 + u * 0.96) * du, 0.02 + (k / rows) * 0.46);
          else push(x, 0, z, 0, 1, 0, u0, 0.02);
        }
      }
      for (let k = 0; k < rows; k++) {
        if (good[k] === null || good[k + 1] === null || Math.abs(good[k] - good[k + 1]) > 0.06) continue;
        const p0 = base + k * 2, p1 = p0 + 1, p2 = p0 + 2, p3 = p0 + 3;
        index.push(p0, p2, p1, p1, p2, p3);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return geo;
}

// --- the engines: a loop for each kind, its firing at one pitch, played faster as it revs -----------------------------
// [firing Hz at pitch 1, firing pattern (the muscle car's cross-plane V8 lumpy), harmonics' weight, rasp, whine]
const VOICES = {
  muscle: [40, [1, 0.62, 0.9, 0.55, 1, 0.7, 0.85, 0.6], 0.9, 0.22, 0],
  supercar: [70, [1, 0.92, 1, 0.95, 0.98], 0.55, 0.3, 0.04],
  gt: [60, [1, 0.97, 1, 0.98, 1, 0.97], 0.45, 0.12, 0.02],
  coupe: [45, [1, 0.85, 0.95, 0.8], 0.7, 0.26, 0.09],
  roadster: [50, [1, 0.9, 0.97, 0.88], 0.65, 0.2, 0.03],
  sports: [55, [1, 0.9, 1, 0.92, 1, 0.9], 0.6, 0.2, 0.03]
};
function engineLoop(kind) {
  const [f0, pattern, body, rasp, whine] = VOICES[kind] || VOICES.gt;
  const R = 48000, n = R, out = new Float32Array(n);
  let seed = 0x1234567 ^ (f0 * 977), lp = 0, lp2 = 0;
  const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return ((seed >>> 0) / 4294967296) * 2 - 1; };
  // twice round, so the filters have settled where the loop starts again (it repeats seamlessly: a whole number of
  // firings a second)
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      const t = i / R, ph = t * f0, k = Math.floor(ph), f = ph - k;
      const amp = pattern[k % pattern.length];
      // each firing a sharp knock dying away, its rasp a burst of noise with it
      const pulse = Math.exp(-f * 7) * amp;
      lp += (pulse * body + rnd() * pulse * rasp - lp) * 0.18;
      lp2 += (lp - lp2) * 0.35;
      const tone = Math.sin(2 * Math.PI * f0 * t) * 0.28 + Math.sin(2 * Math.PI * f0 * 2 * t) * 0.12 + Math.sin(2 * Math.PI * f0 * 0.5 * t) * 0.1 * (pattern.length === 8 ? 1 : 0.3);
      const w = whine ? Math.sin(2 * Math.PI * f0 * 9 * t) * whine : 0;
      if (pass) out[i] = (lp2 * 1.6 - 0.25 + tone + w) * 0.55;
    }
  }
  return sound.samples(out, R, `night run rival ${kind}`);
}

// --- the effects' materials ---------------------------------------------------------------------------------------------
const nightNode = () => smoothstep(0.55, 1.1, cityUniforms.uInteriorGlow);
function glowMaterial() {
  // the neon under the car: a soft rounded rectangle of light on the road, its colour each car's (instanceColor)
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  m.blending = THREE.AdditiveBlending;
  m.toneMapped = false;
  const p = abs(uv().sub(0.5)).mul(2), q = max(p.sub(vec2(0.42, 0.62)), vec2(0, 0));
  const d = length(q);
  const glow = smoothstep(0.5, 0.0, d).pow(1.7);
  m.colorNode = vec3(1, 1, 1).mul(glow).mul(float(0.35).add(nightNode().mul(0.85))).mul(1.6);
  drawOver(m, 0.03);
  return m;
}
function poolMaterial() {
  // headlamps on the road ahead: a widening wedge of warm light, brightest near the car, only at night
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  m.blending = THREE.AdditiveBlending;
  m.toneMapped = false;
  const along = float(1).sub(uv().y), across = abs(uv().x.sub(0.5)).mul(2);
  const halfW = float(0.35).add(along.mul(0.65));
  const beam = smoothstep(halfW, halfW.mul(0.55), across).mul(smoothstep(0.0, 0.12, along)).mul(float(1).sub(along).pow(1.4));
  m.colorNode = vec3(1.0, 0.92, 0.78).mul(beam).mul(nightNode()).mul(0.55);
  drawOver(m, 0.025);
  return m;
}
function flameMaterial() {
  // nitrous from the pipes (nos-flame.js's flame, longer and bluer): a hot blue cone in an orange tongue, its strength
  // each instance's colour
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false });
  m.blending = THREE.AdditiveBlending;
  m.toneMapped = false;
  const along = uv().y, across = uv().x.sub(0.5).abs().mul(2);
  const halfW = float(1).sub(along.mul(0.85));
  const body = smoothstep(halfW, halfW.mul(0.15), across);
  const fade = float(1).sub(along).pow(1.4).mul(smoothstep(0, 0.05, along));
  const core = smoothstep(0.5, 0.05, along).mul(smoothstep(0.55, 0.05, across));
  const outer = mix(vec3(1.0, 0.36, 0.08), vec3(1.0, 0.7, 0.3), smoothstep(0.5, 0.0, across).mul(smoothstep(0.6, 0.1, along)));
  m.colorNode = mix(outer, vec3(0.35, 0.55, 1.6), core).mul(body).mul(fade).mul(2.6);
  return m;
}
function flameGeometry() {
  const L = 1, W = 0.24;
  const flat = new THREE.PlaneGeometry(W, L).translate(0, L / 2, 0).rotateX(-Math.PI / 2);
  const edge = flat.clone().rotateZ(Math.PI / 2);
  const geo = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const x = flat.attributes[name].array, y = edge.attributes[name].array, out = new Float32Array(x.length + y.length);
    out.set(x); out.set(y, x.length);
    geo.setAttribute(name, new THREE.BufferAttribute(out, flat.attributes[name].itemSize));
  }
  const n = flat.attributes.position.count;
  geo.setIndex([...flat.index.array, ...Array.from(edge.index.array, (i) => i + n)]);
  flat.dispose(); edge.dispose();
  return geo;
}
function smokeMaterial() {
  const m = new THREE.MeshStandardNodeMaterial({ color: 0xd8d9db, roughness: 1, metalness: 0, transparent: true, depthWrite: false });
  const d = uv().sub(0.5).length().mul(2);
  m.opacityNode = smoothstep(1, 0, d).pow(1.5).mul(attribute('puff', 'float'));
  m.emissive = new THREE.Color(0x0c0c0e);
  return m;
}
function sparkMaterial() {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  m.blending = THREE.AdditiveBlending;
  m.toneMapped = false;
  const d = uv().sub(0.5).length().mul(2);
  m.colorNode = vec3(1.0, 0.62, 0.22).mul(smoothstep(1, 0, d).pow(2)).mul(attribute('heat', 'float')).mul(5);
  return m;
}

const TAG_CSS = `.nr-rival-tag{position:fixed;left:0;top:0;pointer-events:none;display:none;white-space:nowrap;z-index:6;
font:700 12px/1 system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:.04em;color:#fff;text-transform:uppercase;
text-shadow:0 1px 3px rgba(0,0,0,.85);will-change:transform,opacity}
.nr-rival-tag b{display:inline-block;min-width:1.5em;margin-right:.45em;padding:.18em .35em;border-radius:3px;text-align:center;
color:#0b0c10;background:var(--accent,#19e6ff);text-shadow:none;font-style:italic}
.nr-rival-tag i{display:block;height:2px;margin-top:.3em;background:var(--accent,#19e6ff);box-shadow:0 0 6px var(--accent,#19e6ff)}`;

export class RivalField {
  // `cm` the controllers (getGroundHeight), `cameraSystem` its camera and canvas, `soundOn()` whether to play sound
  constructor({ scene, cm, cameraSystem, soundOn = () => true }) {
    Object.assign(this, { scene, cm, cameraSystem, soundOn });
    this.group = new THREE.Group();
    this.group.name = 'NightRunRivals';
    this.group.visible = false;
    this.group.matrixAutoUpdate = false;
    scene.add(this.group);
    this.cars = []; // { r (the AI's rival), root, chassis, body, wheels, decal, state, ... }
    this.field = null;
    this.course = null;
    this.visible = false;
    this.clock = 0;
    this.orderAt = 0;
    this.player = { x: 0, y: 0, z: 0, heading: 0, speed: 0, halfW: 0.968, halfL: 2.225, vx: 0, vz: 0, s: NaN };
    this.playerTime = null;
    this.camPrev = new THREE.Vector3();
    this.voices = [];
    this.buffers = {};
    this.trail = [];
    this.list = [];
    this.smoke = Array.from({ length: SMOKE_N }, () => ({ life: 0, age: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, a: 0 }));
    this.sparks = Array.from({ length: SPARK_N }, () => ({ life: 0, age: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0 }));
    this.smokeAt = 0; this.sparkAt = 0;
  }

  get rivals() { return this.field ? this.field.rivals : []; }
  get active() { return !!this.field && this.visible; }

  // The field for `course`, with the player in grid slot `playerSlot` (night-run-ai.js gridSlots: 0 pole, even the
  // right lane, course.grid's): the cars made once and kept; the race itself new each build. `opts` goes to createField
  // (seed: a race of its own each time unless given)
  build(course, playerSlot = 2, opts = {}) {
    const drivers = opts.drivers || DRIVERS;
    const seed = opts.seed ?? ((Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0);
    this.course = course;
    this.field = createField(course, { ...opts, drivers, seed, playerSlot });
    if (this.cars.length !== drivers.length || this.cars.some((c, i) => c.id !== this.field.rivals[i].id || c.kind !== this.field.rivals[i].kind)) this.makeCars(drivers);
    this.cars.forEach((c, i) => { c.r = this.field.rivals[i]; });
    this.place();
    return this;
  }

  makeCars(drivers) {
    this.disposeCars();
    const g = this.group;
    this.atlas = liveryAtlas(drivers);
    this.decalMat = new THREE.MeshStandardNodeMaterial({ map: this.atlas, alphaTest: 0.5, roughness: 0.3, metalness: 0.12 });
    this.decalMat.polygonOffset = true; this.decalMat.polygonOffsetFactor = -2; this.decalMat.polygonOffsetUnits = -2;
    drivers.forEach((d, i) => {
      const r = this.field.rivals[i];
      const spec = BODY_SPECS[r.kind] || BODY_SPECS.gt;
      const st = d.style || {};
      const style = carStyleCode({ livery: st.livery ?? 0, metallic: st.metallic ?? 1, trim: st.trim ?? 0, wheel: st.wheel ?? 0, plate: i });
      const root = new THREE.Group();
      root.name = `NightRunRival ${d.name}`;
      root.rotation.order = 'YXZ';
      const chassis = new THREE.Group();
      root.add(chassis);
      const mat = createLoftedCarMaterial(spec, d.hex ?? 0xffffff, { slot: SLOT0 + i, style });
      const body = new THREE.Mesh(buildCarGeometry(spec, false), mat);
      body.castShadow = true; body.receiveShadow = true;
      chassis.add(body);
      const decal = new THREE.Mesh(liveryGeometry(spec, i, drivers.length, st.stripes !== false), this.decalMat);
      decal.renderOrder = 1;
      chassis.add(decal);
      const wheelMat = createCarWheelMaterial({ wheelRadius: spec.wheelRadius, slot: SLOT0 + i, style });
      const geoL = buildSteerableWheelGeo(spec, -1), geoR = buildSteerableWheelGeo(spec, 1);
      const wheels = [];
      for (const [sgn, z, front] of [[-1, spec.wheelZ, true], [1, spec.wheelZ, true], [-1, -spec.wheelZ, false], [1, -spec.wheelZ, false]]) {
        const pivot = new THREE.Group();
        pivot.position.set(sgn * spec.wheelX, spec.wheelRadius, z);
        const tire = new THREE.Mesh(sgn < 0 ? geoL : geoR, wheelMat);
        tire.castShadow = false; tire.receiveShadow = true;
        pivot.add(tire);
        root.add(pivot);
        wheels.push({ pivot, tire, front });
      }
      g.add(root);
      // its name over it
      const tag = document.createElement('div');
      tag.className = 'nr-rival-tag';
      tag.style.setProperty('--accent', `#${(d.accent ?? 0x19e6ff).toString(16).padStart(6, '0')}`);
      tag.innerHTML = '<b></b><span></span><i></i>';
      tag.querySelector('span').textContent = d.name;
      document.body.appendChild(tag);
      const tail = spec.tail?.sill?.[1] ?? 0.3;
      this.cars.push({ r, id: r.id, kind: r.kind, spec, root, chassis, body, decal, mat, wheelMat, geos: [body.geometry, decal.geometry, geoL, geoR], wheels,
        state: mat.userData.carState, tag, tagPos: tag.querySelector('b'), tagShown: '', tagOn: false, y: 0, hitWas: 0, smokeCarry: 0,
        pipes: [[-0.5, tail + 0.036, spec.zRear + 0.02], [0.5, tail + 0.036, spec.zRear + 0.02]], accent: new THREE.Color(d.accent ?? 0x19e6ff), phase: i * 1.7 });
    });
    if (!document.getElementById('nr-rival-css')) {
      const css = document.createElement('style');
      css.id = 'nr-rival-css'; css.textContent = TAG_CSS;
      document.head.appendChild(css);
    }
    this.makeEffects(drivers.length);
    g.updateMatrixWorld(true);
  }

  makeEffects(n) {
    const g = this.group;
    const flat = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const inst = (geo, mat, count, order) => {
      const m = new THREE.InstancedMesh(geo, mat, count);
      m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.castShadow = m.receiveShadow = false;
      for (let i = 0; i < count; i++) m.setMatrixAt(i, ZERO);
      g.add(m);
      return m;
    };
    const tint = (m) => { m.setColorAt(0, _c.setRGB(0, 0, 0)); m.instanceColor.setUsage(THREE.DynamicDrawUsage); return m; };
    this.mats = { glow: glowMaterial(), pool: poolMaterial(), flame: flameMaterial(), smoke: smokeMaterial(), spark: sparkMaterial(), shadow: createContactShadowMaterial() };
    this.shadowMesh = inst(flat(), this.mats.shadow, n, 2);
    this.glowMesh = tint(inst(flat(), this.mats.glow, n, 3));
    // (the pool runs from the car's nose ahead: z 0 to 1 of the plane, uv.y 1 at the car)
    this.poolMesh = tint(inst(flat().translate(0, 0, 0.5), this.mats.pool, n, 3));
    this.flameMesh = tint(inst(flameGeometry(), this.mats.flame, n * 2, 5));
    const smokeGeo = new THREE.PlaneGeometry(1, 1);
    this.puff = new THREE.InstancedBufferAttribute(new Float32Array(SMOKE_N), 1).setUsage(THREE.DynamicDrawUsage);
    smokeGeo.setAttribute('puff', this.puff);
    this.smokeMesh = inst(smokeGeo, this.mats.smoke, SMOKE_N, 4);
    const sparkGeo = new THREE.PlaneGeometry(1, 1);
    this.heat = new THREE.InstancedBufferAttribute(new Float32Array(SPARK_N), 1).setUsage(THREE.DynamicDrawUsage);
    sparkGeo.setAttribute('heat', this.heat);
    this.sparkMesh = inst(sparkGeo, this.mats.spark, SPARK_N, 5);
    for (let i = 0; i < n; i++) { this.glowMesh.setColorAt(i, _c.setRGB(0, 0, 0)); this.poolMesh.setColorAt(i, _c); }
    for (let i = 0; i < n * 2; i++) this.flameMesh.setColorAt(i, _c.setRGB(0, 0, 0));
  }

  // On the grid, held, the clock at 0 (and drawn there)
  place() {
    if (!this.field) return;
    resetField(this.field);
    this.playerTime = null;
    for (const c of this.cars) { c.hitWas = 0; c.tagShown = ''; c.y = this.ground(c.r.x, c.r.z, null); }
    for (const s of this.smoke) s.life = 0;
    for (const s of this.sparks) s.life = 0;
    this.order(true);
    this.pose();
  }
  reset() { this.place(); }
  // The lights go green
  go() { if (this.field) go(this.field); }

  show(on) {
    this.visible = !!on;
    this.group.visible = this.visible;
    if (!on) { for (const c of this.cars) { c.tag.style.display = 'none'; c.tagOn = false; } this.silence(); }
  }

  // The player's car, as the field takes it: an entity of controllers.js (position, heading, speed, vx/vz, boxW/boxL)
  // or a plain { x, z, heading, speed, halfW, halfL }; `s` its progress round the lap if known (night-run.js run.s)
  playerFrom(car, s) {
    if (!car) return null;
    const p = this.player;
    p.x = car.position ? car.position.x : car.x; p.z = car.position ? car.position.z : car.z;
    p.heading = car.heading ?? 0; p.speed = car.speed ?? 0; p.vx = car.vx ?? 0; p.vz = car.vz ?? 0;
    p.halfW = car.boxW ?? car.halfW ?? 0.968; p.halfL = car.boxL ?? car.halfL ?? 2.225;
    p.s = Number.isFinite(s) ? s : Number.isFinite(car.s) ? car.s : NaN;
    p.y = car.position ? car.position.y : car.y ?? 0;
    return p;
  }

  // A frame: the field one step on (the player's car in it), the cars drawn where they are now, their smoke and
  // sparks, names and engines. Gives { contacts } (night-run-ai.js stepField's: push the player's car with pushCar)
  update(dt, playerCar = null, playerS = NaN) {
    if (!this.field || !this.visible) return { contacts: [] };
    dt = Math.min(Math.max(dt, 0), 0.1);
    this.clock += dt;
    const contacts = stepField(this.field, dt, this.playerFrom(playerCar, playerS));
    if (this.clock - this.orderAt > 0.25) this.order();
    this.pose();
    this.effects(dt, contacts);
    this.tags();
    this.engines(dt);
    return { contacts };
  }

  // the order (each rival's pos), now and then
  order(force = false) {
    this.orderAt = this.clock;
    const p = this.field.player;
    this.lastOrder = standings(this.field, p.on ? (Number.isFinite(this.player.s) ? this.player.s : p.s) : null, this.playerTime ?? null);
    if (force) for (const c of this.cars) c.tagShown = '';
  }
  // The race order with the player in it: [{ id, name, you, s, finished, time, pos, rival }]; `playerTime` once the
  // player is over the line
  standings(playerS = null, playerTime = null) {
    if (!this.field) return [];
    if (Number.isFinite(playerTime)) this.playerTime = playerTime;
    return standings(this.field, playerS ?? (this.field.player.on ? this.field.player.s : null), Number.isFinite(playerTime) ? playerTime : this.playerTime ?? null);
  }

  ground(x, z, y) {
    const cm = this.cm;
    return cm?.getGroundHeight ? cm.getGroundHeight(x, z, 'car', y ?? undefined) : 0;
  }

  // every car where the field has it: on the ground (tilted to its slope), the body rolled and pitched, the wheels
  // turned and steered, the lamps lit (brake lamps with the brake, reversing lamps backing up)
  pose() {
    for (const c of this.cars) {
      const r = c.r, spec = c.spec;
      const sn = Math.sin(r.heading), cs = Math.cos(r.heading);
      const y = this.ground(r.x, r.z, c.y + 0.5);
      c.y = Number.isFinite(y) ? y : c.y;
      // the slope under it: the road's height at its axles and either side
      const L = spec.wheelZ, W = spec.wheelX;
      const yf = this.ground(r.x + sn * L, r.z + cs * L, c.y + 0.5), yb = this.ground(r.x - sn * L, r.z - cs * L, c.y + 0.5);
      const yl = this.ground(r.x + cs * W, r.z - sn * W, c.y + 0.5), yr = this.ground(r.x - cs * W, r.z + sn * W, c.y + 0.5);
      const pitch = Number.isFinite(yf - yb) ? -Math.atan2(yf - yb, 2 * L) : 0, roll = Number.isFinite(yl - yr) ? Math.atan2(yl - yr, 2 * W) : 0;
      c.root.position.set(r.x, c.y, r.z);
      c.root.rotation.set(pitch, r.heading, roll);
      c.chassis.rotation.x = r.bodyPitch;
      c.chassis.rotation.z = r.bodyRoll;
      for (const w of c.wheels) {
        w.tire.rotation.x = r.wheelSpin + (w.front ? 0 : 0.55);
        if (w.front) w.pivot.rotation.y = r.steer;
      }
      if (c.state) { c.state.value.x = r.brake > 0.04 ? r.brake : 0; c.state.value.w = r.speed < -0.2 ? 1 : 0; }
      c.root.updateMatrixWorld(true);
    }
  }

  effects(dt, contacts) {
    const cam = this.cameraSystem?.camera;
    const n = this.cars.length;
    for (let i = 0; i < n; i++) {
      const c = this.cars[i], r = c.r, sn = Math.sin(r.heading), cs = Math.cos(r.heading);
      // the shadow and the neon flat on the road under it, the headlamps' pool ahead of it
      _q.setFromAxisAngle(_v.set(0, 1, 0), r.heading);
      this.shadowMesh.setMatrixAt(i, _m.compose(_p.set(r.x, c.y + 0.02, r.z), _q, _s.set(r.halfW * 2 + 0.3, 1, r.halfL * 2 + 0.5)));
      this.glowMesh.setMatrixAt(i, _m.compose(_p.set(r.x, c.y + 0.03, r.z), _q, _s.set(r.halfW * 2 + 1.5, 1, r.halfL * 2 + 1.6)));
      const pulse = 0.85 + 0.15 * Math.sin(this.clock * 3 + c.phase);
      this.glowMesh.setColorAt(i, _c.copy(c.accent).multiplyScalar(pulse));
      this.poolMesh.setMatrixAt(i, _m.compose(_p.set(r.x + sn * (r.halfL - 0.2), c.y + 0.04, r.z + cs * (r.halfL - 0.2)), _q, _s.set(6.5, 1, 15)));
      this.poolMesh.setColorAt(i, _c.setRGB(1, 1, 1));
      // nitrous: a tongue of flame from each pipe, flickering
      const on = r.nos ? r.nosOn : 0;
      for (let k = 0; k < 2; k++) {
        const j = i * 2 + k;
        if (on < 0.15) { this.flameMesh.setMatrixAt(j, ZERO); continue; }
        const f = 0.65 + Math.random() * 0.35, pipe = c.pipes[k];
        _l.compose(_p.set(pipe[0], pipe[1], pipe[2]), _q.setFromAxisAngle(_v.set(0, 0, 1), (Math.random() - 0.5) * 0.4), _s.set(0.85 + Math.random() * 0.3, 0.7 + Math.random() * 0.2, (0.55 + 0.45 * on) * f));
        this.flameMesh.setMatrixAt(j, _m.multiplyMatrices(c.chassis.matrixWorld, _l));
        this.flameMesh.setColorAt(j, _c.setRGB(on, on, on));
      }
      // tyre smoke from the back wheels: spinning them off the line, locking them, the tail sliding
      if (r.slip > 0.22 && Math.abs(r.speed) > 0.5 || r.launch > 0.2) {
        c.smokeCarry += dt * 46 * Math.max(r.slip, r.launch);
        while (c.smokeCarry >= 1) {
          c.smokeCarry -= 1;
          const side = Math.random() < 0.5 ? -1 : 1, back = c.spec.wheelZ, across = c.spec.wheelX;
          const s = this.smoke[this.smokeAt]; this.smokeAt = (this.smokeAt + 1) % SMOKE_N;
          s.x = r.x - sn * back + cs * across * side; s.z = r.z - cs * back - sn * across * side; s.y = c.y + 0.3;
          s.vx = sn * r.speed * 0.25 + (Math.random() - 0.5) * 1.2; s.vz = cs * r.speed * 0.25 + (Math.random() - 0.5) * 1.2;
          s.vy = 0.5 + Math.random() * 0.5;
          s.age = 0; s.life = 1.4 + Math.random() * 1.0; s.r = 0.5 + Math.random() * 0.3; s.a = 0.28 + 0.3 * Math.max(r.slip, r.launch);
        }
      } else c.smokeCarry = 0;
      // sparks where it struck something (a new knock), and along a curb it's scraping
      if (r.hit > 1.2 && r.hit > c.hitWas + 0.5) this.burst(r.hitX, c.y + 0.45, r.hitZ, Math.min(18, 6 + r.hit * 2), r.speed, r.heading);
      c.hitWas = r.hit;
      if (r.scrape >= 1 && Math.abs(r.speed) > 6 && Math.random() < 0.6) this.burst(r.x, c.y + 0.35, r.z, 2, r.speed, r.heading);
    }
    for (const k of contacts) this.burst(k.rival.hitX, k.rival.y ?? this.cars[k.rival.index].y + 0.45, k.rival.hitZ, Math.min(16, 4 + k.impulse * 4), k.rival.speed, k.rival.heading);
    // the smoke: swelling, rising and thinning, turned to the camera
    let any = false;
    for (let i = 0; i < SMOKE_N; i++) {
      const s = this.smoke[i];
      if (s.life <= 0) { if (s.was) { this.smokeMesh.setMatrixAt(i, ZERO); this.puff.array[i] = 0; s.was = false; any = true; } continue; }
      s.age += dt;
      if (s.age >= s.life) { s.life = 0; continue; }
      const k = s.age / s.life, drag = Math.exp(-dt * 1.5);
      s.vx *= drag; s.vz *= drag; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      const size = s.r + k * 3.2;
      this.smokeMesh.setMatrixAt(i, cam ? _m.compose(_p.set(s.x, s.y, s.z), cam.quaternion, _s.set(size, size, size)) : ZERO);
      this.puff.array[i] = s.a * (1 - k) * Math.min(1, s.age * 6);
      s.was = true; any = true;
    }
    if (any) { this.smokeMesh.instanceMatrix.needsUpdate = true; this.puff.needsUpdate = true; }
    // the sparks: flung out, falling, cooling
    any = false;
    for (let i = 0; i < SPARK_N; i++) {
      const s = this.sparks[i];
      if (s.life <= 0) { if (s.was) { this.sparkMesh.setMatrixAt(i, ZERO); this.heat.array[i] = 0; s.was = false; any = true; } continue; }
      s.age += dt;
      if (s.age >= s.life) { s.life = 0; continue; }
      s.vy -= 9.8 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      const k = 1 - s.age / s.life, size = s.r * (0.5 + 0.5 * k);
      this.sparkMesh.setMatrixAt(i, cam ? _m.compose(_p.set(s.x, s.y, s.z), cam.quaternion, _s.set(size, size, size)) : ZERO);
      this.heat.array[i] = k;
      s.was = true; any = true;
    }
    if (any) { this.sparkMesh.instanceMatrix.needsUpdate = true; this.heat.needsUpdate = true; }
    for (const m of [this.shadowMesh, this.glowMesh, this.poolMesh, this.flameMesh]) m.instanceMatrix.needsUpdate = true;
    for (const m of [this.glowMesh, this.poolMesh, this.flameMesh]) m.instanceColor.needsUpdate = true;
  }

  // a shower of sparks at (x, y, z), thrown along the way the car was going
  burst(x, y, z, count, speed = 0, heading = 0) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const fx = Math.sin(heading) * speed * 0.35, fz = Math.cos(heading) * speed * 0.35;
    for (let k = 0; k < count; k++) {
      const s = this.sparks[this.sparkAt]; this.sparkAt = (this.sparkAt + 1) % SPARK_N;
      const a = Math.random() * Math.PI * 2, out = 2 + Math.random() * 5;
      s.x = x; s.y = y; s.z = z;
      s.vx = Math.cos(a) * out + fx; s.vz = Math.sin(a) * out + fz; s.vy = 1.5 + Math.random() * 4;
      s.age = 0; s.life = 0.25 + Math.random() * 0.4; s.r = 0.06 + Math.random() * 0.08;
    }
  }

  // the names over the cars: their place and name, no further off than TAG_RANGE, fading toward it
  tags() {
    const cam = this.cameraSystem?.camera, el = this.cameraSystem?.domElement;
    if (!cam || !el) return;
    const rect = el.getBoundingClientRect();
    for (const c of this.cars) {
      const r = c.r, d = Math.hypot(r.x - cam.position.x, r.z - cam.position.z);
      _v.set(r.x, c.y + 1.85, r.z).project(cam);
      const show = d < TAG_RANGE && _v.z < 1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05;
      if (show !== c.tagOn) { c.tag.style.display = show ? 'block' : 'none'; c.tagOn = show; }
      if (!show) continue;
      const x = rect.left + (_v.x + 1) / 2 * rect.width, y = rect.top + (1 - _v.y) / 2 * rect.height;
      c.tag.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
      c.tag.style.opacity = String(Math.min(1, (TAG_RANGE - d) / 25).toFixed(2));
      const words = r.finished ? 'FIN' : String(r.pos);
      if (words !== c.tagShown) { c.tagPos.textContent = words; c.tagShown = words; }
    }
  }

  // An engine each, as near as it is to the camera, and to which side, its pitch from its revs (and a touch of Doppler)
  engines(dt) {
    const cam = this.cameraSystem?.camera;
    if (!cam || !this.soundOn?.()) { this.silence(); return; }
    const cp = cam.position;
    const cvx = dt > 0 ? (cp.x - this.camPrev.x) / dt : 0, cvz = dt > 0 ? (cp.z - this.camPrev.z) / dt : 0;
    this.camPrev.copy(cp);
    // the camera's right hand, flat
    _v.set(1, 0, 0).applyQuaternion(cam.quaternion);
    const rx = _v.x, rz = _v.z, rl = Math.hypot(rx, rz) || 1;
    for (let i = 0; i < this.cars.length && i < 5; i++) {
      const c = this.cars[i], r = c.r;
      const dx = r.x - cp.x, dz = r.z - cp.z, d = Math.hypot(dx, dz) || 1;
      let v = this.voices[i];
      if (!v) {
        const buf = this.buffers[r.kind] ??= engineLoop(r.kind);
        v = this.voices[i] = sound.play(buf, { volume: 0, pan: 0, pitch: 1, loop: true });
        if (!v) continue;
      }
      const near = d < ENGINE.far ? 1 / (1 + (d / ENGINE.near) ** 2) : 0;
      const volume = ENGINE.volume * near * (0.35 + 0.65 * Math.max(r.throttle, r.blip > 0 ? 0.8 : 0)) * (1 + 0.25 * (r.nosOn || 0));
      const pan = Math.max(-1, Math.min(1, (dx * rx + dz * rz) / rl / d)) * 0.85;
      // closing on the camera (m/s): higher; going away: lower
      const sx = Math.sin(r.heading) * r.speed, sz = Math.cos(r.heading) * r.speed;
      const closing = -((sx - cvx) * dx + (sz - cvz) * dz) / d;
      const doppler = Math.max(0.85, Math.min(1.2, 343 / (343 - Math.max(-80, Math.min(80, closing)))));
      const pitch = (0.55 + r.rpm * 2.1 + (r.nosOn || 0) * 0.08) * doppler;
      sound.set(v, { volume, pan, pitch });
    }
  }
  silence() {
    for (const v of this.voices) if (v) sound.stop(v);
    this.voices.length = 0;
  }

  // The contacts update gave back, put into the player's car (controllers.js's: speed along its heading, vx/vz the
  // slide): each the change in its velocity along (nx, nz)
  pushCar(car, contacts) {
    if (!car || !contacts?.length) return;
    const sn = Math.sin(car.heading), cs = Math.cos(car.heading);
    for (const k of contacts) {
      const dvx = k.nx * k.impulse, dvz = k.nz * k.impulse, along = dvx * sn + dvz * cs;
      car.speed = (car.speed || 0) + along;
      car.vx = (car.vx || 0) + dvx - sn * along;
      car.vz = (car.vz || 0) + dvz - cs * along;
    }
  }

  // night-run-props.js's tail-light trails: every rival going fast added to `out` ({ id, x, y, z, heading, speed, back,
  // lamp }, the objects kept and reused)
  trailCars(out) {
    if (!this.visible) return out;
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i], r = c.r;
      const t = this.trail[i] ??= { id: `rival${i}`, x: 0, y: 0, z: 0, heading: 0, speed: 0, back: 2.2, lamp: 0.66 };
      t.x = r.x; t.y = c.y; t.z = r.z; t.heading = r.heading; t.speed = Math.abs(r.speed);
      t.back = -c.spec.zRear - 0.05; t.lamp = c.spec.taillight?.[0] ?? 0.66;
      out.push(t);
    }
    return out;
  }

  // One of each of the field's shaders, made only to compile ahead of a race (main.js compileLater)
  toPrepare() {
    const out = [];
    for (const c of this.cars) {
      out.push(new THREE.Mesh(c.body.geometry.clone(), c.mat), new THREE.Mesh(c.wheels[0].tire.geometry.clone(), c.wheelMat));
    }
    if (this.cars.length) out.push(new THREE.Mesh(this.cars[0].decal.geometry.clone(), this.decalMat));
    for (const m of [this.shadowMesh, this.glowMesh, this.poolMesh, this.flameMesh, this.smokeMesh, this.sparkMesh]) {
      if (!m) continue;
      const k = new THREE.InstancedMesh(m.geometry.clone(), m.material, 1);
      k.setMatrixAt(0, ZERO);
      if (m.instanceColor) k.setColorAt(0, _c.setRGB(0, 0, 0));
      out.push(k);
    }
    return out;
  }

  disposeCars() {
    for (const c of this.cars) {
      c.root.removeFromParent();
      for (const g of c.geos) g.dispose();
      c.tag.remove();
    }
    this.cars = [];
    for (const m of [this.shadowMesh, this.glowMesh, this.poolMesh, this.flameMesh, this.smokeMesh, this.sparkMesh]) {
      if (!m) continue;
      m.removeFromParent(); m.geometry.dispose(); m.dispose?.();
    }
    for (const m of Object.values(this.mats || {})) m.dispose();
    this.mats = {};
    this.decalMat?.dispose(); this.decalMat = null;
    this.atlas?.dispose(); this.atlas = null;
  }

  dispose() {
    this.silence();
    this.disposeCars();
    this.group.removeFromParent();
    this.field = null;
  }
}
