// The Ann Arbor Grand Prix (student-features): the race mode (Y) run on the town's own streets, a street circuit the way
// Las Vegas runs Formula 1 down the Strip. A lap of downtown of about 2 km, anticlockwise: south down Main St from the
// gantry below Huron, east along William, north up State, west along Huron through a chicane, and back onto Main.
// While it runs the course is closed (main.js: traffic.js closeCourse, parked-cars.js keepClear, road-work.js suspend,
// as the Night Run closes its own) and walled in with concrete barriers and catch fencing; the town's own ground is
// what's driven on. It answers to everything the Monaco racetrack (racetrack.js) answers to for main.js and
// controllers.js, so the race mode's clock, its HUD and T (back on track) are the same code for both. It draws no map
// of its own (`ownMap` false): the town's maps show the lap (main.js mapSystem.raceRoute).
import * as THREE from 'three/webgpu';
import { color, mix, step, fract, floor, uv, vertexColor, select } from 'three/tsl';
import { save, load } from '../lamp-game.js';

const HALF = 5.5; // the racing surface's half width
const WALL = HALF + 0.4; // the barriers' inner faces
const BARRIER = 0.6, BARRIER_TALL = 1.05, FENCE_TALL = 3.4;
const CELL = 16; // the centre line's samples are found by 16 m squares
const BEST_KEY = 'annArborGpBest';

// The lap's points in the order driven (world: x east, z south), on the streets' centre lines from city-config.js's
// ROADS; each 90° corner is two points either side of the junction, so the line rounds it inside the junction
const LAP = [
  [-11, -160], // the line, on Main St a block below Huron
  [-14, -94], [-17, -28], [-20, 42], [-24, 150],
  [-24, 173], [-8, 191], // Turn 1: Main into William
  [44, 193], [179, 198], [350, 205], [426, 203], [590, 201],
  [612, 201], [627, 185], // Turn 2: William into State
  [626, 146], [624, 49], [621, -69], [619, -140],
  [618, -158], [602, -173], // Turn 3: State into Huron
  [369, -181], [300, -184],
  [282, -184], [268, -180.5], [252, -189.5], [238, -187], // the Huron chicane
  [194, -189], [93, -193], [16, -196],
  [-3, -195], [-10, -180] // Turn 4: Huron into Main
];
// where each stretch of the lap begins (an index into LAP), for the location label
const SECTIONS = [[0, 'Main Street straight'], [5, 'Turn 1'], [7, 'William Street'], [12, 'Turn 2'], [14, 'State Street'],
  [18, 'Turn 3'], [20, 'Huron Street'], [22, 'Huron chicane'], [26, 'Huron Street'], [29, 'Turn 4'], [30, 'Main Street straight']];

// Triangles with a colour and a uv (metres along, metres up) at each corner, made into one mesh
class Builder {
  constructor() { this.p = []; this.u = []; this.c = []; this.i = []; this._col = new THREE.Color(); }
  v(x, y, z, u = 0, w = 0, hex = 0xffffff) {
    const n = this.p.length / 3;
    this.p.push(x, y, z); this.u.push(u, w);
    this._col.setHex(hex); this.c.push(this._col.r, this._col.g, this._col.b);
    return n;
  }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  // an upright box turned `yaw` about its centre
  box(cx, cy, cz, sx, sy, sz, yaw, hex) {
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const at = (x, z) => [cx + x * cs + z * sn, cz - x * sn + z * cs];
    const hx = sx / 2, hz = sz / 2, y0 = cy - sy / 2, y1 = cy + sy / 2;
    const ring = [at(-hx, -hz), at(hx, -hz), at(hx, hz), at(-hx, hz)];
    for (let k = 0; k < 4; k++) {
      const a = ring[k], b = ring[(k + 1) % 4];
      this.quad(this.v(a[0], y0, a[1], 0, 0, hex), this.v(b[0], y0, b[1], 1, 0, hex), this.v(b[0], y1, b[1], 1, 1, hex), this.v(a[0], y1, a[1], 0, 1, hex));
    }
    const lid = ring.map(([x, z]) => this.v(x, y1, z, 0, 0, hex));
    this.quad(lid[0], lid[1], lid[2], lid[3]);
  }
  mesh(material, shadows = true) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material);
    m.castShadow = shadows; m.receiveShadow = true;
    return m;
  }
}

