import * as THREE from 'three/webgpu';
import { log } from '../lamp-game.js';
import { rayBox } from './harvest.js';

// Chests (Build Mode, step 10): one at a fixed spot beside a bench in each 150 m cell of the city, seen only while Build
// Mode is on. Walking up to one and looking at it offers `F Open` (build-mode.js); opening lifts the lid and gives loot
// (a locked gun, and materials). An opened chest stays open until the page is reloaded. The spots come from the bench
// list alone (picked once at load, the same every load); a pool of a few models is handed to the nearest ones.

const CELL = 150;           // m, one chest per cell of this size
const END = 1.4;            // m from a bench's middle, along its length, to the chest
const HALF = [0.45, 0.3];   // m, the chest's half length (along the bench) and half depth
const BASE_H = 0.34, LID_H = 0.2, LID_PEEK = 0.025; // m
const DRAW = 120;           // m, the chests nearer than this are given a model
const POOL = 6;
const REFRESH = 0.5;        // s between handing out the models
const LEVEL = 0.3;          // m, how far the ground at the chest may differ from the bench's
export const REACH = 3;     // m, how near the player must be to open one
const LID_OPEN = 110 * Math.PI / 180, LID_TIME = 0.5; // rad, s

const hash = (x, z) => Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;

// the chests' places from the benches ({ x, z, yaw }, as street-details.js gives them): in each 150 m cell the bench with
// the smallest hash gets one, at an end of it that nothing stands on. Each spot: { x, z, yaw, ends: [[x, z], ...] } (the
// ends that are clear of colliders, in the order to try them), `y` null until its ground is first looked at
export function chestSpots(benches, cm) {
  const best = new Map();
  for (const b of benches) {
    const key = Math.floor(b.x / CELL) + ',' + Math.floor(b.z / CELL), h = hash(b.x, b.z);
    const cur = best.get(key);
    if (!cur || h < cur.h) best.set(key, { b, h });
  }
  const spots = [];
  for (const { b } of best.values()) {
    const ax = Math.cos(b.yaw), az = -Math.sin(b.yaw);
    // the footprint's reach along each axis
    const hx = Math.abs(ax) * HALF[0] + Math.abs(az) * HALF[1], hz = Math.abs(az) * HALF[0] + Math.abs(ax) * HALF[1];
    const ends = [];
    for (const s of [1, -1]) {
      const x = b.x + ax * END * s, z = b.z + az * END * s;
      let clear = true;
      // (nearColliders gives one shared list: used up before the next call)
      for (const c of cm.nearColliders(x, z, 1.5)) {
        if (c.maxY < -1e5 || c.maxX < x - hx || c.minX > x + hx || c.maxZ < z - hz || c.minZ > z + hz) continue;
        // (the bench's own box, if it has one, isn't in the way: it holds the bench's middle and is small)
        if (b.x >= c.minX && b.x <= c.maxX && b.z >= c.minZ && b.z <= c.maxZ && c.maxX - c.minX <= 3 && c.maxZ - c.minZ <= 3) continue;
        clear = false;
        break;
      }
      if (clear) ends.push([x, z]);
    }
    if (ends.length) spots.push({ x: ends[0][0], z: ends[0][1], bx: b.x, bz: b.z, yaw: b.yaw, ends, y: null, dead: false, opened: false, lid: 0, openT: -1, model: null });
  }
  return spots;
}

// what a chest gives: { gun: id or null, wood, metal }. `locked`: the ids of the guns not yet had; `first`: no chest has
// been opened yet (that one always gives a gun, the rest one time in two); with every gun had, materials only, doubled
export function rollLoot(locked, first) {
  const between = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  let wood = between(20, 40), metal = between(10, 20), gun = null;
  if (locked.length) {
    if (first || Math.random() < 0.5) gun = locked[Math.floor(Math.random() * locked.length)];
  } else { wood *= 2; metal *= 2; }
  return { gun, wood, metal };
}

export class Chests {
  constructor(scene, cm, benches) {
    this.cm = cm;
    const t0 = performance.now();
    this.spots = chestSpots(benches, cm);
    this.openedCount = 0;
    log(`[chests] ${this.spots.length} chest spots picked, ${(performance.now() - t0).toFixed(2)} ms`);
    for (const old of scene.children.filter((c) => c.name === 'Chests')) scene.remove(old);
    this.group = new THREE.Group();
    this.group.name = 'Chests';
    this.group.visible = false;
    scene.add(this.group);
    const mat = (color, rough = 0.7, metal = 0) => new THREE.MeshStandardNodeMaterial({ color, roughness: rough, metalness: metal });
    const wood = mat(0x8a5a2b, 0.85), dark = mat(0x5e3b1a, 0.9), metal = mat(0xb8bcc2, 0.35, 0.8);
    this.geometries = [];
    const box = (w, h, d, m, x, y, z, parent) => {
      const g = new THREE.BoxGeometry(w, h, d);
      this.geometries.push(g);
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };
    this.pool = [];
    for (let i = 0; i < POOL; i++) {
      const model = new THREE.Group();
      model.visible = false;
      const [hl, hd] = HALF;
      box(hl * 2, BASE_H, hd * 2, wood, 0, BASE_H / 2, 0, model);
      box(hl * 2 + 0.02, 0.05, 0.06, metal, 0, BASE_H * 0.55, hd, model); // a band round the front
      const lid = new THREE.Group(); // hinged along the back edge, at the top of the base
      lid.position.set(0, BASE_H, -hd);
      box(hl * 2 + 0.02, LID_H, hd * 2 + 0.02, dark, 0, LID_H / 2 - LID_PEEK, hd, lid);
      box(0.06, LID_H + 0.03, hd * 2 + 0.04, metal, -hl * 0.55, LID_H / 2 - LID_PEEK, hd, lid);
      box(0.06, LID_H + 0.03, hd * 2 + 0.04, metal, hl * 0.55, LID_H / 2 - LID_PEEK, hd, lid);
      box(0.08, 0.1, 0.03, metal, 0, 0.0, hd * 2 + 0.01, lid); // a latch
      model.add(lid);
      model.userData.lid = lid;
      model.userData.spot = null;
      this.group.add(model);
      this.pool.push(model);
    }
    this.refreshT = Infinity;
    this._o = new THREE.Vector3();
    this._d = new THREE.Vector3();
    this._c = { minX: -HALF[0], maxX: HALF[0], minY: 0, maxY: BASE_H + LID_H, minZ: -HALF[1], maxZ: HALF[1] };
  }

