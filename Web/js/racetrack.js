// Lamp: the racetrack: the Circuit de Monaco (data/monaco.json, from OpenStreetMap: the lap, the buildings, coast and
// piers round it), laid out far off past the countryside and the camera's reach of the town, and driven alone against
// the clock (main.js travelBy('track')). Its own ground, sea, armco, kerbs, tunnel, harbour and hills; the ground under
// it and its walls are the controller's there (controllers.js getGroundHeight, resolveHorizontalCollision)
import * as THREE from 'three/webgpu';
import { float, color, uv, vertexColor, fract, floor, step, mix, abs, hash, select } from 'three/tsl';
import { save, load } from '../lamp-game.js';

const ORIGIN = { x: 90000, z: 0 }; // past the countryside (outskirts.js), out of the camera's 60 km reach of the town
const HALF = 5.5; // the road's half width
const WALL = HALF + 0.35; // the armco's line
const ARMCO = 1.0, TUNNEL_ROOF = 6.8, HOTEL_TOP = 26, HOTEL_WIDE = 16;
const CELL = 16; // the centre line's samples are found by 16 m squares
const GRID = 8; // the ground's spacing
const LAP_SOURCE = 3312; // the lap's length as data/monaco.json draws it, which CORNERS are measured along
const CORNERS = [[0, 'Boulevard Albert 1er'], [140, 'Sainte Dévote'], [260, 'Beau Rivage'], [560, 'Massenet'],
  [720, 'Casino'], [930, 'Mirabeau Haute'], [1150, 'Grand Hotel Hairpin'], [1360, 'Mirabeau Bas'], [1440, 'Portier'],
  [2083, 'Nouvelle Chicane'], [2169, 'Tabac'], [2304, 'Piscine'], [2860, 'La Rascasse'], [2990, 'Anthony Noghès'],
  [3100, 'Boulevard Albert 1er']];
const PALETTE = [0xefe3c8, 0xe9cfa8, 0xf2d4c2, 0xdcb48c, 0xf5efe4, 0xe7c79a, 0xd99d7a, 0xc9b89a, 0xf0e6d2, 0xe8d9b5];
const ROOFS = [0x8f8a82, 0xa9573a, 0x7d7a74];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const _a = new THREE.Color(), _b = new THREE.Color();
const rand = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// Triangles with a colour and uv at each corner, made into one mesh
class Builder {
  constructor() { this.p = []; this.u = []; this.c = []; this.i = []; this._col = new THREE.Color(); }
  v(x, y, z, u = 0, w = 0, hex = 0xffffff) {
    const n = this.p.length / 3;
    this.p.push(x, y, z); this.u.push(u, w);
    this._col.setHex(hex); this.c.push(this._col.r, this._col.g, this._col.b);
    return n;
  }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  tri(a, b, c) { this.i.push(a, b, c); }
  // a box, turned `yaw` about its centre's upright
  box(cx, cy, cz, sx, sy, sz, yaw, hex) {
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const at = (x, z) => [cx + x * cs + z * sn, cz - x * sn + z * cs];
    const hx = sx / 2, hz = sz / 2, y0 = cy - sy / 2, y1 = cy + sy / 2;
    const ring = [at(-hx, -hz), at(hx, -hz), at(hx, hz), at(-hx, hz)];
    this.prism(ring, y0, y1, hex, hex);
  }
  // a ring [x, z] stood up from y0 to y1, with a lid
  prism(ring, y0, y1, side, top, bottomScale = 1) {
    let cx = 0, cz = 0;
    for (const [x, z] of ring) { cx += x; cz += z; }
    cx /= ring.length; cz /= ring.length;
    const low = ring.map(([x, z]) => [cx + (x - cx) * bottomScale, cz + (z - cz) * bottomScale]);
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k], b = ring[(k + 1) % ring.length], la = low[k], lb = low[(k + 1) % ring.length];
      this.quad(this.v(la[0], y0, la[1], 0, 0, side), this.v(lb[0], y0, lb[1], 1, 0, side), this.v(b[0], y1, b[1], 1, 1, side), this.v(a[0], y1, a[1], 0, 1, side));
    }
    const lid = ring.map(([x, z]) => this.v(x, y1, z, -1, -1, top));
    for (let k = 1; k + 1 < ring.length; k++) this.tri(lid[0], lid[k], lid[k + 1]);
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
  // asphalt with a fine grain, and the white lines along its edges
  const road = new THREE.MeshStandardNodeMaterial({ side, roughness: 0.88, metalness: 0 });
  {
    const across = abs(uv().y.sub(0.5)).mul(HALF * 2);
    const grain = hash(floor(uv().x.mul(5)).add(floor(across.mul(5)).mul(1031))).mul(0.05);
    const line = step(HALF - 0.28, across).mul(step(across, HALF - 0.1));
    road.colorNode = mix(color(0x303236).add(grain), color(0xeeeeea), line);
  }
  // the kerbs, red and white a metre each
  const kerb = new THREE.MeshStandardNodeMaterial({ side, roughness: 0.6 });
  kerb.colorNode = mix(color(0xc8161d), color(0xf2f2ee), step(0.5, fract(uv().x.div(2))));
  // armco below, a band of red and white boards over it, the tunnel's concrete higher up
  const wall = new THREE.MeshStandardNodeMaterial({ side, roughness: 0.45, metalness: 0.35 });
  {
    const v = uv().y;
    const armco = mix(color(0xa3a9ae), color(0x6f757a), step(0.5, fract(v.mul(6.5))).mul(0.55));
    const board = mix(color(0xc8161d), color(0xf3f3f0), step(0.5, fract(uv().x.div(24))));
    wall.colorNode = select(v.lessThan(0.78), armco, select(v.lessThan(ARMCO + 0.02), board, color(0xb9b2a5)));
  }
  // walls with rows of windows (uv: metres along and up a wall; a roof's is -1)
  const building = new THREE.MeshStandardNodeMaterial({ side, roughness: 0.82 });
  {
    const u = uv().x, v = uv().y;
    const fu = fract(u.div(3.1)), fv = fract(v.div(3.2));
    const pane = step(0, v).mul(step(1.2, v)).mul(step(0.28, fu)).mul(step(fu, 0.74)).mul(step(0.3, fv)).mul(step(fv, 0.82));
    building.colorNode = mix(vertexColor(), color(0x26323c), pane);
    building.roughnessNode = mix(float(0.85), float(0.18), pane);
  }
  const plain = new THREE.MeshStandardNodeMaterial({ side, roughness: 0.9 });
  plain.colorNode = vertexColor();
  const paint = new THREE.MeshStandardNodeMaterial({ side, roughness: 0.55 });
  paint.colorNode = vertexColor();
  // the start line's chequers (uv in metres)
  const checker = new THREE.MeshStandardNodeMaterial({ side, roughness: 0.6 });
  checker.colorNode = mix(color(0x111111), color(0xf4f4f4), fract(floor(uv().x.div(0.45)).add(floor(uv().y.div(0.45))).mul(0.5)).mul(2));
  const lamp = new THREE.MeshBasicNodeMaterial({ color: 0xfff0c8, side });
  const sea = new THREE.MeshStandardNodeMaterial({ color: 0x1b5876, roughness: 0.1, metalness: 0.05 });
  return { road, kerb, wall, building, plain, paint, checker, lamp, sea };
}

