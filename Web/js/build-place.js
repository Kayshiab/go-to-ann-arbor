import * as THREE from 'three/webgpu';
import { castWorldRay } from './build-paintball.js';
import { roofHeightAt } from './controllers.js';
import { PIECES, MATERIALS, CELL, LEVEL, STEP_UP, RAMP_THICK, pieceMatrix, rampBand, slopeTop } from './build-grid.js';

// Build placement's aim and ghost (Build Mode step 6): where the crosshair points, the grid slot a piece would take
// there, whether it can go, and the see-through ghost that shows it (blue if it can, red if not). build-grid.js has the
// pieces; build-mode.js asks `current` on a click.

const REACH = 8;            // m from the player the aim point is found within
const PULL = 0.1;           // m the hit is pulled back along the ray
const PLAYER = { w: 0.96, h: 1.8, step: 0.25 }; // (w: the walking body's 0.48 m radius, twice; `step`: a floor this far over the feet is stood on, not in the body)
const SHRINK = 0.05;
const BLUE = 0x4DA3FF, RED = 0xFF3B3B;

const _v = new THREE.Vector3();
const _xs = [0, 0, 0], _zs = [0, 0, 0], _ys = [0, 0];
const _third = { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0 };

// the distance along the ray at which it first enters `b` (a box), from `lo` to `hi`, or null (the slab test, per axis:
// no arrays, as it runs for each piece near the player every frame)
function slab(p, v, min, max, t) {
  if (Math.abs(v) < 1e-9) return p >= min && p <= max;
  let a = (min - p) / v, c = (max - p) / v;
  if (a > c) { const s = a; a = c; c = s; }
  t[0] = Math.max(t[0], a); t[1] = Math.min(t[1], c);
  return t[0] <= t[1];
}
const _t = [0, 0];
function rayBox(o, d, b, lo, hi) {
  _t[0] = lo; _t[1] = hi;
  if (!slab(o.x, d.x, b.minX, b.maxX, _t) || !slab(o.y, d.y, b.minY, b.maxY, _t) || !slab(o.z, d.z, b.minZ, b.maxZ, _t)) return null;
  return _t[0];
}

// whether `box` overlaps the player's own car (its box, 1.8 m tall), which isn't a collider while it's theirs: the
// separating-axis test of the box's rectangle against the car's turned one
function overlapsCar(box, car) {
  const p = car.position;
  if (box.maxY <= p.y || box.minY >= p.y + 1.8) return false;
  const sn = Math.sin(car.heading), cs = Math.cos(car.heading), hw = car.boxW ?? 0.86, hl = car.boxL ?? 2.18;
  const bx = (box.maxX - box.minX) / 2, bz = (box.maxZ - box.minZ) / 2;
  const dx = (box.minX + box.maxX) / 2 - p.x, dz = (box.minZ + box.maxZ) / 2 - p.z;
  // the world's axes: the car's extent along each
  if (Math.abs(dx) >= bx + Math.abs(cs) * hw + Math.abs(sn) * hl) return false;
  if (Math.abs(dz) >= bz + Math.abs(sn) * hw + Math.abs(cs) * hl) return false;
  // the car's own (across: (cs, -sn), along: (sn, cs))
  if (Math.abs(dx * cs - dz * sn) >= hw + bx * Math.abs(cs) + bz * Math.abs(sn)) return false;
  if (Math.abs(dx * sn + dz * cs) >= hl + bx * Math.abs(sn) + bz * Math.abs(cs)) return false;
  return true;
}

export class BuildPlacer {
  constructor(scene, cm, grid) {
    this.cm = cm;
    this.grid = grid;
    this.current = null; // { piece, plot, reason: 'ok' | 'taken' | 'blocked' | 'cost', cost, mat, point }
    this.mats = [new THREE.MeshBasicNodeMaterial({ color: BLUE, transparent: true, opacity: 0.35, depthWrite: false }),
      new THREE.MeshBasicNodeMaterial({ color: RED, transparent: true, opacity: 0.35, depthWrite: false }),
      new THREE.MeshBasicNodeMaterial({ color: RED, transparent: true, opacity: 0.8, depthWrite: false })]; // (the refusal's flash)
    this.flashAt = -Infinity;
    this.geometry = new THREE.BoxGeometry(1, 1, 1);
    this.point = new THREE.Vector3();
    this.ghosts = PIECES.map((def) => {
      const mesh = new THREE.Mesh(def.shape?.() ?? this.geometry, this.mats[0]);
      mesh.visible = false;
      mesh.renderOrder = 5;
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false; // (set each frame by pieceMatrix)
      scene.add(mesh);
      return mesh;
    });
  }

  // a refused click: the ghost flashes red twice (two 100 ms flashes with a 100 ms gap, in update)
  flash() { this.flashAt = performance.now(); }

  hide() { for (const g of this.ghosts) g.visible = false; this.current = null; }