  // the chest's ground, looked at the first time it's needed: its own height, if it's within LEVEL of the bench's, from
  // either end; else the spot is given up
  level(spot) {
    if (spot.y != null || spot.dead) return !spot.dead;
    const cm = this.cm, by = cm.getGroundHeight(spot.bx, spot.bz, 'person');
    for (const [x, z] of spot.ends) {
      const y = cm.getGroundHeight(x, z, 'person');
      if (Math.abs(y - by) <= LEVEL) { spot.x = x; spot.z = z; spot.y = y; return true; }
    }
    spot.dead = true;
    return false;
  }

  // each frame: `on` whether Build Mode is, `player` the person. Hands out the models, and lifts the lids of chests opening
  update(dt, player, on) {
    this.group.visible = on;
    if (!on) { this.refreshT = Infinity; return; }
    this.refreshT += dt;
    if (this.refreshT >= REFRESH) { this.refreshT = 0; this.assign(player.position); }
    for (const model of this.pool) {
      const s = model.userData.spot;
      if (!s || s.openT < 0 || s.lid >= LID_OPEN) continue;
      s.openT += dt;
      const k = Math.min(1, s.openT / LID_TIME);
      s.lid = LID_OPEN * (1 - (1 - k) * (1 - k)); // (easing out)
      this.pose(model, s);
    }
  }

  pose(model, s) {
    model.userData.lid.rotation.x = -s.lid;
    model.updateMatrixWorld(true); // (the scene doesn't update its children's matrices itself)
  }

  // the models to the nearest chests within DRAW, keeping a model with the spot it already has
  assign(at) {
    const near = [];
    for (const s of this.spots) {
      if (s.dead) continue;
      const d = Math.hypot(s.x - at.x, s.z - at.z);
      if (d <= DRAW) near.push({ s, d });
    }
    near.sort((a, b) => a.d - b.d);
    const want = new Set();
    for (const { s } of near) {
      if (want.size >= POOL) break;
      if (this.level(s)) want.add(s);
    }
    const free = [];
    for (const model of this.pool) {
      const s = model.userData.spot;
      if (s && want.has(s)) want.delete(s);
      else { model.userData.spot = null; model.visible = false; free.push(model); }
    }
    for (const s of want) {
      const model = free.pop();
      if (!model) break;
      model.userData.spot = s;
      model.visible = true;
      model.position.set(s.x, s.y, s.z);
      model.rotation.y = s.yaw;
      this.pose(model, s);
    }
  }

  // whether an unopened chest with a model is within reach of the player (what makes aiming worth working out)
  near(player) {
    for (const model of this.pool) {
      const s = model.userData.spot;
      if (s && !s.opened && model.visible && Math.hypot(s.x - player.x, s.z - player.z) <= REACH) return true;
    }
    return false;
  }

  hide() { this.group.visible = false; this.refreshT = Infinity; }

  // the unopened chest under the crosshair, or null: one whose middle is within REACH of the player, which the ray
  // (from `origin` along unit `dir`, from `minDist` out) meets, with the world no more than half a metre nearer along the
  // ray (`worldDist`, a number or a function giving one, only asked for if a chest is met)
  aimed(ray, minDist, player, worldDist = Infinity) {
    let best = null;
    for (const model of this.pool) {
      const s = model.userData.spot;
      if (!s || s.opened || !model.visible || Math.hypot(s.x - player.x, s.z - player.z) > REACH) continue;
      // the ray in the chest's own frame (turned back by its yaw, set on the ground), where it's a plain box
      const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
      const ox = ray.origin.x - s.x, oz = ray.origin.z - s.z;
      this._o.set(ox * c - oz * sn, ray.origin.y - s.y, ox * sn + oz * c);
      this._d.set(ray.direction.x * c - ray.direction.z * sn, ray.direction.y, ray.direction.x * sn + ray.direction.z * c);
      const t = rayBox(this._o, this._d, this._c, minDist, minDist + REACH + 6);
      if (t != null && (!best || t < best.t)) best = { s, t };
    }
    if (!best) return null;
    const w = typeof worldDist === 'function' ? worldDist() : worldDist;
    return w < best.t - 0.5 ? null : best.s;
  }

  // lifts the lid of a chest from aimed(), for good (the page's life)
  open(spot) {
    if (spot.opened) return;
    spot.opened = true;
    spot.openT = 0;
    this.openedCount++;
  }

  dispose() {
    this.group.removeFromParent();
    for (const g of this.geometries) g.dispose();
    this.group.traverse((o) => { if (o.material) o.material.dispose?.(); });
  }
}
