import * as THREE from 'three/webgpu';

// Build placement's data and drawing (Build Mode step 6, build-place.js is the aim and the ghost): the world grid the
// pieces snap to, the pieces placed, and the instanced meshes that draw them. Placed pieces are visual only for now:
// each keeps its exact box in the collider shape ({ minX, maxX, minY, maxY, minZ, maxZ }); step 7 makes each a
// `collider` handed to main.js addColliders through the `onAdd` hook. Steps 8 and 9 add rows to PIECES (a ramp, a roof) and their own slots.
//
// The grid: cells CELL m square, one world grid (cells start at world 0); levels LEVEL m tall. A plot is a group of
// pieces built near each other that share `y0`, the height of their level 0 (so a build on a hill starts on the ground
// there). Every cell (ix, iy, iz) has slots: `f` a floor at its bottom, `wx` a wall on its x-min edge (running along
// z), `wz` a wall on its z-min edge. A wall on a cell's x-max or z-max edge is the next cell's slot, so two cells can't
// put two walls on one edge.

export const CELL = 4;
export const LEVEL = 3;
export const THICK = 0.2;
export const STEP_UP = 0.6; // m a floor's top may be over the feet and still be walked onto (controllers.js personRoof's step)
// (a car's wheels follow a slope the length of a frame behind its middle, which a step of 0.6 m can't hold at speed: the
// middle of one up on a ramp counts the slab as ground to this, controllers.js getGroundHeight 'car', and as no wall)
export const CAR_STEP = 1.5;
const HEAD_ROOM = 1.6; // m over the feet a floor's underside may be and only meet the head (the body is 1.9 m tall)
export const PLOT_RADIUS = 24;
export const CAPACITY = 500; // per kind and material
export const RAMP_THICK = 0.25; // m a ramp's slab is thick straight up (0.2 m square to the slope)
const SIDEWALK = 0.22; // m getGroundHeight lifts a walker on a sidewalk (city-config.js TOWN_BOUNDS.sidewalkHeight), already in a plot's y0
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // a ramp's `dir`: the way it rises, 0 +x, 1 +z, 2 -x, 3 -z (the wall's edge order)
export const RISE = 1.5; // m a roof's slopes rise over 2 m (the ramp's 37 degrees)
// (a piece with a `shape` has its own mesh geometry, made once, instead of the unit box)
export const PIECES = [
  { id: 'wall', name: 'Wall', cost: 10 },
  { id: 'floor', name: 'Floor', cost: 10 },
  { id: 'ramp', name: 'Ramp', cost: 10 },
  { id: 'roof', name: 'Roof', cost: 10, shape: roofGeometry }
];
// (`hits`: the pickaxe's swings to break a piece of it, step 12)
export const MATERIALS = [
  { id: 'wood', name: 'Wood', color: 0xB07A45, roughness: 0.85, metalness: 0, hits: 3 },
  { id: 'brick', name: 'Brick', color: 0xA4553B, roughness: 0.9, metalness: 0, hits: 5 },
  { id: 'metal', name: 'Metal', color: 0x9AA5B1, roughness: 0.4, metalness: 0.8, hits: 8 }
];

const CORNERS = [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _Y = new THREE.Vector3(0, 1, 0), _Z = new THREE.Vector3(0, 0, 1);

// A gable roof's mesh, centred on its 4 m by 1.7 m by 4 m box: a closed prism with a 0.2 m eave band, two slopes up to a
// ridge along x, and the two gable ends closed. Made once.
let _roofGeo = null;
export function roofGeometry() {
  if (_roofGeo) return _roofGeo;
  const h = (THICK + RISE) / 2, e = CELL / 2, pos = [], nor = [];
  // a convex polygon (in order round it) of outward normal n, fanned to triangles wound to face along n
  const face = (pts, n) => {
    for (let i = 1; i < pts.length - 1; i++) {
      let a = pts[0], b = pts[i], c = pts[i + 1];
      const cx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), cy = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]),
        cz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (cx * n[0] + cy * n[1] + cz * n[2] < 0) { const t = b; b = c; c = t; }
      pos.push(...a, ...b, ...c); nor.push(...n, ...n, ...n);
    }
  };
  const lo = -h, ev = -h + THICK, k = Math.hypot(RISE, e);
  face([[-e, lo, -e], [e, lo, -e], [e, lo, e], [-e, lo, e]], [0, -1, 0]);
  for (const z of [-e, e]) {
    face([[-e, lo, z], [e, lo, z], [e, ev, z], [-e, ev, z]], [0, 0, Math.sign(z)]);
    face([[-e, ev, z], [e, ev, z], [e, h, 0], [-e, h, 0]], [0, e / k, Math.sign(z) * RISE / k]);
  }
  for (const x of [-e, e]) face([[x, lo, -e], [x, lo, e], [x, ev, e], [x, h, 0], [x, ev, -e]], [Math.sign(x), 0, 0]);
  _roofGeo = new THREE.BufferGeometry();
  _roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  _roofGeo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  _roofGeo.computeBoundingSphere();
  return _roofGeo;
}