  // the aim point of `ray` (from the camera, behind the player): the world's hit or a placed piece's, within REACH of the
  // player, else the point on the ray REACH from the player
  target(ray, player) {
    const o = ray.origin, d = ray.direction;
    const behind = o.distanceTo(player.position);
    // the far end: where the ray leaves the sphere of radius REACH about the player
    _v.subVectors(o, player.position);
    const b = d.dot(_v), c = _v.lengthSq() - REACH * REACH;
    const far = Math.max(behind, -b + Math.sqrt(Math.max(0, b * b - c)));
    let t = far;
    const hit = castWorldRay(this.cm, o, d, far, behind);
    if (hit) t = Math.min(t, hit.dist);
    // (placed pieces are colliders now, but a thin one is stepped over by the march: found here by the slab test too)
    const px = player.position.x, pz = player.position.z;
    for (const p of this.grid.pieces.values()) {
      const bx = p.box;
      if (bx.maxX < px - REACH - 2 || bx.minX > px + REACH + 2 || bx.maxZ < pz - REACH - 2 || bx.minZ > pz + REACH + 2) continue;
      // (a ramp's slab is tilted: its own exact ray test, build-grid.js raySlope, not its box)
      const s = p.collider?.ray ? p.collider.ray(o, d, behind, t)?.t : rayBox(o, d, bx, behind, t);
      if (s != null) t = Math.min(t, s);
    }
    const pull = t < far ? PULL : 0;
    return this.point.set(o.x + d.x * (t - pull), o.y + d.y * (t - pull), o.z + d.z * (t - pull));
  }

  // whether the piece's box can't stand: in a collider, on the player, or wholly underground. A ramp is tested as three
  // boxes, one for each third of its run, and against the player's band instead of its box.
  blockedBy(box, player, piece) {
    const cx = (box.minX + box.maxX) / 2, cz = (box.minZ + box.maxZ) / 2;
    const px = player.position.x, py = player.position.y, pz = player.position.z, hw = PLAYER.w / 2;
    const car = this.cm.entities.car;
    if (car?.position && this.cm.activeMode !== 'car' && overlapsCar(box, car)) return true;
    const ramp = piece?.kind === 'ramp';
    if (ramp) {
      // a ramp under the player's feet is stood on; one whose slab would cut their body isn't allowed
      const s = piece.slope, band = rampBand(piece, py, PLAYER.h);
      if (band) {
        const a = band.u0 - CELL / 2, e = band.u1 - CELL / 2;
        const x0 = s.cx + Math.min(a * s.ux, e * s.ux), x1 = s.cx + Math.max(a * s.ux, e * s.ux);
        const z0 = s.cz + Math.min(a * s.uz, e * s.uz), z1 = s.cz + Math.max(a * s.uz, e * s.uz);
        const ax0 = s.ux ? x0 : box.minX, ax1 = s.ux ? x1 : box.maxX, az0 = s.uz ? z0 : box.minZ, az1 = s.uz ? z1 : box.maxZ;
        if (ax1 > px - hw && ax0 < px + hw && az1 > pz - hw && az0 < pz + hw
          && slopeTop(s, Math.max(box.minX, Math.min(box.maxX, px)), Math.max(box.minZ, Math.min(box.maxZ, pz))) > py + STEP_UP) return true;
      }
    } else if (box.maxX > px - hw && box.minX < px + hw && box.maxZ > pz - hw && box.minZ < pz + hw && box.maxY > py + PLAYER.step && box.minY < py + PLAYER.h) return true;
    _xs[0] = box.minX + SHRINK; _xs[1] = cx; _xs[2] = box.maxX - SHRINK;
    _zs[0] = box.minZ + SHRINK; _zs[1] = cz; _zs[2] = box.maxZ - SHRINK;
    // (the ramps are the ground there for the grid's own pieces: read without them)
    this.grid.rampsOff = true;
    let under = true;
    for (let i = 0; i < 3 && under; i++) for (let j = 0; j < 3; j++) if (box.maxY > this.cm.getGroundHeight(_xs[i], _zs[j], 'person')) { under = false; break; }
    this.grid.rampsOff = false;
    if (under) return true;
    if (!ramp) return this.inWorld(box, cx, cz);
    // thirds of the run, each from its low underside to its high top
    const s = piece.slope, third = CELL / 3;
    for (let i = 0; i < 3; i++) {
      const u0 = i * third - CELL / 2, u1 = u0 + third; // (from the middle along the rise)
      const xa = s.cx + Math.min(u0 * s.ux, u1 * s.ux), xb = s.cx + Math.max(u0 * s.ux, u1 * s.ux);
      const za = s.cz + Math.min(u0 * s.uz, u1 * s.uz), zb = s.cz + Math.max(u0 * s.uz, u1 * s.uz);
      _third.minX = s.ux ? xa : box.minX; _third.maxX = s.ux ? xb : box.maxX;
      _third.minZ = s.uz ? za : box.minZ; _third.maxZ = s.uz ? zb : box.maxZ;
      _third.minY = s.low + LEVEL * i / 3 - RAMP_THICK; _third.maxY = s.low + LEVEL * (i + 1) / 3;
      if (this.inWorld(_third, (_third.minX + _third.maxX) / 2, (_third.minZ + _third.maxZ) / 2)) return true;
    }
    return false;
  }