function materials() {
  const side = THREE.DoubleSide;
  // concrete barriers, a maize and blue band along their tops (uv: metres along, metres up)
  const barrier = new THREE.MeshStandardNodeMaterial({ side, roughness: 0.8 });
  barrier.colorNode = select(uv().y.lessThan(BARRIER_TALL - 0.28), color(0xcfcfc8),
    mix(color(0xffcb05), color(0x00274c), step(0.5, fract(uv().x.div(8)))));
  // the kerbs, red and white a metre each
  const kerb = new THREE.MeshStandardNodeMaterial({ side, roughness: 0.6 });
  kerb.colorNode = mix(color(0xc8161d), color(0xf2f2ee), step(0.5, fract(uv().x.div(2))));
  // the start line's chequers (uv in metres)
  const checker = new THREE.MeshStandardNodeMaterial({ side, roughness: 0.6 });
  checker.colorNode = mix(color(0x111111), color(0xf4f4f4), fract(floor(uv().x.div(0.45)).add(floor(uv().y.div(0.45))).mul(0.5)).mul(2));
  const paint = new THREE.MeshStandardNodeMaterial({ side, roughness: 0.6 });
  paint.colorNode = vertexColor();
  const fence = new THREE.MeshBasicNodeMaterial({ color: 0x1b1d20, transparent: true, opacity: 0.22, side, depthWrite: false });
  const lights = new THREE.MeshBasicNodeMaterial({ color: 0xff2a1a });
  return { barrier, kerb, checker, paint, fence, lights };
}