// The slope shared by ramps (step 8) and roofs (step 9). s = { cx, cz (the cell's middle), ux, uz (the unit direction it
// rises along; across the ridge for a gable), half (m from the middle to the low edge along it), low (the height at the low
// edge, the eave for a gable), rise, gable, thick (a slab this far under the top, else solid down to the box) }.
// The height there is low + rise * (t + 1) / 2, or for a gable low + rise * (1 - |t|), t the distance along u in halves.
export function slopeTop(s, x, z) {
  const t = Math.max(-1, Math.min(1, ((x - s.cx) * s.ux + (z - s.cz) * s.uz) / s.half));
  return s.low + s.rise * (s.gable ? 1 - Math.abs(t) : (t + 1) / 2);
}

// The first entry of the ray o + t d (t from lo to hi) into the piece: its box, under the top plane(s) of the slope, and
// over the slab's underside when it has a `thick`. { t, nx, ny, nz } (the outward normal of the face it enters), or null,
// also for a ray that starts inside. The result is one shared object (no allocation: read it at once).
let _te = 0, _tx = 0, _hnx = 0, _hny = 0, _hnz = 0;
const _hit = { t: 0, nx: 0, ny: 0, nz: 0 };
// the half space n.p <= c0 (n a unit normal) cut from the ray: false if the ray misses it
function cut(nx, ny, nz, c0, o, d) {
  const den = nx * d.x + ny * d.y + nz * d.z, num = c0 - (nx * o.x + ny * o.y + nz * o.z);
  if (Math.abs(den) < 1e-9) return num >= 0;
  const t = num / den;
  if (den < 0) { if (t > _te) { _te = t; _hnx = nx; _hny = ny; _hnz = nz; } } else if (t < _tx) _tx = t;
  return true;
}
export function raySlope(s, box, o, d, lo, hi) {
  _te = -Infinity; _tx = Infinity;
  if (!cut(1, 0, 0, box.maxX, o, d) || !cut(-1, 0, 0, -box.minX, o, d) || !cut(0, 1, 0, box.maxY, o, d) || !cut(0, -1, 0, -box.minY, o, d)
    || !cut(0, 0, 1, box.maxZ, o, d) || !cut(0, 0, -1, -box.minZ, o, d)) return null;
  const ca = s.cx * s.ux + s.cz * s.uz;
  if (s.gable) {
    const m = s.rise / s.half, l = Math.hypot(1, m), c0 = (s.low + s.rise) / l;
    if (!cut(m * s.ux / l, 1 / l, m * s.uz / l, c0 + m * ca / l, o, d) || !cut(-m * s.ux / l, 1 / l, -m * s.uz / l, c0 - m * ca / l, o, d)) return null;
  } else {
    const k = s.rise / (2 * s.half), l = Math.hypot(1, k), top = (s.low + s.rise / 2 - k * ca) / l;
    if (!cut(-k * s.ux / l, 1 / l, -k * s.uz / l, top, o, d)) return null;
    if (s.thick && !cut(k * s.ux / l, -1 / l, k * s.uz / l, -top + s.thick / l, o, d)) return null;
  }
  if (_te > _tx || _te < lo || _te > hi) return null;
  _hit.t = _te; _hit.nx = _hnx; _hit.ny = _hny; _hit.nz = _hnz;
  return _hit;
}

// The run [u0, u1] (m from a ramp's low edge, along its rise) where the slab cuts a body whose feet are at `y` and whose
// top is `top` m over them: from where its top is STEP_UP over the feet (lower, it's stepped onto) to where its underside is
// at the head (higher, the body passes under). null when there's none. One shared object.
const _band = { u0: 0, u1: 0 };
export function rampBand(piece, y, top) {
  const s = piece.slope, per = CELL / s.rise;
  const u0 = Math.max(0, Math.min(CELL, (y + STEP_UP - s.low) * per));
  const u1 = Math.max(0, Math.min(CELL, (y + top + RAMP_THICK - s.low) * per));
  if (u0 >= u1) return null;
  _band.u0 = u0; _band.u1 = u1;
  return _band;
}