  // whether `box` (middle cx, cz) is in a world collider (a tree, a building, a pole, a parked car)
  inWorld(box, cx, cz) {
    _ys[0] = box.minY + SHRINK; _ys[1] = box.maxY - SHRINK;
    _xs[0] = box.minX + SHRINK; _xs[1] = cx; _xs[2] = box.maxX - SHRINK;
    _zs[0] = box.minZ + SHRINK; _zs[1] = cz; _zs[2] = box.maxZ - SHRINK;
    const reach = Math.hypot(box.maxX - box.minX, box.maxZ - box.minZ) / 2 + 1;
    for (const c of this.cm.nearColliders(cx, cz, reach)) {
      // (a felled tree's, and the stadium's bowl, which paint rays skip too)
      if (c.maxY < -1e5 || c.stadium || c.build) continue; // (a built piece: the grid's keys keep them apart, and they meet and stack)
      // a plain box (a tree, a pole, a parked car): an exact overlap, as roofHeightAt pads it by 0.5 m and the
      // sampled points can miss a thin pole between them
      if (!c.roofs && !c.polygon && !c.obb) {
        if (c.maxX > box.minX + SHRINK && c.minX < box.maxX - SHRINK && c.maxZ > box.minZ + SHRINK && c.minZ < box.maxZ - SHRINK
          && c.maxY > box.minY + SHRINK && (c.minY ?? -Infinity) < box.maxY - SHRINK) return true;
        continue;
      }
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 2; k++) {
        if (_ys[k] >= (c.minY ?? -Infinity) && _ys[k] <= roofHeightAt(c, _xs[i], _zs[j])) return true;
      }
    }
    return false;
  }

  // whether a piece can't go where a built one is: a ramp under a floor or a roof (or a floor or a roof over a ramp) of the
  // cell's own stack, as the ramp's high end would meet it, and the walker going up it would be stopped at the head (the
  // ceiling rule, step 9, doesn't lift this: it only stops a jump); a ramp and a roof at one level share the cell's space.
  // Likewise a roof under a floor or a roof one level up: its ridge is 1.1 m under the one above, which is a wall to a
  // walker going up the slope (stepOn's head room) and would shove them out from under it, off the roof
  stacked(piece) {
    const g = this.grid, at = (slot, dy) => g.has(`${piece.plot}:${slot}:${piece.ix}:${piece.iy + dy}:${piece.iz}`);
    if (piece.kind === 'ramp') return at('f', 1) || at('o', 1) || at('o', 0);
    if (piece.kind === 'floor') return at('r', -1) || at('o', -1);
    if (piece.kind === 'roof') return at('r', -1) || at('r', 0) || at('f', 1) || at('o', 1) || at('o', -1);
    return false;
  }

  // each frame: `on` when Build Mode has the Build tool; `ray` the crosshair's; `state` the build mode (piece, mat, rot, inventory)
  update(on, ray, state) {
    const player = this.cm.entities.person;
    if (!on || !player) { this.hide(); return; }
    const def = PIECES[state.piece], mat = MATERIALS[state.mat];
    const point = this.target(ray, player);
    const plot = this.grid.plotAt((Math.floor(point.x / CELL) + 0.5) * CELL, (Math.floor(point.z / CELL) + 0.5) * CELL);
    const piece = this.grid.make(def.id, mat.id, plot, this.grid.slotFor(def.id, point, ray.direction, plot, player.position, state.rot));
    let reason = 'ok';
    if (this.grid.has(piece.key)) reason = 'taken';
    else if (this.stacked(piece) || this.blockedBy(piece.box, player, piece)) reason = 'blocked';
    else if ((state.inventory[mat.id] || 0) < def.cost) reason = 'cost';
    this.current = { piece, plot, reason, cost: def.cost, mat: mat.id, point };
    const i = PIECES.findIndex((p) => p.id === piece.kind);
    this.ghosts.forEach((g, k) => { g.visible = k === i; });
    const g = this.ghosts[i];
    const f = performance.now() - this.flashAt;
    g.material = this.mats[f < 300 && Math.floor(f / 100) % 2 === 0 ? 2 : reason === 'ok' ? 0 : 1];
    pieceMatrix(piece, g.matrix);
    g.updateMatrixWorld(true);
  }

  dispose() {
    for (const g of this.ghosts) g.removeFromParent();
    this.geometry.dispose();
    for (const m of this.mats) m.dispose();
  }
}
