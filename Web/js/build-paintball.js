import * as THREE from 'three/webgpu';
import { random } from '../lamp-game.js';
import { uv, smoothstep, attribute, float, vec2, sin, cos, positionLocal } from 'three/tsl';
import { roofHeightAt } from './controllers.js';
import { waterLevel, riverDepth, pullToCamera } from './terrain.js';

// Paintball (Build Mode's gun): where a shot lands, and the paint it leaves.
//
// The game has no mesh raycasting (the city is merged, instanced and culled into chunks), so a shot is found from the
// game's own data: it marches along the ray in short steps, and is stopped by the ground (cm.getGroundHeight) or by a
// static collider (cm.nearColliders: a building's outline up to its roof, as roofHeightAt gives it), then bisects back
// to where it crossed. Trees, signs, poles, cars and people aren't in that data: shots go through them for now.
// The paint is one instanced mesh of quads, a ring of the newest MAX_SPLATS, each its own colour, size and turn.

export const MAX_RANGE = 120; // m, how far a shot flies
const STEP = 0.5;             // m between the points a shot is tried at
const BISECT = 6;             // halvings of that to find the crossing (about 1 cm)
export const MAX_SPLATS = 800; // (a Scatter shot adds eight at once)
const LIFT = 0.02;            // m, how far off the surface a splat lies (more at a distance), so it never flickers

const _a = new THREE.Vector3(), _b = new THREE.Vector3();

// The guns: what a click fires. `gap`: ms between shots; `spread`: the half-angle in degrees of the cone the pellets
// fly in; `pellets` per shot; `size`: [least, most] metres across a splat; `auto`: keeps firing while the button is held
// still (build-mode.js). All are there from the start; step 10 (chests) is to make them unlockable.
const gun = (id, name, hex, gap, spread, pellets, size, auto = false) =>
  ({ id, name, hex, css: '#' + hex.toString(16).padStart(6, '0'), color: new THREE.Color(hex), gap, spread, pellets, size, auto });
export const GUNS = [
  gun('marker', 'Marker', 0xFFCB05, 250, 0, 1, [0.6, 1.0]),
  gun('rapid', 'Rapid', 0x2F7BFF, 100, 1.5, 1, [0.3, 0.5], true),
  gun('scatter', 'Scatter', 0xFF3B8D, 700, 5, 8, [0.25, 0.5])
];