// The gantry's banner: the event's name on the beam, both faces
function bannerTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#00274c'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#ffcb05'; ctx.fillRect(0, c.height - 14, c.width, 14);
  ctx.font = '800 64px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff'; ctx.fillText('ANN ARBOR GRAND PRIX', c.width / 2, c.height / 2 - 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createStreetCircuit() {
  const group = new THREE.Group();
  group.name = 'Ann Arbor Grand Prix';
  group.visible = false;
  let N = 0, L = 0, ds = 2;
  let X, Z, TX, TZ, NX, NZ, K;
  const cells = new Map();
  const key = (cx, cz) => cx * 65536 + cz;
  const follows = new WeakMap(); // the sample each body was last nearest
  let sectionAt = []; // [sample index, name], from SECTIONS

  // --- the centre line: a Catmull-Rom through LAP, sampled every 2 m, eased --------------------------------------
  function layLine() {
    const P = LAP, n = P.length, dense = [], from = [];
    for (let i = 0; i < n; i++) {
      const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
      const m = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 0.5));
      from.push(dense.length);
      for (let j = 0; j < m; j++) {
        const t = j / m, t2 = t * t, t3 = t2 * t;
        const c = (k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3);
        dense.push([c(0), c(1)]);
      }
    }
    const S = [0];
    for (let i = 1; i < dense.length; i++) S.push(S[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
    const total = S.at(-1) + Math.hypot(dense[0][0] - dense.at(-1)[0], dense[0][1] - dense.at(-1)[1]);
    N = Math.round(total / 2);
    X = new Float64Array(N); Z = new Float64Array(N);
    for (let k = 0, j = 0; k < N; k++) {
      const s = k * total / N;
      while (j + 1 < dense.length && S[j + 1] < s) j++;
      const a = dense[j], b = dense[(j + 1) % dense.length], seg = (j + 1 < dense.length ? S[j + 1] : total) - S[j];
      const t = seg ? (s - S[j]) / seg : 0;
      X[k] = a[0] + (b[0] - a[0]) * t; Z[k] = a[1] + (b[1] - a[1]) * t;
    }
    // each section's first sample, from where its LAP point fell along the dense line
    sectionAt = SECTIONS.map(([p, name]) => [Math.round(S[from[p]] / total * N) % N, name]);
    TX = new Float64Array(N); TZ = new Float64Array(N); NX = new Float64Array(N); NZ = new Float64Array(N); K = new Float64Array(N);
    L = 0;
    for (let i = 0; i < N; i++) {
      const a = (i - 1 + N) % N, b = (i + 1) % N;
      const dx = X[b] - X[a], dz = Z[b] - Z[a], l = Math.hypot(dx, dz) || 1;
      TX[i] = dx / l; TZ[i] = dz / l;
      NX[i] = -TZ[i]; NZ[i] = TX[i];
      L += Math.hypot(X[b] - X[i], Z[b] - Z[i]);
    }
    ds = L / N;
    for (let i = 0; i < N; i++) {
      const a = (i - 3 + N) % N, b = (i + 3) % N;
      K[i] = ((TX[b] - TX[a]) * NX[i] + (TZ[b] - TZ[a]) * NZ[i]) / (6 * ds);
    }
    for (let i = 0; i < N; i++) {
      const k = key(Math.floor(X[i] / CELL), Math.floor(Z[i] / CELL));
      let list = cells.get(k);
      if (!list) cells.set(k, (list = []));
      list.push(i);
    }
  }

  // where (x, z) is along the line from sample i: across it, how far off
  function onSegment(i, x, z) {
    let best = null;
    for (const j of [(i - 1 + N) % N, i]) {
      const k = (j + 1) % N, ex = X[k] - X[j], ez = Z[k] - Z[j], l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - X[j]) * ex + (z - Z[j]) * ez) / l2));
      const px = X[j] + ex * t, pz = Z[j] + ez * t, d = Math.hypot(x - px, z - pz);
      if (!best || d < best.d) {
        const nx = NX[j] + (NX[k] - NX[j]) * t, nz = NZ[j] + (NZ[k] - NZ[j]) * t;
        best = { i: t > 0.5 ? k : j, d, lat: (x - px) * nx + (z - pz) * nz, nx, nz };
      }
    }
    return best;
  }
  // the nearest sample within a square or so, or -1
  function nearSample(x, z) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    let best = -1, bd = Infinity;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const list = cells.get(key(cx + a, cz + b));
      if (list) for (const i of list) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < bd) { bd = d; best = i; } }
    }
    return best;
  }
  // how far (x, z) is from the line (Infinity well away from it)
  function offLine(x, z) {
    const i = nearSample(x, z);
    return i < 0 ? Infinity : onSegment(i, x, z).d;
  }
  // the sample a body is nearest, followed along the lap from where it was, found afresh when it's lost
  function follow(ent, x, z) {
    let i = follows.get(ent);
    let best = -1, bd = Infinity;
    if (i != null) for (let k = -25; k <= 25; k++) { const j = (i + k + N) % N, d = (X[j] - x) ** 2 + (Z[j] - z) ** 2; if (d < bd) { bd = d; best = j; } }
    if (best < 0 || bd > (HALF + 10) ** 2) {
      best = nearSample(x, z);
      if (best < 0) { bd = Infinity; for (let j = 0; j < N; j += 2) { const d = (X[j] - x) ** 2 + (Z[j] - z) ** 2; if (d < bd) { bd = d; best = j; } } }
    }
    follows.set(ent, best);
    return best;
  }

  // --- what's put down on the streets ------------------------------------------------------------------------------
  // `groundHeight(x, z)`: the town's ground (terrain.js), which the street circuit is driven on
  function build(groundHeight) {
    layLine();
    const M = materials();
    const y = (x, z) => groundHeight(x, z);
    // the barriers, both sides all the way round (shutting the cross streets off), a catch fence over each
    const Bw = new Builder(), F = new Builder(), Posts = new Builder();
    for (const s of [-1, 1]) {
      let along = 0;
      for (let i = 0; i <= N; i++) {
        const a = i % N, b = (i + 1) % N;
        if (i === N) break;
        const ax = X[a] + NX[a] * WALL * s, az = Z[a] + NZ[a] * WALL * s, bx = X[b] + NX[b] * WALL * s, bz = Z[b] + NZ[b] * WALL * s;
        const aox = ax + NX[a] * BARRIER * s, aoz = az + NZ[a] * BARRIER * s, box = bx + NX[b] * BARRIER * s, boz = bz + NZ[b] * BARRIER * s;
        const len = Math.hypot(bx - ax, bz - az), ya = y(ax, az) - 0.25, yb = y(bx, bz) - 0.25;
        const u0 = along, u1 = along + len, T = BARRIER_TALL + 0.25;
        // inner face, top, outer face
        Bw.quad(Bw.v(ax, ya, az, u0, 0), Bw.v(bx, yb, bz, u1, 0), Bw.v(bx, yb + T, bz, u1, BARRIER_TALL), Bw.v(ax, ya + T, az, u0, BARRIER_TALL));
        Bw.quad(Bw.v(ax, ya + T, az, u0, BARRIER_TALL), Bw.v(bx, yb + T, bz, u1, BARRIER_TALL), Bw.v(box, yb + T, boz, u1, BARRIER_TALL), Bw.v(aox, ya + T, aoz, u0, BARRIER_TALL));
        Bw.quad(Bw.v(aox, ya, aoz, u0, 0), Bw.v(box, yb, boz, u1, 0), Bw.v(box, yb + T, boz, u1, BARRIER_TALL), Bw.v(aox, ya + T, aoz, u0, BARRIER_TALL));
        // the fence: a pane over the barrier's outer edge, a post every few metres
        const fa = ya + T, fb = yb + T;
        F.quad(F.v(aox, fa, aoz), F.v(box, fb, boz), F.v(box, fb + FENCE_TALL, boz), F.v(aox, fa + FENCE_TALL, aoz));
        if (a % 3 === 0) Posts.box(aox, fa + FENCE_TALL / 2, aoz, 0.08, FENCE_TALL, 0.08, 0, 0x55585c);
        along = u1;
      }
    }
    group.add(Bw.mesh(M.barrier), Posts.mesh(M.paint));
    const fence = F.mesh(M.fence, false);
    fence.renderOrder = 2;
    group.add(fence);

    // kerbs on the inside of each corner, and the white lines along both edges
    const Kb = new Builder(), P = new Builder();
    let kerbAlong = 0;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      for (const s of [-1, 1]) {
        const line = (r0, r1, B, u0, u1, hex) => {
          const p = (k, r) => [X[k] + NX[k] * r * s, Z[k] + NZ[k] * r * s];
          const [a0x, a0z] = p(i, r0), [a1x, a1z] = p(i, r1), [b0x, b0z] = p(j, r0), [b1x, b1z] = p(j, r1);
          B.quad(B.v(a0x, y(a0x, a0z) + 0.07, a0z, u0, 0, hex), B.v(b0x, y(b0x, b0z) + 0.07, b0z, u1, 0, hex),
            B.v(b1x, y(b1x, b1z) + 0.07, b1z, u1, 1, hex), B.v(a1x, y(a1x, a1z) + 0.07, a1z, u0, 1, hex));
        };
        line(HALF - 0.32, HALF - 0.16, P, 0, 0, 0xf2f2ee);
        // (the corner's inside is the side the line turns to: K's sign against the side)
        if (Math.abs(K[i]) > 1 / 70 && Math.sign(K[i]) === s) line(HALF - 1.0, WALL - 0.05, Kb, kerbAlong, kerbAlong + ds, 0);
      }
      if (Math.abs(K[i]) > 1 / 70) kerbAlong += ds;
    }
    group.add(Kb.mesh(M.kerb, false), P.mesh(M.paint, false));

    // the start line's chequers, the grid's slots behind it, and the gantry over it
    {
      const C = new Builder(), G = new Builder();
      const i = 0, cx = X[i], cz = Z[i], h = y(cx, cz) + 0.08;
      const across = (r, d) => [cx + NX[i] * r + TX[i] * d, cz + NZ[i] * r + TZ[i] * d];
      const corners = [across(-HALF, -0.6), across(HALF, -0.6), across(HALF, 0.6), across(-HALF, 0.6)];
      C.quad(...corners.map(([x, z], k) => C.v(x, h, z, k === 1 || k === 2 ? HALF * 2 : 0, k >= 2 ? 1.2 : 0)));
      group.add(C.mesh(M.checker, false));
      // ten slots, two by two, staggered, from 8 m behind the line
      for (let k = 0; k < 10; k++) {
        const d = -8 - k * 8, r = (k % 2 ? 1 : -1) * HALF * 0.45, [sx, sz] = across(r, d), yaw = Math.atan2(TX[i], TZ[i]);
        G.box(sx, y(sx, sz) + 0.05, sz, 2.2, 0.04, 0.18, yaw, 0xf2f2ee);
      }
      group.add(G.mesh(M.paint, false));
      // the gantry: two posts outside the barriers, a beam with the event's name, five red lights under it
      const Gt = new Builder(), yaw = Math.atan2(TX[i], TZ[i]), postR = WALL + BARRIER + 0.6, beamY = h + 6.2;
      for (const s of [-1, 1]) { const [px, pz] = across(postR * s, 0); Gt.box(px, h + 3.4, pz, 0.45, 6.9, 0.45, yaw, 0x2b2e33); }
      const [bx, bz] = across(0, 0);
      Gt.box(bx, beamY + 0.6, bz, postR * 2 + 0.6, 0.35, 0.5, yaw, 0x2b2e33);
      group.add(Gt.mesh(M.paint));
      // (a face each way, so the name reads the right way round from both sides)
      const bannerGeo = new THREE.PlaneGeometry(postR * 2, postR * 2 / 8), bannerMat = new THREE.MeshBasicNodeMaterial({ map: bannerTexture() });
      for (const way of [-1, 1]) {
        const banner = new THREE.Mesh(bannerGeo, bannerMat);
        banner.position.set(bx + TX[i] * 0.05 * way, beamY + 0.6 + postR / 8 + 0.2, bz + TZ[i] * 0.05 * way);
        banner.rotation.y = way < 0 ? yaw + Math.PI : yaw;
        group.add(banner);
      }
      const lamps = new Builder();
      for (let k = -2; k <= 2; k++) { const [lx, lz] = across(k * 1.0, 0); lamps.box(lx, beamY, lz, 0.55, 0.55, 0.3, yaw, 0xffffff); }
      group.add(lamps.mesh(M.lights, false));
    }
    group.updateMatrixWorld(true);
    circuit.route = [];
    for (let i = 0; i <= N; i += 4) circuit.route.push({ x: X[i % N], z: Z[i % N] });
    circuit.route.push({ x: X[0], z: Z[0] });
    circuit.built = true;
  }

  const circuit = {
    group, built: false, active: false, ownMap: false, closes: true, route: null,
    title: 'Ann Arbor Grand Prix',
    build,
    // the race's own ground: none (the town's is driven on)
    top() { return null; },
    // between the barriers (or just at them), while the race is on: kept inside them, nothing of the town's
    holds(x, z) { return this.active && this.built && offLine(x, z) < WALL + 1.2; },
    // near enough the lap to be cleared off it for the race: parked cars, road work, the people on its sidewalks
    near(x, z) { return this.built && offLine(x, z) < WALL + 7; },
    // a stretch of street the lap runs along (each of five points along it near the line, and running its way)
    onRoad(ax, az, bx, bz) {
      if (!this.built) return false;
      const len = Math.hypot(bx - ax, bz - az);
      if (!(len > 1)) return false;
      const ux = (bx - ax) / len, uz = (bz - az) / len;
      for (const k of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        const px = ax + (bx - ax) * k, pz = az + (bz - az) * k, i = nearSample(px, pz);
        if (i < 0) return false;
        const o = onSegment(i, px, pz);
        if (o.d > 9 || Math.abs(ux * TX[o.i] + uz * TZ[o.i]) < 0.9) return false;
      }
      return true;
    },
    // a body kept inside the barriers: pushed back off them, and a car's way into them taken off its speed
    keepOn(pos, radius, car, entity, cm) {
      const o = onSegment(follow(entity || pos, pos.x, pos.z), pos.x, pos.z);
      const lim = WALL - 0.15 - radius * 0.7;
      if (Math.abs(o.lat) <= lim) return;
      const s = Math.sign(o.lat), push = Math.abs(o.lat) - lim;
      pos.x -= o.nx * push * s; pos.z -= o.nz * push * s;
      if (!car || !Number.isFinite(car.speed)) return;
      const sn = Math.sin(car.heading), cs = Math.cos(car.heading);
      const vx = sn * car.speed + (car.vx || 0), vz = cs * car.speed + (car.vz || 0);
      const into = (vx * o.nx + vz * o.nz) * s;
      if (into <= 0) return;
      const tx = vx - o.nx * s * into, tz = vz - o.nz * s * into;
      car.speed = (sn * tx + cs * tz) * 0.97;
      car.vx = car.vz = 0;
      cm?.feelHit?.(into);
    },
    // the start: on the grid's first slot, behind the line, facing along the lap
    start() {
      const i = N - 5, o = -HALF * 0.45;
      return { x: X[i] + NX[i] * o, z: Z[i] + NZ[i] * o, heading: Math.atan2(TX[i], TZ[i]) };
    },
    // back on the lap at the nearest point of it, facing along it
    nearest(x, z, ent) {
      const i = follow(ent || this, x, z);
      return { x: X[i], z: Z[i], heading: Math.atan2(TX[i], TZ[i]) };
    },
    // the stretch of the lap, for the location label
    placeLabel(x, z, ent) {
      const i = follow(ent || this, x, z);
      let name = sectionAt[0][1];
      for (const [at, n] of sectionAt) if (i >= at) name = n;
      return `Ann Arbor Grand Prix · ${name}`;
    },

    // --- the clock (racetrack.js's): a lap counts once the car has come all the way round to the line again ---
    lap: { armed: false, t: 0, run: 0, prev: null, n: 0, last: null, splits: [], kind: null },
    restart() { Object.assign(this.lap, { armed: false, t: 0, run: 0, prev: null, n: 0, last: null, splits: [] }); },
    best(kind) { return (load(BEST_KEY) || {})[kind] || null; },
    update(dt, car, kind, driving) {
      const lap = this.lap;
      if (!driving) { lap.armed = false; lap.prev = null; return null; }
      if (lap.kind !== kind) { lap.kind = kind; lap.armed = false; }
      const i = follow(car, car.position.x, car.position.z);
      if (lap.prev == null) { lap.prev = i; return null; }
      let d = i - lap.prev;
      if (d > N / 2) d -= N; else if (d < -N / 2) d += N;
      const crossed = d > 0 && lap.prev > N * 0.75 && i < N * 0.25;
      lap.prev = i;
      if (lap.armed) lap.t += dt;
      lap.run += d;
      if (crossed && (!lap.armed || lap.run >= N * 0.9)) {
        const was = lap.armed ? lap.t : null, splits = lap.splits;
        Object.assign(lap, { armed: true, t: 0, run: 0, splits: [] });
        if (was == null) return { type: 'start' };
        lap.n++; lap.last = was;
        const all = load(BEST_KEY) || {}, best = all[kind];
        const isBest = !best || was < best.time;
        if (isBest) { all[kind] = { time: was, splits }; save(BEST_KEY, all); }
        return { type: 'lap', time: was, best: isBest, delta: best ? was - best.time : null };
      }
      if (lap.armed) for (const k of [1, 2]) {
        if (lap.splits.length === k - 1 && lap.run >= N * k / 3) {
          lap.splits.push(lap.t);
          const best = this.best(kind)?.splits?.[k - 1];
          return { type: 'sector', n: k, delta: best != null ? lap.t - best : null };
        }
      }
      return null;
    },
    // the lap's length (m), for the start notice
    get length() { return L; }
  };
  return circuit;
}
