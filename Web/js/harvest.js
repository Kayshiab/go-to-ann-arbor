// Harvesting (Build Mode's pickaxe): which tree a swing hits, how many hits it takes, and what it gives.
//
// A tree is a thin box collider (main.js obstacleBox) with `knock: { kind: 'tree', trunk, x, z, down }`, added and
// removed as trees stream in and out, so cm.nearColliders finds the ones near the player. The camera's ray through the
// crosshair is tried against each tree's box, but only trees within REACH of the player count (a swing is short), and
// not ones the world hides: a wall between the camera and the tree stops the swing (paintball.js castWorldRay's
// distance). Champion and spreading trees have no `knock` (they're never knocked over), so they aren't harvestable.

export const REACH = 3;           // m from the player to a tree's foot
export const WOOD_PER_HIT = 10;
export const WOOD_BONUS = 25;     // on the hit that fells it
// the hits a tree takes: its trunk's radius in tenths of a hand, from a sapling's 3 to an old oak's 12
export const treeHits = (trunk) => Math.min(12, Math.max(3, Math.round(trunk * 24)));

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

// The tree a swing along the camera ray hits: { collider, item, point, dist } or null. `minDist`: the camera's distance
// behind the player (what's nearer is theirs); `worldDist`: how far the ray goes before the ground or a building
// stops it (Infinity if it doesn't).
export function pickTree(cm, origin, dir, minDist, player, worldDist = Infinity) {
  let best = null;
  for (const c of cm.nearColliders(player.x, player.z, REACH + 2)) {
    const k = c.knock;
    if (!k || k.kind !== 'tree' || k.down || c.maxY < -1e5) continue;
    if (Math.hypot(k.x - player.x, k.z - player.z) > REACH) continue;
    const t = rayBox(origin, dir, c, minDist, minDist + REACH + 6);
    if (t == null) continue;
    if (!best || t < best.dist) best = { collider: c, item: k, dist: t };
  }
  // (the tree's own box is what the world's ray meets there, and roofHeightAt pads a plain box by half a metre, so it's
  // met that much early: only something clearly nearer than that hides the tree)
  if (!best || worldDist < best.dist - 1) return null;
  best.point = { x: origin.x + dir.x * best.dist, y: origin.y + dir.y * best.dist, z: origin.z + dir.z * best.dist };
  return best;
}