// `count` unit directions in a cone of half-angle `degrees` about `dir`, spread evenly over the cone's disc, turned
// from the direction's own right and up so the cone doesn't tilt as the aim does. With no spread: `dir` itself.
export function spreadDirections(dir, degrees, count) {
  if (!(degrees > 0)) return Array.from({ length: count }, () => dir.clone());
  const right = new THREE.Vector3().crossVectors(dir, Math.abs(dir.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(right, dir).normalize();
  const tan = Math.tan(degrees * Math.PI / 180);
  return Array.from({ length: count }, () => {
    const r = tan * Math.sqrt(random()), a = random() * Math.PI * 2;
    return dir.clone().addScaledVector(right, r * Math.cos(a)).addScaledVector(up, r * Math.sin(a)).normalize();
  });
}

// Where a ray from `origin` along `dir` (unit) first meets the world, from `minDist` out to `maxDist` metres, as
// { point, normal, kind: 'ground' | 'wall' | 'roof' | 'water', dist, collider (the box it met, none for ground and water) }, or null if it meets nothing.
export function castWorldRay(cm, origin, dir, maxDist = MAX_RANGE, minDist = 0) {
  return castWorldRays(cm, origin, [dir], maxDist, minDist)[0];
}

// The same for each of several directions from one point (a Scatter shot): the colliders near them gathered once.
export function castWorldRays(cm, origin, dirs, maxDist = MAX_RANGE, minDist = 0) {
  // the colliders the rays pass near, gathered once (nearColliders reuses its list, so it's copied)
  let lo = origin.x, hi = origin.x, lz = origin.z, hz = origin.z;
  for (const d of dirs) {
    const x = origin.x + d.x * maxDist, z = origin.z + d.z * maxDist;
    lo = Math.min(lo, x); hi = Math.max(hi, x); lz = Math.min(lz, z); hz = Math.max(hz, z);
  }
  lo -= 1; hi += 1; lz -= 1; hz += 1;
  const reach = Math.hypot(hi - lo, hz - lz) / 2 + 2;
  const near = cm.nearColliders((lo + hi) / 2, (lz + hz) / 2, reach)
    .filter((c) => !c.stadium && c.maxX >= lo && c.minX <= hi && c.maxZ >= lz && c.minZ <= hz);
  return dirs.map((dir) => traceRay(cm, near, origin, dir, maxDist, minDist));
}

function traceRay(cm, near, origin, dir, maxDist, minDist) {
  const inside = (c, x, y, z) => y >= (c.minY ?? -Infinity) && y <= roofHeightAt(c, x, z);
  // (a built piece, c.build, is thin: the march would step over it, so it's found by a slab test below instead)
  const solid = (x, y, z) => { for (const c of near) if (!c.build && inside(c, x, y, z)) return c; return null; };
  const ground = (x, z) => cm.getGroundHeight(x, z, 'person');
  // the water's surface over the river (and a pool), or null on dry land: paint stops there, not on the bed under it,
  // where it would be hidden
  const water = (x, z) => { const level = waterLevel(x, z); return level != null && riverDepth(x, z) > 0.12 ? level : null; };
  // what stops a point on the ray: 'water', 'ground', a collider, or nothing
  const blocked = (t) => {
    const x = origin.x + dir.x * t, y = origin.y + dir.y * t, z = origin.z + dir.z * t;
    const level = water(x, z);
    if (level != null && y < level && level >= ground(x, z)) return 'water';
    if (y < ground(x, z)) return 'ground';
    return solid(x, y, z);
  };

  // the nearest built piece the ray enters, the march then stopping there at the most
  let bt = Infinity, bc = null, bAxis = 0, bnx = 0, bny = 0, bnz = 0, bSlope = false;
  for (const c of near) {
    if (!c.build) continue;
    // (a ramp's slab is tilted: its own exact entry and normal, build-grid.js raySlope)
    if (c.ray) {
      const r = c.ray(origin, dir, minDist, Math.min(maxDist, bt));
      if (r && r.t < bt) { bt = r.t; bc = c; bSlope = true; bnx = r.nx; bny = r.ny; bnz = r.nz; }
      continue;
    }
    let a = -Infinity, e = Infinity, axis = 0;
    // per axis, the slab's entry and exit (no arrays: this runs per shot per piece near it)
    for (let k = 0; k < 3; k++) {
      const p = k === 0 ? origin.x : k === 1 ? origin.y : origin.z, v = k === 0 ? dir.x : k === 1 ? dir.y : dir.z;
      const mn = k === 0 ? c.minX : k === 1 ? c.minY : c.minZ, mx = k === 0 ? c.maxX : k === 1 ? c.maxY : c.maxZ;
      if (Math.abs(v) < 1e-9) { if (p < mn || p > mx) { e = -Infinity; break; } continue; }
      let n0 = (mn - p) / v, n1 = (mx - p) / v;
      if (n0 > n1) { const w = n0; n0 = n1; n1 = w; }
      if (n0 > a) { a = n0; axis = k; }
      if (n1 < e) e = n1;
    }
    // (a ray that starts inside the piece, or past its entry, isn't stopped by it)
    if (a > e || a < minDist || a > maxDist || a >= bt) continue;
    bt = a; bc = c; bAxis = axis; bSlope = false;
  }
  const limit = bc ? bt : maxDist;

  let t0 = minDist, found = null;
  for (let t = minDist; t <= limit; t += STEP) {
    const b = blocked(t);
    if (b) { found = b; break; }
    t0 = t;
  }
  // (the march's last sample can fall up to a step short of the piece: something of the world's at its face is nearer)
  if (!found && bc) found = blocked(bt);
  if (!found) {
    if (!bc) return null;
    const point = new THREE.Vector3(origin.x + dir.x * bt, origin.y + dir.y * bt, origin.z + dir.z * bt);
    if (bSlope) return { point, normal: new THREE.Vector3(bnx, bny, bnz), kind: bny > 0.5 ? 'roof' : 'wall', dist: bt, collider: bc };
    const v = bAxis === 0 ? dir.x : bAxis === 1 ? dir.y : dir.z;
    const normal = new THREE.Vector3(bAxis === 0 ? -Math.sign(v) : 0, bAxis === 1 ? -Math.sign(v) : 0, bAxis === 2 ? -Math.sign(v) : 0);
    return { point, normal, kind: bAxis === 1 && v < 0 ? 'roof' : 'wall', dist: bt, collider: bc };
  }
  // the crossing lies between t0 (clear) and t1 (stopped)
  let t1 = Math.min(limit, t0 + STEP);
  for (let i = 0; i < BISECT; i++) {
    const m = (t0 + t1) / 2;
    if (blocked(m)) t1 = m; else t0 = m;
  }
  const hit = blocked(t1) || found;
  const point = new THREE.Vector3(origin.x + dir.x * t1, origin.y + dir.y * t1, origin.z + dir.z * t1);

  if (hit === 'water') {
    // (laid on the surface itself, flat)
    point.y = waterLevel(point.x, point.z);
    return { point, normal: new THREE.Vector3(0, 1, 0), kind: 'water', dist: t1 };
  }
  if (hit === 'ground') {
    const h = (x, z) => ground(x, z);
    const normal = new THREE.Vector3(h(point.x - 1, point.z) - h(point.x + 1, point.z), 2, h(point.x, point.z - 1) - h(point.x, point.z + 1)).normalize();
    return { point, normal, kind: 'ground', dist: t1 };
  }
  const c = hit;
  const top = roofHeightAt(c, point.x, point.z);
  if (point.y >= top - 0.35) {
    // a roof, flat or pitched: its slope from its height round about
    const h = (x, z) => roofHeightAt(c, x, z);
    const gx = h(point.x - 0.5, point.z), gx2 = h(point.x + 0.5, point.z), gz = h(point.x, point.z - 0.5), gz2 = h(point.x, point.z + 0.5);
    const ok = [gx, gx2, gz, gz2].every(Number.isFinite);
    const normal = ok ? new THREE.Vector3(gx - gx2, 1, gz - gz2).normalize() : new THREE.Vector3(0, 1, 0);
    return { point, normal, kind: 'roof', dist: t1, collider: c };
  }
  // a wall: its outward side is away from the solid round the point, tried at eight places about it
  const n = _a.set(0, 0, 0);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, sx = point.x + Math.cos(a) * 0.35, sz = point.z + Math.sin(a) * 0.35;
    if (inside(c, sx, point.y, sz)) { n.x += Math.cos(a); n.z += Math.sin(a); }
  }
  const normal = new THREE.Vector3(-n.x, 0, -n.z);
  // (a corner or a thin wall that gives nothing, or one that faces away from the shot, is turned to face it)
  if (normal.lengthSq() < 1e-6 || normal.dot(dir) > 0) normal.set(-dir.x, 0, -dir.z);
  if (normal.lengthSq() < 1e-6) normal.set(0, 1, 0);
  normal.normalize();
  return { point, normal, kind: 'wall', dist: t1, collider: c };
}

// The newest MAX_SPLATS splats of paint, as one mesh of quads in world space (one draw, whatever the count). It isn't
// instanced because the paint has to be drawn over what the ground really looks like, not just where its height says:
// the lawns, sidewalks and banks are laid 15 to 18 cm above it (ground-lifts.js LIFT), and a splat at the ground's height
// would lie under them, unseen. So each is pulled toward the camera along the line of sight (terrain.js pullToCamera,
// the way the road's paint and skid marks are drawn over it), which draws it over those without moving it on the
// screen. That needs the vertices in world space, hence a merged mesh. A wall's splat is pulled far less.
const PULL = { ground: 0.25, wall: 0.03 }; // m of height the draw is pulled over, by what the splat lies on

export class SplatPool {
  constructor(scene, max = MAX_SPLATS) {
    this.max = max;
    this.cursor = 0;
    this.total = 0;
    this.shown = 0;
    // the scene outlives a change to the code: take away the paint a previous run left in it
    for (const old of scene.children.filter((c) => c.name === 'Splats')) scene.remove(old);

    const V = max * 4;
    const geo = new THREE.BufferGeometry();
    const dyn = (array, n) => { const a = new THREE.BufferAttribute(array, n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.pos = dyn(new Float32Array(V * 3), 3);
    this.nor = dyn(new Float32Array(V * 3), 3);
    this.tint = dyn(new Float32Array(V * 3), 3);
    this.seed = dyn(new Float32Array(V), 1);
    this.lift = dyn(new Float32Array(V), 1);
    const uvs = new Float32Array(V * 2), index = new Uint16Array(max * 6);
    for (let i = 0; i < max; i++) {
      uvs.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8);
      index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    }
    geo.setAttribute('position', this.pos);
    geo.setAttribute('normal', this.nor);
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('tint', this.tint);
    geo.setAttribute('seed', this.seed);
    geo.setAttribute('lift', this.lift);
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.setDrawRange(0, 0);

    const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0, transparent: true, depthWrite: false,
      side: THREE.DoubleSide });
    mat.colorNode = attribute('tint', 'vec3');
    // (the quads are in world space: the pull is added to the vertex as it is)
    mat.positionNode = positionLocal.add(pullToCamera(attribute('lift', 'float')));
    {
      // a splat is a handful of overlapping discs: a main blob, lobes round it, and a few small drops flung further out,
      // all placed by the splat's own seed, so no two look alike
      const p = uv().sub(0.5).mul(2);
      const seed = attribute('seed', 'float');
      const disc = (angle, dist, radius) => {
        const centre = vec2(cos(angle), sin(angle)).mul(dist);
        return smoothstep(radius + 0.03, radius - 0.03, p.sub(centre).length());
      };
      let alpha = disc(float(0), float(0), 0.4);
      for (let k = 0; k < 5; k++) alpha = alpha.max(disc(seed.mul(6.2832).add(k * 1.2566), float(0.26 + 0.05 * (k % 2)), 0.2 + 0.04 * (k % 3)));
      for (let k = 0; k < 5; k++) alpha = alpha.max(disc(seed.mul(19.7).add(k * 1.2566 + 0.6), float(0.62 + 0.07 * (k % 3)), 0.05 + 0.025 * (k % 2)));
      mat.opacityNode = alpha.mul(0.95);
    }
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = 'Splats';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
    this.scene = scene;
    this._t = new THREE.Vector3(); this._b = new THREE.Vector3(); this._c = new THREE.Vector3();
  }

  get count() { return this.shown; }

  // paint at `hit` (castWorldRay's result), `size` m across, in `color`
  add(hit, color, size = 0.6 + random() * 0.4) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    this.total++;
    this.shown = Math.min(this.max, this.shown + 1);
    const n = hit.normal, h = size / 2;
    // the quad's sides: along the surface, turned by a random spin about its normal
    const t = this._t.crossVectors(n, Math.abs(n.y) > 0.99 ? _a.set(1, 0, 0) : _a.set(0, 1, 0)).normalize();
    const b = this._b.crossVectors(n, t);
    const spin = random() * Math.PI * 2, cs = Math.cos(spin), sn = Math.sin(spin);
    const ux = t.x * cs + b.x * sn, uy = t.y * cs + b.y * sn, uz = t.z * cs + b.z * sn;
    const vx = -t.x * sn + b.x * cs, vy = -t.y * sn + b.y * cs, vz = -t.z * sn + b.z * cs;
    const lift = LIFT + hit.dist * 0.0003;
    const cx = hit.point.x + n.x * lift, cy = hit.point.y + n.y * lift, cz = hit.point.z + n.z * lift;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const pull = hit.kind === 'wall' ? PULL.wall : PULL.ground;
    for (let k = 0; k < 4; k++) {
      const [a, c] = corners[k], v = i * 4 + k;
      this.pos.setXYZ(v, cx + (ux * a + vx * c) * h, cy + (uy * a + vy * c) * h, cz + (uz * a + vz * c) * h);
      this.nor.setXYZ(v, n.x, n.y, n.z);
      this.tint.setXYZ(v, color.r, color.g, color.b);
      this.lift.setX(v, pull);
    }
    const seed = random();
    for (let k = 0; k < 4; k++) this.seed.setX(i * 4 + k, seed);
    this.mesh.geometry.setDrawRange(0, this.shown * 6); // (the ring fills from the start, so the first `shown` are the live ones)
    for (const a of [this.pos, this.nor, this.tint, this.seed, this.lift]) a.needsUpdate = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

export const MAIZE = new THREE.Color(0xFFCB05);