// the instance matrix of a piece into `m`: its box (a wall, a floor), or for a ramp the 5 m by 0.2 m by 4 m slab, tilted to
// the slope about the axis across its rise and turned to its `dir`, or for a roof its own mesh at the box's middle, turned
// a quarter turn for each `dir` (0 runs the ridge along x)
export function pieceMatrix(piece, m) {
  const b = piece.box;
  if (piece.kind === 'ramp') {
    const s = piece.slope, ang = Math.atan2(s.rise, CELL), off = THICK / 2 * Math.sin(ang);
    _q2.setFromAxisAngle(_Y, -piece.dir * Math.PI / 2);
    _q.setFromAxisAngle(_Z, ang);
    _q2.multiply(_q);
    _p.set(s.cx + s.ux * off, s.low + s.rise / 2 - THICK / 2 * Math.cos(ang), s.cz + s.uz * off);
    return m.compose(_p, _q2, _s.set(Math.hypot(CELL, s.rise), THICK, CELL));
  }
  _p.set((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2);
  if (piece.kind === 'roof') return m.compose(_p, _q.setFromAxisAngle(_Y, piece.dir * Math.PI / 2), _s.set(1, 1, 1));
  return m.compose(_p, _q.identity(), _s.set(b.maxX - b.minX, b.maxY - b.minY, b.maxZ - b.minZ));
}

// the box of a piece in a plot whose level 0 is at `y0`
export function pieceBox(kind, slot, ix, iy, iz, y0) {
  const base = y0 + iy * LEVEL;
  if (kind === 'ramp') return { minX: ix * CELL, maxX: (ix + 1) * CELL, minY: base - RAMP_THICK, maxY: base + LEVEL, minZ: iz * CELL, maxZ: (iz + 1) * CELL };
  if (kind === 'roof') return { minX: ix * CELL, maxX: (ix + 1) * CELL, minY: base, maxY: base + THICK + RISE, minZ: iz * CELL, maxZ: (iz + 1) * CELL };
  if (kind === 'floor') return { minX: ix * CELL, maxX: (ix + 1) * CELL, minY: base - THICK, maxY: base, minZ: iz * CELL, maxZ: (iz + 1) * CELL };
  if (slot === 'wx') return { minX: ix * CELL - THICK / 2, maxX: ix * CELL + THICK / 2, minY: base, maxY: base + LEVEL, minZ: iz * CELL, maxZ: (iz + 1) * CELL };
  return { minX: ix * CELL, maxX: (ix + 1) * CELL, minY: base, maxY: base + LEVEL, minZ: iz * CELL - THICK / 2, maxZ: iz * CELL + THICK / 2 };
}

// the collider of a piece (main.js addColliders takes it through `onAdd`): its box, exact (`obb`), marked `build` so
// controllers.js, paintball.js and build-place.js treat it as a built piece. A floor is no wall to a body whose feet are
// within STEP_UP of its top (`stepOn`, as the bleachers are), so it's walked or driven onto; a wall always is.
export function colliderOf(piece) {
  const b = piece.box;
  const c = { ...b, obb: { cx: (b.minX + b.maxX) / 2, cz: (b.minZ + b.maxZ) / 2, hx: (b.maxX - b.minX) / 2, hz: (b.maxZ - b.minZ) / 2, cs: 1, sn: 0 }, build: piece };
  // (nor to one on foot under it whose head only reaches it: a jump under a level-1 floor pokes the head in, and a wall
  // there would shove them out from under it to its edge)
  if (piece.kind === 'ramp') {
    // the slab is no wall to a body on it or stepping onto it; to any other it's the strip of it that cuts the body (its
    // `obb` is set to that band here, for buildingContact, which runs on this collider next: nothing else reads it), and
    // none of it where the body passes under. Not a roof (controllers.js skips `ramp` in personRoof, carRoof, solidAt):
    // its height is ground, through BuildGrid.rampTop. `ray` is the exact slab, for paint and the build aim.
    const s = piece.slope, o = c.obb, bx = c.minX, bz = c.minZ;
    c.ramp = piece;
    c.stepOn = (x, z, y, mode) => {
      // (a car whose middle is up on the slab, not beside it, is taken at CAR_STEP: its nose is over a slab 1.5 m or more
      // higher than its middle's, which is no wall to a car driven up the rise)
      const up = mode === 'car' && x > bx && x < c.maxX && z > bz && z < c.maxZ ? CAR_STEP : STEP_UP;
      if (slopeTop(s, Math.max(bx, Math.min(c.maxX, x)), Math.max(bz, Math.min(c.maxZ, z))) <= y + up) return true;
      const band = rampBand(piece, y, mode === 'car' ? 1.8 : mode === 'helicopter' ? 3.2 : 1.9);
      if (!band) return true;
      const a = band.u0 - CELL / 2, e = band.u1 - CELL / 2; // (along the rise from the middle)
      const lo = Math.min(a * s.ux, e * s.ux), hi = Math.max(a * s.ux, e * s.ux), lz = Math.min(a * s.uz, e * s.uz), hz = Math.max(a * s.uz, e * s.uz);
      o.cx = s.cx + (lo + hi) / 2; o.hx = s.ux ? (hi - lo) / 2 : CELL / 2;
      o.cz = s.cz + (lz + hz) / 2; o.hz = s.uz ? (hz - lz) / 2 : CELL / 2;
      return false;
    };
    c.ray = (o2, d, lo, hi) => raySlope(s, c, o2, d, lo, hi);
  }
  if (piece.kind === 'roof') {
    // not ground (no `ramp`): its top is roofHeightAt's through `topAt`, stood on by personRoof and carRoof. A wall to a body
    // whose feet are more than STEP_UP under the top at the nearest point of it (so from an eave you step on, and at a
    // gable end near the ridge it's a wall), and none to a walker whose head only reaches its underside (as a floor)
    const s = piece.slope, bx = c.minX, bz = c.minZ;
    c.slope = s;
    c.topAt = (x, z) => slopeTop(s, x, z);
    c.stepOn = (x, z, y, mode) => (mode === 'person' || mode === 'car') && slopeTop(s, Math.max(bx, Math.min(c.maxX, x)), Math.max(bz, Math.min(c.maxZ, z))) <= y + STEP_UP
      || (mode === 'person' && c.minY >= y + HEAD_ROOM);
    c.ray = (o, d, lo, hi) => raySlope(s, c, o, d, lo, hi);
  }
  if (piece.kind === 'floor') c.stepOn = (x, z, y, mode) => (mode === 'person' || mode === 'car') && c.maxY <= y + STEP_UP
    || (mode === 'person' && c.minY >= y + HEAD_ROOM);
  return c;
}

const cellKey = (ix, iz) => (ix + 32768) * 65536 + iz + 32768;

export class BuildGrid {
  constructor(scene, cm) {
    this.scene = scene;
    this.cm = cm;
    this.pieces = new Map();
    this.plots = [];
    this.cells = new Map(); // a ramp cell's number to the ramps in it (rampTop)
    this.rampsOff = false; // set while a caller reads the ground without the ramps (build-place.js)
    this.onAdd = null;
    this.onRemove = null;
    this.geometry = new THREE.BoxGeometry(1, 1, 1);
    this.meshes = new Map(); // `${kind}:${mat}` to its InstancedMesh
    for (const p of PIECES) {
      for (const m of MATERIALS) {
        const mesh = new THREE.InstancedMesh(p.shape?.() ?? this.geometry, new THREE.MeshStandardNodeMaterial({ color: m.color, roughness: m.roughness, metalness: m.metalness }), CAPACITY);
        mesh.count = 0;
        mesh.userData.pieces = []; // (the piece at each instance, so the one moved by a removal is found)
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.name = `build-${p.id}-${m.id}`;
        scene.add(mesh);
        mesh.updateMatrixWorld(); // (scene.matrixWorldAutoUpdate is off)
        this.meshes.set(`${p.id}:${m.id}`, mesh);
      }
    }
  }

  // The highest ramp top at (x, z) that's at most STEP_UP over `y`, else -Infinity: ground, as controllers.js rampTop takes it
  // (a ramp over the head isn't under the feet), before the sidewalk's lift.
  rampSurface(x, z, y = Infinity, step = STEP_UP) {
    if (!this.cells.size || this.rampsOff) return -Infinity;
    const list = this.cells.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!list) return -Infinity;
    let best = -Infinity;
    for (let i = 0; i < list.length; i++) {
      const h = slopeTop(list[i].slope, x, z);
      if (h <= y + step && h > best) best = h;
    }
    return best;
  }

  // The tilt of a car whose middle is up on a ramp at (x, z) with its feet at `y`, heading `h`, from the slab's own slope:
  // sets out.pitch (nose up) and out.roll as controllers.js samples them, and returns true; false when it's on none.
  carPose(x, z, y, h, out) {
    if (!this.cells.size || this.rampsOff) return false;
    const list = this.cells.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!list) return false;
    let best = -Infinity, s = null;
    for (let i = 0; i < list.length; i++) {
      const t = slopeTop(list[i].slope, x, z);
      if (t <= y + CAR_STEP && t > best) { best = t; s = list[i].slope; }
    }
    if (!s) return false;
    const k = s.rise / CELL, sn = Math.sin(h), cs = Math.cos(h);
    out.pitch = Math.atan(k * (s.ux * sn + s.uz * cs));
    out.roll = Math.atan(k * (s.uz * sn - s.ux * cs));
    return true;
  }

  // rampSurface as getGroundHeight's ground: for a walker on a sidewalk, less the lift it adds back (a plot's y0 has it)
  rampTop(x, z, y = Infinity, wide = 0) {
    const h = this.rampSurface(x, z, y, wide >= 0.9 ? CAR_STEP : STEP_UP);
    return h > -Infinity && wide === 0 && y < Infinity && this.cm.isPointOnSidewalk(x, z) ? h - SIDEWALK : h;
  }

  has(key) { return this.pieces.has(key); }
  full(kind, mat) { return this.meshes.get(`${kind}:${mat}`).count >= CAPACITY; }

  // the plot a piece at (x, z) joins: one with a piece within PLOT_RADIUS, else a new one (not yet kept: `add` keeps it)
  // starting on the ground there, { id, y0, isNew }
  plotAt(x, z) {
    const r2 = PLOT_RADIUS * PLOT_RADIUS;
    for (const p of this.pieces.values()) {
      const b = p.box, dx = (b.minX + b.maxX) / 2 - x, dz = (b.minZ + b.maxZ) / 2 - z;
      if (dx * dx + dz * dz <= r2) return this.plots[p.plot];
    }
    let top = -Infinity;
    for (const [ox, oz] of CORNERS) top = Math.max(top, this.cm.getGroundHeight(x + ox * CELL / 2, z + oz * CELL / 2, 'person'));
    return { id: this.plots.length, y0: top + 0.02, isNew: true };
  }

  // the slot of a `kind` piece for aim `point` (and the player's position `from` and the aim's `look` direction) in
  // `plot`: { slot, ix, iy, iz }. `rot`: quarter turns of a wall about its cell.
  slotFor(kind, point, look, plot, from, rot = 0) {
    const ix = Math.floor(point.x / CELL), iz = Math.floor(point.z / CELL);
    // the player's own level: what's built stays within one below to two above it (and never below the plot's ground)
    const own = Math.floor((from.y - plot.y0) / LEVEL + 0.3);
    const clamp = (v) => Math.max(0, own - 1, Math.min(own + 2, v));
    if (kind === 'floor') return { slot: 'f', ix, iy: clamp(Math.round((point.y - plot.y0) / LEVEL)), iz };
    // (a little lenient: an aim on the ground, at or just under the plot's y0, is level 0)
    const iy = clamp(Math.floor((point.y - plot.y0 + 0.3) / LEVEL));
    if (kind === 'roof') {
      // the ridge runs along x (0) or z (1): the slope nearest the player faces them (the look, if they stand in the cell), then turned
      let rx = (ix + 0.5) * CELL - from.x, rz = (iz + 0.5) * CELL - from.z;
      if (Math.abs(rx) < CELL / 2 && Math.abs(rz) < CELL / 2) { rx = look.x; rz = look.z; }
      return { slot: 'o', ix, iy: clamp(Math.round((point.y - plot.y0) / LEVEL)), iz, dir: ((Math.abs(rx) > Math.abs(rz) ? 1 : 0) + rot) % 2 };
    }
    if (kind === 'ramp') {
      // it rises away from the player (along the look if they stand in its cell), then turned by `rot`
      let rx = (ix + 0.5) * CELL - from.x, rz = (iz + 0.5) * CELL - from.z;
      if (Math.abs(rx) < CELL / 2 && Math.abs(rz) < CELL / 2) { rx = look.x; rz = look.z; }
      return { slot: 'r', ix, iy, iz, dir: ((Math.abs(rx) > Math.abs(rz) ? (rx > 0 ? 0 : 2) : (rz > 0 ? 1 : 3)) + rot) % 4 };
    }
    // the edge facing the player (the one ahead if they stand in this cell), then turned: 0 east, 1 south (+z), 2 west, 3 north
    let dx = from.x - (ix + 0.5) * CELL, dz = from.z - (iz + 0.5) * CELL;
    if (Math.abs(dx) < CELL / 2 && Math.abs(dz) < CELL / 2) { dx = look.x; dz = look.z; }
    const base = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 0 : 2) : (dz > 0 ? 1 : 3);
    const edge = (base + rot) % 4;
    if (edge === 0) return { slot: 'wx', ix: ix + 1, iy, iz };
    if (edge === 2) return { slot: 'wx', ix, iy, iz };
    if (edge === 1) return { slot: 'wz', ix, iy, iz: iz + 1 };
    return { slot: 'wz', ix, iy, iz };
  }

  // a piece record (no mesh yet) for a slot in a plot
  make(kind, mat, plot, s) {
    const p = { key: `${plot.id}:${s.slot}:${s.ix}:${s.iy}:${s.iz}`, plot: plot.id, kind, mat, slot: s.slot, ix: s.ix, iy: s.iy, iz: s.iz,
      box: pieceBox(kind, s.slot, s.ix, s.iy, s.iz, plot.y0), mesh: null, index: -1 };
    if (s.dir != null) p.dir = s.dir; // (a ramp's, and step 9's roof's: the turn the key doesn't hold)
    if (kind === 'ramp') p.slope = { cx: (s.ix + 0.5) * CELL, cz: (s.iz + 0.5) * CELL, ux: DIRS[s.dir][0], uz: DIRS[s.dir][1], half: CELL / 2,
      low: plot.y0 + s.iy * LEVEL, rise: LEVEL, gable: false, thick: RAMP_THICK };
    if (kind === 'roof') p.slope = { cx: (s.ix + 0.5) * CELL, cz: (s.iz + 0.5) * CELL, ux: s.dir, uz: 1 - s.dir, half: CELL / 2,
      low: plot.y0 + s.iy * LEVEL + THICK, rise: RISE, gable: true }; // (across the ridge: dir 0, along z; dir 1, along x)
    return p;
  }

  // keep a piece and draw it, or false if its mesh is full or its key is taken
  add(piece, plot) {
    const mesh = this.meshes.get(`${piece.kind}:${piece.mat}`);
    if (this.pieces.has(piece.key) || mesh.count >= CAPACITY) return false;
    if (!this.plots[plot.id]) this.plots[plot.id] = { id: plot.id, y0: plot.y0 };
    mesh.setMatrixAt(mesh.count, pieceMatrix(piece, _m));
    piece.mesh = mesh;
    piece.index = mesh.count++;
    mesh.userData.pieces.push(piece);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere(); // (else pieces at the screen's edge can vanish)
    this.pieces.set(piece.key, piece);
    if (piece.kind === 'ramp') {
      const k = cellKey(piece.ix, piece.iz), list = this.cells.get(k);
      if (list) list.push(piece); else this.cells.set(k, [piece]);
    }
    piece.collider = colliderOf(piece);
    this.onAdd?.(piece);
    return true;
  }

  // take a piece away (step 12): the last instance of its mesh moves into its place, and it leaves `pieces` and the ramp
  // cells; `onRemove` drops its collider. false if there's none by that key.
  remove(key) {
    const piece = this.pieces.get(key);
    if (!piece) return false;
    const mesh = piece.mesh, list = mesh.userData.pieces, last = list.pop();
    if (last !== piece) {
      mesh.getMatrixAt(last.index, _m);
      mesh.setMatrixAt(piece.index, _m);
      list[piece.index] = last;
      last.index = piece.index;
    }
    mesh.count--;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    this.pieces.delete(key);
    if (piece.kind === 'ramp') {
      const k = cellKey(piece.ix, piece.iz), cell = this.cells.get(k);
      if (cell) { const i = cell.indexOf(piece); if (i >= 0) cell.splice(i, 1); if (!cell.length) this.cells.delete(k); }
    }
    piece.mesh = null; piece.index = -1;
    this.onRemove?.(piece);
    return true;
  }

  dispose() {
    for (const mesh of this.meshes.values()) { mesh.removeFromParent(); mesh.material.dispose(); mesh.dispose(); }
    this.geometry.dispose();
    _roofGeo?.dispose(); _roofGeo = null;
  }
}
