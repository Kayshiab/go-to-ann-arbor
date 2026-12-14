// Harvesting (Build Mode's pickaxe): which tree or prop a swing hits, how many hits it takes, and what it gives.
//
// A tree is a thin box collider (main.js obstacleBox) with `knock: { kind: 'tree', trunk, x, z, down }`, added and
// removed as trees stream in and out, so cm.nearColliders finds the ones near the player. The camera's ray through the
// crosshair is tried against each target's box, but only targets within REACH of the player count (a swing is short), and
// not ones the world hides: a wall between the camera and the target stops the swing (paintball.js castWorldRay's
// distance). Champion and spreading trees have no `knock` (they're never knocked over), so they aren't harvestable.
//
// Step 5: parked cars, signs, poles, hydrants, fences, benches and small street props are harvested the same way, from
// the table PROPS. Most are knock items too (knockdowns.js breaks them on the last hit). A parked car has no `knock`: its
// collider carries `parked: car`, and parked-cars.js's forget() takes it away. Small props' boxes are 6 m tall
// (main.js obstacleBox), so a prop's top is cut to its own height; a turned box (`obb`: fences, parked cars) is tried in
// its own frame.

export const REACH = 3;           // m from the player to a tree's foot, or to the nearest point of a car or a turned box
export const WOOD_PER_HIT = 10;
export const WOOD_BONUS = 25;     // on the hit that fells it
// the hits a tree takes: its trunk's radius in tenths of a hand, from a sapling's 3 to an old oak's 12
export const treeHits = (trunk) => Math.min(12, Math.max(3, Math.round(trunk * 24)));

// what each prop gives: its material, the hits it takes, what each hit gives and what the last adds (placeholders until
// the building costs of steps 6 to 9 are set). Kinds not here (carts, shelters) aren't harvested; trees have their own rule.
export const PROPS = {
  parked: { mat: 'metal', hits: 8, per: 5, bonus: 40 },
  lamp: { mat: 'metal', hits: 4, per: 5, bonus: 15 },
  signal: { mat: 'metal', hits: 4, per: 5, bonus: 15 },
  sign: { mat: 'metal', hits: 2, per: 5, bonus: 5 },
  hydrant: { mat: 'metal', hits: 3, per: 5, bonus: 10 },
  utility: { mat: 'wood', hits: 6, per: 10, bonus: 20 },
  pump: { mat: 'metal', hits: 4, per: 5, bonus: 10 },
  fence: { mat: 'metal', hits: 2, per: 3, bonus: 4 },
  backstop: { mat: 'metal', hits: 2, per: 3, bonus: 4 },
  chainlink: { mat: 'metal', hits: 2, per: 3, bonus: 4 },
  poolfence: { mat: 'metal', hits: 2, per: 3, bonus: 4 },
  yardfence: { mat: 'wood', hits: 2, per: 3, bonus: 4 },
  bench: { mat: 'wood', hits: 2, per: 3, bonus: 4 },
  picnic: { mat: 'wood', hits: 2, per: 3, bonus: 4 },
  postbox: { mat: 'wood', hits: 2, per: 3, bonus: 4 },
  trash: { mat: 'metal', hits: 2, per: 3, bonus: 4 },
  mailbox: { mat: 'metal', hits: 2, per: 3, bonus: 4 },
  rack: { mat: 'metal', hits: 2, per: 3, bonus: 4 },
  grill: { mat: 'metal', hits: 2, per: 3, bonus: 4 },
  flagpole: { mat: 'metal', hits: 2, per: 3, bonus: 4 },
  fountain: { mat: 'metal', hits: 2, per: 3, bonus: 4 },
  chair: { mat: 'metal', hits: 2, per: 3, bonus: 4 },
  table: { mat: 'metal', hits: 2, per: 3, bonus: 4 },
};
// a tree's: wood, by its trunk
export const treeProps = (trunk) => ({ mat: 'wood', hits: treeHits(trunk), per: WOOD_PER_HIT, bonus: WOOD_BONUS });

// the distance along the ray (from `origin` along unit `dir`) at which it first enters box `c`, from `lo` to `hi`, or
// null if it misses (the slab test)
export function rayBox(origin, dir, c, lo, hi) {
  let t0 = lo, t1 = hi;
  const axes = [[origin.x, dir.x, c.minX, c.maxX], [origin.y, dir.y, c.minY, c.maxY], [origin.z, dir.z, c.minZ, c.maxZ]];
  for (const [o, d, min, max] of axes) {
    if (Math.abs(d) < 1e-9) { if (o < min || o > max) return null; continue; }
    let a = (min - o) / d, b = (max - o) / d;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return null;
  }
  return t0;
}

