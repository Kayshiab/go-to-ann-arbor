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
const HEAD_ROOM = 1.6; // m over the feet a floor's underside may be and only meet the head (the body is 1.9 m tall)
export const PLOT_RADIUS = 24;
export const CAPACITY = 500; // per kind and material
export const PIECES = [
  { id: 'wall', name: 'Wall', cost: 10 },
  { id: 'floor', name: 'Floor', cost: 10 }
];
export const MATERIALS = [
  { id: 'wood', name: 'Wood', color: 0xB07A45, roughness: 0.85, metalness: 0 },
  { id: 'metal', name: 'Metal', color: 0x9AA5B1, roughness: 0.4, metalness: 0.8 }
];

const CORNERS = [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

// the box of a piece in a plot whose level 0 is at `y0`
export function pieceBox(kind, slot, ix, iy, iz, y0) {
  const base = y0 + iy * LEVEL;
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
  if (piece.kind === 'floor') c.stepOn = (x, z, y, mode) => (mode === 'person' || mode === 'car') && c.maxY <= y + STEP_UP
    || (mode === 'person' && c.minY >= y + HEAD_ROOM);
  return c;
}

export class BuildGrid {
  constructor(scene, cm) {
    this.scene = scene;
    this.cm = cm;
    this.pieces = new Map();
    this.plots = [];
    this.onAdd = null;
    this.geometry = new THREE.BoxGeometry(1, 1, 1);
    this.meshes = new Map(); // `${kind}:${mat}` to its InstancedMesh
    for (const p of PIECES) {
      for (const m of MATERIALS) {
        const mesh = new THREE.InstancedMesh(this.geometry, new THREE.MeshStandardNodeMaterial({ color: m.color, roughness: m.roughness, metalness: m.metalness }), CAPACITY);
        mesh.count = 0;
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.name = `build-${p.id}-${m.id}`;
        scene.add(mesh);
        mesh.updateMatrixWorld(); // (scene.matrixWorldAutoUpdate is off)
        this.meshes.set(`${p.id}:${m.id}`, mesh);
      }
    }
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
    return { key: `${plot.id}:${s.slot}:${s.ix}:${s.iy}:${s.iz}`, plot: plot.id, kind, mat, slot: s.slot, ix: s.ix, iy: s.iy, iz: s.iz,
      box: pieceBox(kind, s.slot, s.ix, s.iy, s.iz, plot.y0), mesh: null, index: -1 };
  }

  // keep a piece and draw it, or false if its mesh is full or its key is taken
  add(piece, plot) {
    const mesh = this.meshes.get(`${piece.kind}:${piece.mat}`);
    if (this.pieces.has(piece.key) || mesh.count >= CAPACITY) return false;
    if (!this.plots[plot.id]) this.plots[plot.id] = { id: plot.id, y0: plot.y0 };
    const b = piece.box;
    _p.set((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2);
    _s.set(b.maxX - b.minX, b.maxY - b.minY, b.maxZ - b.minZ);
    mesh.setMatrixAt(mesh.count, _m.compose(_p, _q.identity(), _s));
    piece.mesh = mesh;
    piece.index = mesh.count++;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere(); // (else pieces at the screen's edge can vanish)
    this.pieces.set(piece.key, piece);
    piece.collider = colliderOf(piece);
    this.onAdd?.(piece);
    return true;
  }

  dispose() {
    for (const mesh of this.meshes.values()) { mesh.removeFromParent(); mesh.material.dispose(); mesh.dispose(); }
    this.geometry.dispose();
  }
}