export function createRacetrack() {
  const group = new THREE.Group();
  group.visible = false;
  group.position.set(ORIGIN.x, 0, ORIGIN.z);
  let N = 0, L = 0, Y0 = 0, ds = 2;
  let X, Z, E, TX, TZ, NX, NZ, K, TUN;
  const cells = new Map();
  const key = (cx, cz) => cx * 65536 + cz;
  let ground = null; // { x0, z0, cols, rows, h }
  let box = null; // the ground's bounds, local
  const follows = new WeakMap(); // the sample each body was last nearest

  // --- the centre line -----------------------------------------------------------------------------------------
  function layLine(data) {
    const P = data.pts, EL = data.elev, T = data.tunnel, n = P.length;
    const dense = [];
    for (let i = 0; i < n; i++) {
      const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
      const m = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 0.5));
      for (let j = 0; j < m; j++) {
        const t = j / m, t2 = t * t, t3 = t2 * t;
        const c = (k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3);
        dense.push([c(0), c(1), EL[i] + (EL[(i + 1) % n] - EL[i]) * t, T[i]]);
      }
    }
    const S = [0];
    for (let i = 1; i < dense.length; i++) S.push(S[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
    const total = S.at(-1) + Math.hypot(dense[0][0] - dense.at(-1)[0], dense[0][1] - dense.at(-1)[1]);
    N = Math.round(total / 2);
    X = new Float64Array(N); Z = new Float64Array(N); E = new Float64Array(N); TUN = new Uint8Array(N);
    for (let k = 0, j = 0; k < N; k++) {
      const s = k * total / N;
      while (j + 1 < dense.length && S[j + 1] < s) j++;
      const a = dense[j], b = dense[(j + 1) % dense.length], seg = (j + 1 < dense.length ? S[j + 1] : total) - S[j];
      const t = seg ? (s - S[j]) / seg : 0;
      X[k] = a[0] + (b[0] - a[0]) * t; Z[k] = a[1] + (b[1] - a[1]) * t; E[k] = a[2] + (b[2] - a[2]) * t; TUN[k] = a[3];
    }
    // the map's kinks eased out, and the climbs and falls eased more
    const relax = (A, passes) => {
      const B = new Float64Array(N);
      for (let p = 0; p < passes; p++) {
        for (let i = 0; i < N; i++) B[i] = 0.25 * A[(i - 1 + N) % N] + 0.5 * A[i] + 0.25 * A[(i + 1) % N];
        A.set(B);
      }
    };
    relax(X, 4); relax(Z, 4); relax(E, 30);
    // the tunnel as one run
    let first = -1, last = -1;
    for (let i = 0; i < N; i++) if (TUN[i]) { if (first < 0) first = i; last = i; }
    if (first >= 0) for (let i = first; i <= last; i++) TUN[i] = 1;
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

  // where (x, z) (local) is along the line from sample i: across it, its height, how far off
  function onSegment(i, x, z) {
    let best = null;
    for (const j of [(i - 1 + N) % N, i]) {
      const k = (j + 1) % N, ex = X[k] - X[j], ez = Z[k] - Z[j], l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - X[j]) * ex + (z - Z[j]) * ez) / l2));
      const px = X[j] + ex * t, pz = Z[j] + ez * t, d = Math.hypot(x - px, z - pz);
      if (!best || d < best.d) {
        const nx = NX[j] + (NX[k] - NX[j]) * t, nz = NZ[j] + (NZ[k] - NZ[j]) * t;
        best = { i: t > 0.5 ? k : j, d, lat: (x - px) * nx + (z - pz) * nz, nx, nz, y: E[j] + (E[k] - E[j]) * t };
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
  // the nearest sample anywhere, the slow way (the ground's making)
  function farSample(x, z) {
    let best = 0, bd = Infinity;
    for (let i = 0; i < N; i += 3) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < bd) { bd = d; best = i; } }
    return [best, Math.sqrt(bd)];
  }

  // --- the ground ----------------------------------------------------------------------------------------------
  function layGround(data, B) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < N; i++) { minX = Math.min(minX, X[i]); maxX = Math.max(maxX, X[i]); minZ = Math.min(minZ, Z[i]); maxZ = Math.max(maxZ, Z[i]); }
    const x0 = minX - 450, z0 = minZ - 1300, cols = Math.ceil((maxX + 450 - x0) / GRID) + 1, rows = Math.ceil((maxZ + 400 - z0) / GRID) + 1;
    box = { minX: x0, maxX: x0 + (cols - 1) * GRID, minZ: z0, maxZ: z0 + (rows - 1) * GRID };
    const segs = [];
    for (const line of data.coast) for (let k = 0; k + 1 < line.length; k++) segs.push([line[k][0], line[k][1], line[k + 1][0], line[k + 1][1]]);
    const h = new Float32Array(cols * rows), land = new Uint8Array(cols * rows);
    const ids = new Array(cols * rows);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = x0 + c * GRID, z = z0 + r * GRID, at = r * cols + c;
      let dT, y;
      const ni = nearSample(x, z);
      if (ni >= 0) { const o = onSegment(ni, x, z); dT = o.d; y = o.y; } else { const [fi, fd] = farSample(x, z); dT = fd; y = E[fi]; }
      // the coast: OpenStreetMap draws it with the land on its left (on the right here, where z runs south)
      let bd = Infinity, side = 1;
      for (const [ax, az, bx, bz] of segs) {
        const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
        const d = (x - ax - ex * t) ** 2 + (z - az - ez * t) ** 2;
        if (d < bd) { bd = d; side = ex * (z - az) - ez * (x - ax); }
      }
      const dC = Math.sqrt(bd), isLand = side < 0 || dT < HALF + 6 || !segs.length;
      land[at] = isLand ? 1 : 0;
      let hex;
      if (!isLand) { y = -3; hex = 0x40504a; }
      else if (dT < HALF + 3) { y -= 0.35; hex = 0x9d978c; }
      else {
        const rise = smooth(25, 140, dT) * Math.min(160, Math.max(0, dT - 25) * 0.22) * smooth(12, 90, dC);
        y += 0.12 + rise;
        // gardens and pines over the hillside, the town's stone between them, paving by the road
        const n = 0.5 + 0.25 * Math.sin(x * 0.021 + Math.sin(z * 0.013) * 2) + 0.25 * Math.sin(z * 0.017 - x * 0.006);
        _a.setHex(0x4f6a38).lerp(_b.setHex(0xa59c88), smooth(0.35, 0.75, n)).lerp(_b.setHex(0x9d978c), 1 - smooth(14, 30, dT));
        hex = _a.getHex();
      }
      h[at] = y;
      ids[at] = B.v(x, Y0 + y, z, 0, 0, hex);
    }
    for (let r = 0; r + 1 < rows; r++) for (let c = 0; c + 1 < cols; c++) {
      const a = r * cols + c;
      B.quad(ids[a], ids[a + cols], ids[a + cols + 1], ids[a + 1]);
    }
    ground = { x0, z0, cols, rows, h, land };
  }
  function groundAt(x, z) {
    const g = ground;
    const fx = Math.min(g.cols - 1.001, Math.max(0, (x - g.x0) / GRID)), fz = Math.min(g.rows - 1.001, Math.max(0, (z - g.z0) / GRID));
    const c = Math.floor(fx), r = Math.floor(fz), ax = fx - c, az = fz - r, i = r * g.cols + c, h = g.h;
    return (h[i] * (1 - ax) + h[i + 1] * ax) * (1 - az) + (h[i + g.cols] * (1 - ax) + h[i + g.cols + 1] * ax) * az;
  }
  const landAt = (x, z) => {
    const g = ground, c = Math.round((x - g.x0) / GRID), r = Math.round((z - g.z0) / GRID);
    return c >= 0 && r >= 0 && c < g.cols && r < g.rows && g.land[r * g.cols + c];
  };

  // an edge of the road `o` metres across (+ toward the line's left normal), its loops in tight bends pulled tight
  function edgeLine(o) {
    const ex = new Float64Array(N), ez = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      let x = X[i] + NX[i] * o, z = Z[i] + NZ[i] * o;
      if (i > 0 && (x - ex[i - 1]) * TX[i] + (z - ez[i - 1]) * TZ[i] < 0.02) { x = ex[i - 1]; z = ez[i - 1]; }
      ex[i] = x; ez[i] = z;
    }
    return [ex, ez];
  }
  // strips between edge lines along the lap (or a run of it), each row [[ex, ez], height above the road, v]
  function ribbon(B, rows, hex, from = 0, to = N, lift = (i, k) => rows[k][1]) {
    const loop = from === 0 && to === N;
    const ids = [];
    for (let i = from; i < to; i++) ids.push(rows.map(([[ex, ez], , v], k) => B.v(ex[i], Y0 + E[i] + lift(i, k), ez[i], i * ds, v, hex)));
    if (loop) ids.push(ids[0]);
    for (let j = 0; j + 1 < ids.length; j++) for (let k = 0; k + 1 < rows.length; k++) B.quad(ids[j][k], ids[j][k + 1], ids[j + 1][k + 1], ids[j + 1][k]);
  }

  // --- what's built ---------------------------------------------------------------------------------------------
  function build(data, base) {
    Y0 = base;
    layLine(data);
    const M = materials();
    const parts = [];
    // the ground and the sea
    const G = new Builder();
    layGround(data, G);
    parts.push(G.mesh(M.plain, false));
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000), M.sea);
    sea.rotation.x = -Math.PI / 2;
    sea.position.set((box.minX + box.maxX) / 2, Y0, (box.minZ + box.maxZ) / 2);
    sea.receiveShadow = true;
    parts.push(sea);

    // the road, edge to edge, a little above the ground under it
    const left = edgeLine(-HALF), mid = [X, Z], right = edgeLine(HALF);
    const R = new Builder();
    ribbon(R, [[left, 0.02, 0], [mid, 0.02, 0.5], [right, 0.02, 1]], 0xffffff);
    parts.push(R.mesh(M.road, false));

    // the kerbs, on the inside of the bends
    const KB = new Builder();
    for (const sign of [-1, 1]) {
      const inner = edgeLine(sign * (HALF - 1.1)), outer = edgeLine(sign * (HALF + 0.15));
      let run = -1;
      for (let i = 0; i <= N; i++) {
        const on = i < N && K[i] * sign > 1 / 55;
        if (on && run < 0) run = i;
        if (!on && run >= 0) { if (i - run > 2) ribbon(KB, [[inner, 0.04, 0], [outer, 0.07, 1]], 0xffffff, Math.max(0, run - 2), Math.min(N, i + 2)); run = -1; }
      }
    }
    parts.push(KB.mesh(M.kerb, false));

    // the armco on both sides (up to the roof in the tunnel), and the debris fence's posts and cables over it
    const W = new Builder(), F = new Builder();
    for (const sign of [-1, 1]) {
      const line = edgeLine(sign * WALL);
      const top = (i) => (TUN[i] ? TUNNEL_ROOF : ARMCO);
      ribbon(W, [[line, -0.4, -0.4], [line, ARMCO, ARMCO]], 0xffffff);
      ribbon(W, [[line, ARMCO, ARMCO], [line, TUNNEL_ROOF, TUNNEL_ROOF]], 0xffffff, 0, N, (i, k) => (k ? top(i) : ARMCO));
      for (let i = 0; i < N; i += 3) {
        if (TUN[i]) continue;
        F.box(line[0][i] - NX[i] * sign * 0.05, Y0 + E[i] + ARMCO + 1.2, line[1][i] - NZ[i] * sign * 0.05, 0.07, 2.4, 0.07, 0, 0x3c4045);
      }
      for (const hgt of [2.1, 3.3]) ribbon(F, [[line, hgt, 0], [line, hgt + 0.04, 0]], 0x3c4045, 0, N, (i, k) => (TUN[i] ? ARMCO - 0.05 : hgt + k * 0.04));
    }
    parts.push(W.mesh(M.wall), F.mesh(M.paint));

    // the tunnel: its ceiling and lamps, and the hotel over it
    let ta = -1, tb = -1;
    for (let i = 0; i < N; i++) if (TUN[i]) { if (ta < 0) ta = i; tb = i + 1; }
    if (ta >= 0) {
      const T = new Builder(), lamps = new Builder();
      const a = edgeLine(-WALL), b = edgeLine(WALL), oa = edgeLine(-WALL - HOTEL_WIDE), ob = edgeLine(WALL + HOTEL_WIDE);
      ribbon(T, [[a, TUNNEL_ROOF, 0], [b, TUNNEL_ROOF, 0]], 0x5a5650, ta, tb);
      const cream = 0xeadcc0;
      ribbon(T, [[oa, -1, -1], [oa, HOTEL_TOP, HOTEL_TOP]], cream, ta, tb);
      ribbon(T, [[ob, -1, -1], [ob, HOTEL_TOP, HOTEL_TOP]], cream, ta, tb);
      ribbon(T, [[oa, HOTEL_TOP, -1], [ob, HOTEL_TOP, -1]], 0x8f8a82, ta, tb);
      // its two faces, with the tunnel's mouth in them
      for (const i of [ta, tb - 1]) {
        const y = Y0 + E[i];
        const at = (o) => [X[i] + NX[i] * o, Z[i] + NZ[i] * o];
        const face = (o0, o1, h0, h1) => {
          const [x0, z0] = at(o0), [x1, z1] = at(o1);
          T.quad(T.v(x0, y + h0, z0, o0, h0, cream), T.v(x1, y + h0, z1, o1, h0, cream), T.v(x1, y + h1, z1, o1, h1, cream), T.v(x0, y + h1, z0, o0, h1, cream));
        };
        face(-WALL - HOTEL_WIDE, WALL + HOTEL_WIDE, TUNNEL_ROOF, HOTEL_TOP);
        face(-WALL - HOTEL_WIDE, -WALL, -1, TUNNEL_ROOF);
        face(WALL, WALL + HOTEL_WIDE, -1, TUNNEL_ROOF);
      }
      for (let i = ta; i < tb; i += 3) lamps.box(X[i], Y0 + E[i] + TUNNEL_ROOF - 0.08, Z[i], 0.5, 0.06, 2.2, Math.atan2(TX[i], TZ[i]), 0xffffff);
      parts.push(T.mesh(M.building), lamps.mesh(M.lamp, false));
    }

    // the start line and the grid's slots behind it
    const S = new Builder();
    {
      const y = Y0 + E[0] + 0.04;
      const at = (i, o) => [X[i] + NX[i] * o, Z[i] + NZ[i] * o];
      const [a0x, a0z] = at(0, -HALF), [a1x, a1z] = at(0, HALF);
      const bx = TX[0] * 1.35, bz = TZ[0] * 1.35;
      S.quad(S.v(a0x, y, a0z, 0, 0), S.v(a1x, y, a1z, 0, HALF * 2), S.v(a1x + bx, y, a1z + bz, 1.35, HALF * 2), S.v(a0x + bx, y, a0z + bz, 1.35, 0));
    }
    parts.push(S.mesh(M.checker, false));
    const P = new Builder();
    for (let slot = 0; slot < 10; slot++) {
      const i = (N - 4 - slot * 4) % N, o = slot % 2 ? 2.2 : -2.2;
      P.box(X[i] + NX[i] * o, Y0 + E[i] + 0.035, Z[i] + NZ[i] * o, 2.6, 0.02, 0.18, Math.atan2(TX[i], TZ[i]) + Math.PI / 2, 0xf4f4f0);
    }
    parts.push(P.mesh(M.paint, false));

    // Monaco's buildings, kept clear of the road
    const H = new Builder();
    for (const [n, b] of data.buildings.entries()) {
      const ring = b.p;
      let clear = true;
      for (let k = 0; k < ring.length && clear; k++) {
        const [ax, az] = ring[k], [bx, bz] = ring[(k + 1) % ring.length];
        const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 3));
        for (let s = 0; s < steps && clear; s++) {
          const x = ax + (bx - ax) * s / steps, z = az + (bz - az) * s / steps;
          const i = nearSample(x, z);
          if (i >= 0 && onSegment(i, x, z).d < WALL + 2.5) clear = false;
          if (TUN[i] && onSegment(i, x, z).d < WALL + HOTEL_WIDE + 1) clear = false;
        }
      }
      if (!clear) continue;
      let cx = 0, cz = 0;
      for (const [x, z] of ring) { cx += x; cz += z; }
      cx /= ring.length; cz /= ring.length;
      if (!landAt(cx, cz)) continue;
      let low = Infinity, high = -Infinity;
      for (const [x, z] of ring) { const g = groundAt(x, z); low = Math.min(low, g); high = Math.max(high, g); }
      const tall = b.h > 0 ? b.h : 12 + rand(n) * 24;
      const y0 = Y0 + low - 1.5, y1 = Y0 + high + tall;
      const hex = PALETTE[Math.floor(rand(n + 0.5) * PALETTE.length)], roof = ROOFS[Math.floor(rand(n + 0.25) * ROOFS.length)];
      let along = 0;
      for (let k = 0; k < ring.length; k++) {
        const [ax, az] = ring[k], [bx, bz] = ring[(k + 1) % ring.length], len = Math.hypot(bx - ax, bz - az);
        H.quad(H.v(ax, y0, az, along, y0 - Y0 - high, hex), H.v(bx, y0, bz, along + len, y0 - Y0 - high, hex),
          H.v(bx, y1, bz, along + len, tall, hex), H.v(ax, y1, az, along, tall, hex));
        along += len;
      }
      const flat = ring.map(([x, z]) => new THREE.Vector2(x, z));
      const lid = ring.map(([x, z]) => H.v(x, y1, z, -1, -1, roof));
      for (const [a, b2, c] of THREE.ShapeUtils.triangulateShape(flat, [])) H.tri(lid[a], lid[b2], lid[c]);
    }
    parts.push(H.mesh(M.building));

    // yachts moored in the harbour, along the quays
    const Y = new Builder(), moored = [];
    for (let r = 0; r < ground.rows && moored.length < 70; r += 2) for (let c = 0; c < ground.cols && moored.length < 70; c += 2) {
      const x = ground.x0 + c * GRID + (rand(r * 977 + c) - 0.5) * 6, z = ground.z0 + r * GRID + (rand(c * 613 + r) - 0.5) * 6;
      if (landAt(x, z) || rand(r * 31 + c * 17) > 0.35) continue;
      const [, dT] = farSample(x, z);
      if (dT > 260) continue;
      // only near a quay: land within 30 m
      let near = false;
      for (let a = 0; a < 8 && !near; a++) near = landAt(x + Math.cos(a * Math.PI / 4) * 28, z + Math.sin(a * Math.PI / 4) * 28) && !landAt(x + Math.cos(a * Math.PI / 4) * 8, z + Math.sin(a * Math.PI / 4) * 8);
      if (!near || moored.some(([mx, mz]) => Math.hypot(mx - x, mz - z) < 18)) continue;
      moored.push([x, z]);
      const n = moored.length, len = 12 + rand(n * 3.3) * 26, beam = len * 0.24, yaw = rand(n * 7.7) < 0.5 ? 0 : Math.PI / 2;
      const cs = Math.cos(yaw), sn = Math.sin(yaw), at = (u, w) => [x + u * cs + w * sn, z - u * sn + w * cs];
      const hull = [at(-len / 2, -beam / 2), at(len * 0.18, -beam / 2), at(len / 2, 0), at(len * 0.18, beam / 2), at(-len / 2, beam / 2)];
      Y.prism(hull, Y0 - 0.8, Y0 + 1.4 + len * 0.02, 0xf6f6f4, 0xd8c7a4, 0.8);
      const deck = Y0 + 1.4 + len * 0.02;
      const [hx, hz] = at(-len * 0.08, 0);
      Y.box(hx, deck + 0.9, hz, beam * 0.72, 1.8, len * 0.45, yaw + Math.PI / 2, 0xf2f2f0);
      Y.box(hx, deck + 1.05, hz, beam * 0.74, 0.5, len * 0.46, yaw + Math.PI / 2, 0x1d2731);
      if (len > 24) Y.box(hx, deck + 2.6, hz, beam * 0.55, 1.6, len * 0.28, yaw + Math.PI / 2, 0xf2f2f0);
    }
    parts.push(Y.mesh(M.paint));

    // the hills behind, up to the Tête de Chien
    const Hl = new Builder();
    {
      const cx = (box.minX + box.maxX) / 2, cz = (box.minZ + box.maxZ) / 2, A = 96, rings = [1300, 1700, 2200, 2800, 3500, 4300, 5200];
      const inland = [-0.55, -0.85];
      const ids = rings.map((r, j) => Array.from({ length: A }, (_, a) => {
        const th = a / A * Math.PI * 2, dx = Math.cos(th), dz = Math.sin(th);
        const w = smooth(-0.35, 0.45, dx * inland[0] + dz * inland[1]);
        const h = w * (0.25 + 0.75 * smooth(1300, 3500, r)) * (520 + 220 * Math.sin(th * 5.3 + 1) + 110 * Math.sin(th * 13.7 + r * 0.002)) - (1 - w) * 30;
        const g = rand(a * 3 + j);
        return Hl.v(cx + dx * r, Y0 + h, cz + dz * r, 0, 0, h > 380 ? 0x8a8478 : g < 0.5 ? 0x5d7444 : 0x6c7c4e);
      }));
      for (let j = 0; j + 1 < rings.length; j++) for (let a = 0; a < A; a++) Hl.quad(ids[j][a], ids[j + 1][a], ids[j + 1][(a + 1) % A], ids[j][(a + 1) % A]);
    }
    parts.push(Hl.mesh(M.plain, false));
    group.add(...parts);
    // (built after the town, whose matrices are set once and then left: main.js sets matrixWorldAutoUpdate off)
    group.updateMatrixWorld(true);
    paintMap();
    track.built = true;
  }

  // --- the map: the land and sea once, from the ground's grid, with the lap over it -----------------------------
  let mapLand = null, mapBox = null;
  function paintMap() {
    const g = ground, c = document.createElement('canvas');
    c.width = g.cols; c.height = g.rows;
    const ctx = c.getContext('2d'), img = ctx.createImageData(g.cols, g.rows);
    for (let i = 0; i < g.cols * g.rows; i++) {
      const [r, gr, b] = g.land[i] ? [214, 205, 186] : [54, 104, 134];
      img.data.set([r, gr, b, 255], i * 4);
    }
    ctx.putImageData(img, 0, 0);
    mapLand = c;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < N; i++) { minX = Math.min(minX, X[i]); maxX = Math.max(maxX, X[i]); minZ = Math.min(minZ, Z[i]); maxZ = Math.max(maxZ, Z[i]); }
    mapBox = { minX, maxX, minZ, maxZ };
  }
  // the whole lap fitted to a w × h canvas (CSS pixels at `dpr`), north up, the player on it ({ position, heading });
  // `big`: the full map, with the corners named
  function drawMap(ctx, w, h, dpr, ent, big = false) {
    if (!mapLand) return;
    const pad = big ? 70 : 12, B = mapBox;
    const s = Math.min((w - pad * 2) / (B.maxX - B.minX), (h - pad * 2) / (B.maxZ - B.minZ));
    const cx = (B.minX + B.maxX) / 2, cz = (B.minZ + B.maxZ) / 2;
    const sx = (x) => (x - cx) * s + w / 2, sy = (z) => (z - cz) * s + h / 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#366886';
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(mapLand, sx(ground.x0), sy(ground.z0), ground.cols * GRID * s, ground.rows * GRID * s);
    const lap = () => { ctx.beginPath(); for (let i = 0; i <= N; i++) { const j = i % N; if (i) ctx.lineTo(sx(X[j]), sy(Z[j])); else ctx.moveTo(sx(X[j]), sy(Z[j])); } };
    ctx.lineJoin = ctx.lineCap = 'round';
    lap(); ctx.strokeStyle = '#2b2d31'; ctx.lineWidth = Math.max(big ? 7 : 4, HALF * 2 * s); ctx.stroke();
    lap(); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1; ctx.stroke();
    // the tunnel, dashed over
    ctx.beginPath();
    for (let i = 0; i < N; i++) if (TUN[i]) { if (!TUN[i - 1]) ctx.moveTo(sx(X[i]), sy(Z[i])); else ctx.lineTo(sx(X[i]), sy(Z[i])); }
    ctx.setLineDash([3, 3]); ctx.strokeStyle = '#8d8778'; ctx.lineWidth = Math.max(big ? 7 : 4, HALF * 2 * s); ctx.stroke(); ctx.setLineDash([]);
    // the start line
    const half = Math.max(5, HALF * s + 2);
    ctx.beginPath();
    ctx.moveTo(sx(X[0]) - NX[0] * half, sy(Z[0]) - NZ[0] * half); ctx.lineTo(sx(X[0]) + NX[0] * half, sy(Z[0]) + NZ[0] * half);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
    if (big) {
      ctx.font = '600 13px system-ui, sans-serif'; ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 3;
      // each corner's name beside it, on whichever side is clear of the names already put down
      const placed = [];
      for (const [at, name] of CORNERS.slice(1, -1)) {
        const i = Math.round(at / LAP_SOURCE * N) % N, tw = ctx.measureText(name).width;
        for (const side of [1, -1]) {
          const ax = sx(X[i]) + NX[i] * 16 * side, ay = sy(Z[i]) + NZ[i] * 16 * side;
          const x = ax - (NX[i] * side < 0 ? tw : 0), y = ay + 4;
          const box = [x - 2, y - 13, x + tw + 2, y + 3];
          if (placed.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
          placed.push(box);
          ctx.strokeText(name, x, y); ctx.fillText(name, x, y);
          break;
        }
      }
    }
    // the player: a dot with an arrow the way they face
    const [lx, lz] = local(ent.position.x, ent.position.z), px = sx(lx), py = sy(lz);
    const fx = Math.sin(ent.heading), fz = Math.cos(ent.heading), r = big ? 9 : 6;
    ctx.beginPath();
    ctx.moveTo(px + fx * r * 1.6, py + fz * r * 1.6);
    ctx.lineTo(px - fx * r + fz * r, py - fz * r - fx * r);
    ctx.lineTo(px - fx * r * 0.4, py - fz * r * 0.4);
    ctx.lineTo(px - fx * r - fz * r, py - fz * r + fx * r);
    ctx.closePath();
    ctx.fillStyle = '#ffcb05'; ctx.strokeStyle = '#00274c'; ctx.lineWidth = 2; ctx.fill(); ctx.stroke();
  }

  // --- the controller's ----------------------------------------------------------------------------------------
  const local = (x, z) => [x - ORIGIN.x, z - ORIGIN.z];
  // the sample a body is nearest, followed along the lap from where it was (so the hairpin's two legs, side by side,
  // aren't mixed up), found afresh when it's lost
  function follow(ent, x, z) {
    let i = follows.get(ent);
    let best = -1, bd = Infinity;
    if (i != null) for (let k = -25; k <= 25; k++) { const j = (i + k + N) % N, d = (X[j] - x) ** 2 + (Z[j] - z) ** 2; if (d < bd) { bd = d; best = j; } }
    if (best < 0 || bd > (HALF + 10) ** 2) { best = nearSample(x, z); if (best < 0) best = farSample(x, z)[0]; }
    follows.set(ent, best);
    return best;
  }

  const track = {
    group, built: false, active: false,
    build,
    // on (or about) the track's own ground, in world coordinates
    holds(x, z) {
      if (!this.built) return false;
      const [lx, lz] = local(x, z);
      return lx > box.minX - 200 && lx < box.maxX + 200 && lz > box.minZ - 200 && lz < box.maxZ + 200;
    },
    // the ground's height there: the road's across it, else the ground's; null off the track's land
    top(x, z) {
      if (!this.holds(x, z)) return null;
      const [lx, lz] = local(x, z);
      const i = nearSample(lx, lz);
      if (i >= 0) { const o = onSegment(i, lx, lz); if (o.d < HALF + 3) return Y0 + o.y; }
      return Y0 + groundAt(lx, lz);
    },
    // a body kept inside the armco: pushed back off it, and a car's way into it taken off its speed
    keepOn(pos, radius, car, entity, cm) {
      const [lx, lz] = local(pos.x, pos.z);
      const o = onSegment(follow(entity || pos, lx, lz), lx, lz);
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
    // the start: on the grid, a little behind the line, facing along the lap (world)
    start() {
      const i = N - 6, o = -2.2;
      return { x: ORIGIN.x + X[i] + NX[i] * o, z: ORIGIN.z + Z[i] + NZ[i] * o, heading: Math.atan2(TX[i], TZ[i]) };
    },
    // back on the track at the nearest point of it, facing along it
    nearest(x, z, ent) {
      const [lx, lz] = local(x, z), i = follow(ent || this, lx, lz);
      return { x: ORIGIN.x + X[i], z: ORIGIN.z + Z[i], heading: Math.atan2(TX[i], TZ[i]) };
    },
    drawMap,
    // the place and corner, for the location label
    placeLabel(x, z, ent) {
      const [lx, lz] = local(x, z), i = follow(ent || this, lx, lz);
      if (TUN[i]) return 'Circuit de Monaco · Tunnel';
      const s = i / N * LAP_SOURCE;
      let name = CORNERS[0][1];
      for (const [at, n] of CORNERS) if (s >= at) name = n;
      return `Circuit de Monaco · ${name}`;
    },

    // --- the clock: a lap counts once the car has come all the way round (forwards) to the line again ---
    lap: { armed: false, t: 0, run: 0, prev: null, n: 0, last: null, splits: [], kind: null },
    restart() { Object.assign(this.lap, { armed: false, t: 0, run: 0, prev: null, n: 0, last: null, splits: [] }); },
    best(kind) { return (load('monacoBest') || {})[kind] || null; },
    // a step of the clock for the car (`driving`: the player's in it); answers what happened: a lap's start or end, or
    // a sector's split against the best lap's
    update(dt, car, kind, driving) {
      const lap = this.lap;
      if (!driving) { lap.armed = false; lap.prev = null; return null; }
      if (lap.kind !== kind) { lap.kind = kind; lap.armed = false; }
      const [lx, lz] = local(car.position.x, car.position.z);
      const i = follow(car, lx, lz);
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
        const all = load('monacoBest') || {}, best = all[kind];
        const isBest = !best || was < best.time;
        if (isBest) { all[kind] = { time: was, splits }; save('monacoBest', all); }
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
    }
  };
  return track;
}

// m:ss.mmm
export function lapTime(t) {
  if (t == null || !Number.isFinite(t)) return '–:––.–––';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}