const _o = { x: 0, y: 0, z: 0 }, _d = { x: 0, y: 0, z: 0 };
const _box = { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0 }, _cut = { ..._box };
// the same for a box turned about its middle (`o`: { cx, cz, hx, hz, cs, sn }, as controllers.js reads it), from `minY` to
// `maxY`: the ray moved into the box's own frame, where it's an ordinary box (a rigid move keeps the distances)
function rayObb(origin, dir, o, minY, maxY, lo, hi) {
  const dx = origin.x - o.cx, dz = origin.z - o.cz;
  _o.x = dx * o.cs - dz * o.sn; _o.y = origin.y; _o.z = dx * o.sn + dz * o.cs;
  _d.x = dir.x * o.cs - dir.z * o.sn; _d.y = dir.y; _d.z = dir.x * o.sn + dir.z * o.cs;
  _box.minX = -o.hx; _box.maxX = o.hx; _box.minZ = -o.hz; _box.maxZ = o.hz; _box.minY = minY; _box.maxY = maxY;
  return rayBox(_o, _d, _box, lo, hi);
}

// how far (horizontally) the point (x, z) is from a turned box: 0 inside it
function obbGap(o, x, z) {
  const dx = x - o.cx, dz = z - o.cz;
  const u = Math.abs(dx * o.cs - dz * o.sn) - o.hx, v = Math.abs(dx * o.sn + dz * o.cs) - o.hz;
  return Math.hypot(Math.max(0, u), Math.max(0, v));
}

// The target a swing along the camera ray hits: { collider, kind, item, car, point, dist } or null. `kind` is 'tree', a
// key of PROPS or 'parked'; `item` is the collider's knock item (null for a parked car, whose record is `car`).
// `minDist`: the camera's distance behind the player (what's nearer is theirs); `worldDist`: how far the ray goes
// before the ground or a building stops it (Infinity if it doesn't).
export function pickTarget(cm, origin, dir, minDist, player, worldDist = Infinity) {
  let best = null;
  for (const c of cm.nearColliders(player.x, player.z, REACH + 4)) {
    if (c.maxY < -1e5) continue;
    const k = c.knock, car = c.parked;
    let kind, top = c.maxY;
    if (k) {
      if (k.down || k.harvested) continue;
      kind = k.kind;
      if (kind !== 'tree') {
        if (!PROPS[kind]) continue;
        if (typeof k.height === 'number' && typeof k.g === 'number') top = Math.min(top, k.g + k.height + 0.2);
      }
    } else if (car) {
      if (car.gone || (car.tumble && !car.tumble.rested)) continue; // (one lying where it came to rest can be broken)
      kind = 'parked';
    } else continue;
    const o = c.obb;
    // within reach: a car or a turned box from its nearest point, anything else from its foot
    if (o) { if (obbGap(o, player.x, player.z) > REACH) continue; }
    else if (Math.hypot(k.x - player.x, k.z - player.z) > REACH) continue;
    const lo = minDist, hi = minDist + REACH + 6;
    if (!o && top !== c.maxY) { _cut.minX = c.minX; _cut.maxX = c.maxX; _cut.minZ = c.minZ; _cut.maxZ = c.maxZ; _cut.minY = c.minY; _cut.maxY = top; }
    const t = o ? rayObb(origin, dir, o, c.minY, top, lo, hi) : rayBox(origin, dir, top === c.maxY ? c : _cut, lo, hi);
    if (t == null) continue;
    if (!best || t < best.dist) best = { collider: c, kind, item: k || null, car: car || null, dist: t };
  }
  // (the target's own box is what the world's ray meets there, and roofHeightAt pads a plain box by half a metre, so it's
  // met that much early: only something clearly nearer than that hides the target)
  if (!best || worldDist < best.dist - 1) return null;
  best.point = { x: origin.x + dir.x * best.dist, y: origin.y + dir.y * best.dist, z: origin.z + dir.z * best.dist };
  return best;
}

// (step 4's name, for a caller that wants only trees)
export function pickTree(cm, origin, dir, minDist, player, worldDist = Infinity) {
  const hit = pickTarget(cm, origin, dir, minDist, player, worldDist);
  return hit && hit.kind === 'tree' ? hit : null;
}
