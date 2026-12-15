// Kerrytown Night Run's people, planned: where the spectators stand, what they do as the cars come by, and the
// starter's whole performance on the line (the poses, where she stands, when she gets out of the way). Nothing here
// needs three.js or a page, so it can be checked on its own (Assets/Tests/night-run-crowd.test.mjs); night-run-crowd.js
// puts it on the game's skinned people (pedestrians.js PersonRig) and draws it.
//
// World metres: x east, z south; a heading is atan2(dx, dz). A person's own frame (their hand targets): x to their
// left, y up from the ground under them, z ahead, for someone 1.75 m tall (scaled by their height).
import { distToLine } from './night-run-course.js';
const dist = (dx, dz) => Math.sqrt(dx * dx + dz * dz); // (Math.hypot allocates in V8's hot loops)

export const CROWD_MAX = 128; // spectators at most
export const ROAD_CLEAR = 7; // m: nobody closer to the lap's centre line than this
export const SPACING = 0.7; // m: nobody closer to anybody else than this
export const SIDEWALK_BAND = 4.2; // m back from the curb at most (a sidewalk is 4.6 m)
// The grid's two lanes, either side of Kingsley's centre line, and how wide a car in one is (with the starter's body)
export const LANE = { offset: 2.3, half: 1.0, body: 0.3 };
// The starter's dodge: a moving car whose path is about to pass within `miss` of her (inside `horizon` s), or one
// already within `near` and pointed at her (inside `cone` rad either side). She dives `distance` m clear at `speed`.
export const DODGE = { near: 3, cone: 0.45, miss: 2.0, horizon: 0.8, minSpeed: 0.8, distance: 1.9, speed: 3.8 };
export const DIVE_DURATION = 2.5; // s (pedestrians.js PEDESTRIAN_DIVE_DURATION)
// Where she works: `ahead` m past the finish line on the centre line through the start, then on the north sidewalk
// `curbAhead` m past the line, `curbLat` m off the centre (Kingsley's curb is 4.75 m out)
export const STATION = { ahead: 4.5, curbAhead: 6.5, curbLat: 5.9 };
const CAR_EYE = 0.75; // m: a car's middle, where heads look

// --- small helpers -----------------------------------------------------------------------------------------------
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const clampAbs = (x, m) => (x < -m ? -m : x > m ? m : x);
export const smooth = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
export const wrap = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
export const hash01 = (x) => { const v = Math.sin(x * 12.9898) * 43758.5453; return v - Math.floor(v); };
// a seeded generator (mulberry32): the same seed, the same crowd
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The start's own frame: along Kingsley from the lap's first point (the course's way) and across it (+ to the left of
// the way the cars go: north on Kingsley)
export function courseFrame(course) {
  const L = course.lap, dx = L[2] - L[0], dz = L[3] - L[1], len = dist(dx, dz);
  const fx = dx / len, fz = dz / len;
  return { x0: L[0], z0: L[1], fx, fz, lx: fz, lz: -fx, heading: Math.atan2(fx, fz) };
}
export const alongOf = (F, x, z) => (x - F.x0) * F.fx + (z - F.z0) * F.fz;
export const latOf = (F, x, z) => (x - F.x0) * F.lx + (z - F.z0) * F.lz;
const at = (F, along, lat, out) => { out.x = F.x0 + F.fx * along + F.lx * lat; out.z = F.z0 + F.fz * along + F.lz * lat; return out; };
// In (or partly in) either of the grid's lanes, by the lateral offset from the centre line
export const inGridLane = (lat, pad = LANE.body) => Math.abs(Math.abs(lat) - LANE.offset) < LANE.half + pad;

// --- the roads, for keeping people off them -----------------------------------------------------------------------
// The road segments (GEO.roads: [name, width, ...,, centre line]) within `box` [x0, z0, x1, z1] (grown by 30 m), flat:
// ax, az, bx, bz, half width
export function roadIndex(roads, box) {
  const out = [];
  const [x0, z0, x1, z1] = box;
  for (const r of roads || []) {
    const w = r[1], L = r[5];
    if (!Array.isArray(L)) continue;
    for (let i = 2; i < L.length; i += 2) {
      const ax = L[i - 2], az = L[i - 1], bx = L[i], bz = L[i + 1];
      if (Math.max(ax, bx) < x0 - 30 || Math.min(ax, bx) > x1 + 30 || Math.max(az, bz) < z0 - 30 || Math.min(az, bz) > z1 + 30) continue;
      out.push(ax, az, bx, bz, w / 2);
    }
  }
  return Float64Array.from(out);
}
// How far (x, z) is inside the nearest road's edge (> 0: on the road), from roadIndex's segments
export function roadDepth(segs, x, z) {
  let best = -Infinity;
  for (let i = 0; i < segs.length; i += 5) {
    const ax = segs[i], az = segs[i + 1], dx = segs[i + 2] - ax, dz = segs[i + 3] - az, len2 = dx * dx + dz * dz;
    const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
    const d = segs[i + 4] - dist(x - ax - dx * t, z - az - dz * t);
    if (d > best) best = d;
  }
  return best;
}

// --- where the crowd goes -----------------------------------------------------------------------------------------
// Stretches of sidewalk, each along a street's centre line (`line`, from `from` to `to` m along it), on its `sides`
// (+1 left of the line's way, -1 right), with about `count` people. `curb`: the curb's offset when there's no road
// data; `focus`: a point they turn a little towards; `watch`: where they look while no car is near.
export function crowdZones(course) {
  const L = course.lap, zones = [];
  const g = course.grid;
  // E Kingsley round the start and finish: both sidewalks, dense
  zones.push({ name: 'Start', line: [L[0], L[1], L[2], L[3]], from: 1.5, to: 52, sides: [1, -1], count: 64, curb: 4.75, watch: [g.x, g.z], size: [5, 8] });
  // N Fifth past Kerrytown and the market: from the lap's corner at Fifth south past the market (z -566 to -440)
  const fifth = [];
  for (let i = 2; i < L.length; i += 2) { fifth.push(L[i], L[i + 1]); if (L[i + 1] > -440) break; }
  if (fifth.length >= 4 && Math.abs(fifth[0] - 209) < 6) {
    const from = Math.max(0, -566 - fifth[1]), to = from + 126;
    zones.push({ name: 'Market', line: fifth, from, to, sides: [1, -1], count: 40, curb: 8, watch: null, size: [3, 6] });
  }
  // The Depot: the outside of the corner at the foot of N Main, behind the barriers straight on: Depot St's north
  // sidewalk and N Main's east sidewalk north of it
  let depot = -1;
  for (let i = 0; i < L.length; i += 2) if (dist(L[i] - 95, L[i + 1] + 1040) < 4) depot = i;
  if (depot > 0) {
    const cx = L[depot], cz = L[depot + 1];
    zones.push({ name: 'Depot', line: [cx, cz + 1, 143, -1020], from: 9, to: 34, sides: [1], count: 12, curb: 8.4, focus: [cx, cz], watch: [L[depot - 2], L[depot - 1]], size: [3, 5] });
    zones.push({ name: 'Depot Main', line: [cx, cz + 1, 108, -1108], from: 11, to: 40, sides: [-1], count: 12, curb: 9.25, focus: [cx, cz + 8], watch: [L[depot - 2], L[depot - 1]], size: [3, 5] });
  }
  return zones;
}

// The point `s` m along polyline P ([x0, z0, x1, z1, ...]), with the way it runs, into out ({ x, z, fx, fz })
function along(P, s, out) {
  let i = 2;
  for (; i < P.length - 2; i += 2) {
    const len = dist(P[i] - P[i - 2], P[i + 1] - P[i - 1]);
    if (s <= len) break;
    s -= len;
  }
  const ax = P[i - 2], az = P[i - 1], dx = P[i] - ax, dz = P[i + 1] - az, len = dist(dx, dz) || 1;
  out.fx = dx / len; out.fz = dz / len;
  out.x = ax + out.fx * s; out.z = az + out.fz * s;
  return out;
}
const polyLength = (P) => { let s = 0; for (let i = 2; i < P.length; i += 2) s += dist(P[i] - P[i - 2], P[i + 1] - P[i - 1]); return s; };

// Personalities: what they do standing (IDLE) and when the cars come (ACT)
export const IDLE = { RELAXED: 0, CROSSED: 1, HIPS: 2, POCKETS: 3, ONE_HIP: 4 };
export const ACT = { CLAP: 0, ARMS_UP: 1, FIST: 2, WAVE: 3, HOP: 4, POINT: 5 };
const STYLE_FLAGS = { MAIZE_BLUE: 2, CASUAL: 4 }; // pedestrians.js PERSON_STYLE

/**
 * The crowd for `course`: { people, groups, flares }. Options: `roads` (GEO.roads, to find the curbs and keep off the
 * streets), `onSidewalk(x, z)` (a stand must pass it), `avoid` ([[x, z, r], ...] kept clear: lamp posts, the gantry),
 * `spots` (extra places: [{ x, z, count?, heading? }]), `seed`, `max`.
 * Each person: { x, z, face, zone, group, seed, female, scale, girth, hair, style, idles, acts, phone, energy, off,
 * idleLen, actLen, watchX, watchZ }; each group { x, z, zone, members }; each flare { x, z, yaw, seed }.
 */
export function planSpectators(course, { roads = null, onSidewalk = null, avoid = [], spots = [], seed = 7, max = CROWD_MAX } = {}) {
  const rand = rng(seed);
  const zones = crowdZones(course);
  const F = courseFrame(course);
  const line = course.line || course.lap;
  // everything kept clear: the gantry's towers, the starter's place on the sidewalk, the caller's
  const f = course.finish, fx = Math.sin(f.heading), fz = Math.cos(f.heading), W = f.half + 2.2;
  const keep = [[f.x + fz * W, f.z - fx * W, 1.4], [f.x - fz * W, f.z + fx * W, 1.4], ...avoid.map((a) => [a[0], a[1], a[2] ?? 0.8])];
  const fa = alongOf(F, f.x, f.z), cs = at(F, fa + STATION.curbAhead, STATION.curbLat, {});
  keep.push([cs.x, cs.z, 2.4]);
  // the road data near the zones only
  let segs = null;
  if (roads) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const zn of zones) for (let i = 0; i < zn.line.length; i += 2) { x0 = Math.min(x0, zn.line[i]); x1 = Math.max(x1, zn.line[i]); z0 = Math.min(z0, zn.line[i + 1]); z1 = Math.max(z1, zn.line[i + 1]); }
    for (const sp of spots) { x0 = Math.min(x0, sp.x); x1 = Math.max(x1, sp.x); z0 = Math.min(z0, sp.z); z1 = Math.max(z1, sp.z); }
    segs = roadIndex(roads, [x0, z0, x1, z1]);
  }
  const people = [], groups = [], flares = [];
  // a 1 m grid of who's placed, for the spacing check
  const cells = new Map(), key = (ix, iz) => ix * 73856093 + iz;
  const crowded = (x, z, r) => {
    const ix = Math.floor(x), iz = Math.floor(z);
    for (let i = ix - 1; i <= ix + 1; i++) for (let j = iz - 1; j <= iz + 1; j++) {
      const c = cells.get(key(i, j));
      if (c) for (const q of c) if (dist(q[0] - x, q[1] - z) < r) return true;
    }
    return false;
  };
  const mark = (x, z) => { const k = key(Math.floor(x), Math.floor(z)); (cells.get(k) || cells.set(k, []).get(k)).push([x, z]); };
  const fits = (x, z, r = SPACING + 0.06) => {
    if (distToLine(line, x, z) < ROAD_CLEAR + 0.2 || distToLine(course.lap, x, z) < ROAD_CLEAR + 0.2) return false;
    if (segs && roadDepth(segs, x, z) > -0.3) return false;
    if (onSidewalk && !onSidewalk(x, z)) return false;
    for (const [kx, kz, kr] of keep) if (dist(kx - x, kz - z) < kr) return false;
    return !crowded(x, z, r);
  };
  // the curb's offset from the line at a point along it (the first offset out from it that's off every road)
  const P = {};
  const curbAt = (zone, s, side) => {
    along(zone.line, s, P);
    if (!segs) return zone.curb;
    const lx = P.fz * side, lz = -P.fx * side;
    const off = (o) => roadDepth(segs, P.x + lx * o, P.z + lz * o) < 0;
    for (let o = 2; o < 30; o += 0.2) if (off(o) && off(o + 0.75) && off(o + 1.5)) return o;
    return zone.curb;
  };
  const person = (x, z, face, zone, group, watch) => {
    const female = rand() < 0.48, r = rand();
    const energy = 0.45 + rand() * 0.9;
    const calm = energy < 0.75, wild = energy > 1.1;
    const acts = calm ? [ACT.CLAP, ACT.CLAP, ACT.POINT, ACT.WAVE] : wild ? [ACT.ARMS_UP, ACT.HOP, ACT.FIST, ACT.HOP, ACT.CLAP]
      : [ACT.CLAP, ACT.FIST, ACT.WAVE, ACT.ARMS_UP, ACT.POINT];
    const idles = [[IDLE.RELAXED, IDLE.CROSSED, IDLE.HIPS, IDLE.POCKETS, IDLE.ONE_HIP][Math.floor(rand() * 5)], [IDLE.RELAXED, IDLE.POCKETS, IDLE.ONE_HIP, IDLE.CROSSED][Math.floor(rand() * 4)]];
    const fan = rand();
    const p = {
      x, z, face, zone: zone.name, group,
      seed: 1000 + Math.floor(rand() * 90000), female,
      scale: female ? 0.92 + 0.09 * r : 0.97 + 0.09 * r,
      girth: 0.9 + rand() * 0.25,
      hair: female ? 0.35 + rand() * 0.65 : rand() * 0.35,
      // (a quarter in maize and blue: it's Ann Arbor; most dressed for a night out on the street)
      style: (fan < 0.25 ? STYLE_FLAGS.MAIZE_BLUE : 0) + (fan > 0.15 && fan < 0.85 ? STYLE_FLAGS.CASUAL : 0),
      idles, acts,
      phone: rand() < 0.22 ? (rand() < 0.75 ? 1 : 0) : -1, // the hand holding a phone up, its light on (or -1)
      energy, off: rand() * 40,
      idleLen: 8 + rand() * 6, actLen: 1.5 + rand() * 1.4,
      watchX: watch ? watch[0] : x, watchZ: watch ? watch[1] : z
    };
    return p;
  };

  const placeGroup = (zone, x0, z0, ux, uz, nx, nz, n, rows, faceBase, watchFor) => {
    // n people in `rows` rows from (x0, z0) along (ux, uz), back from the curb along (nx, nz) (away from the road)
    const g = { x: 0, z: 0, zone: zone.name, members: [] };
    for (let k = 0; k < n && people.length < max; k++) {
      const row = k % rows, col = Math.floor(k / rows);
      const a = col * 0.86 + (row ? 0.43 : 0) + (rand() - 0.5) * 0.24;
      const b = row * 0.82 + rand() * 0.22;
      const x = x0 + ux * a + nx * b, z = z0 + uz * a + nz * b;
      if (!fits(x, z)) continue;
      let face = faceBase + (rand() - 0.5) * 0.6;
      if (zone.focus) face = face + wrap(Math.atan2(zone.focus[0] - x, zone.focus[1] - z) - face) * 0.5;
      const p = person(x, z, wrap(face), zone, groups.length, watchFor(x, z));
      mark(x, z);
      people.push(p);
      g.members.push(people.length - 1);
      g.x += x; g.z += z;
    }
    if (!g.members.length) return null;
    g.x /= g.members.length; g.z /= g.members.length;
    groups.push(g);
    return g;
  };
  const flare = (x, z) => {
    if (flares.length >= 12 || !fits(x, z, 0.6)) return;
    flares.push({ x, z, yaw: rand() * Math.PI * 2, seed: rand() * 100 });
  };

  for (const zone of zones) {
    const total = polyLength(zone.line), to = Math.min(zone.to, total - 0.5), from = zone.from;
    const [gMin, gMax] = zone.size;
    for (const side of zone.sides) {
      // groups spread along the whole stretch, each about the same share of its people
      const quota = Math.round(zone.count / zone.sides.length);
      const G = Math.max(1, Math.round(quota / ((gMin + gMax) / 2))), slot = (to - from) / G;
      let placed = 0;
      for (let k = 0; k < G && people.length < max; k++) {
        const n = Math.max(gMin, Math.min(gMax, Math.round((quota - placed) / (G - k)) + Math.floor(rand() * 3) - 1));
        const rows = n >= 5 || (zone.name === 'Start' && n >= 4) ? 2 : 1;
        const glen = Math.ceil(n / rows) * 0.86;
        const s = Math.max(from, Math.min(to - glen, from + slot * (k + 0.5) - glen / 2 + (rand() - 0.5) * Math.max(0, slot - glen - 1) * 0.6));
        along(zone.line, s, P);
        const lx = P.fz * side, lz = -P.fx * side; // out from the line on this side
        const curb = curbAt(zone, s + glen / 2, side);
        const off = Math.max(curb + 0.55, ROAD_CLEAR + 0.4) + rand() * 0.15;
        if (off > curb + SIDEWALK_BAND - 0.9) continue;
        const x0 = P.x + lx * off, z0 = P.z + lz * off;
        const faceBase = Math.atan2(-lx, -lz); // facing the street
        const watchFor = zone.watch ? () => zone.watch : (x, z) => upstream(course, x, z);
        const g = placeGroup(zone, x0, z0, P.fx, P.fz, lx, lz, n, rows, faceBase, watchFor);
        if (!g) continue;
        placed += g.members.length;
        // a red flare on the ground at the crowd's edges: either end of the stretch, and now and then between groups
        if (k === 0) flare(x0 - P.fx * 0.9 - lx * 0.25, z0 - P.fz * 0.9 - lz * 0.25);
        else if (k === G - 1 || rand() < 0.2) flare(x0 + P.fx * (glen + 0.5) - lx * 0.25, z0 + P.fz * (glen + 0.5) - lz * 0.25);
      }
    }
  }
  // the caller's own places: a small group round each
  for (const sp of spots) {
    const n = Math.max(1, Math.min(10, sp.count ?? 5));
    const face = sp.heading ?? Math.atan2(-(sp.x - (lineNearest(line, sp.x, sp.z).x)), -(sp.z - lineNearest(line, sp.x, sp.z).z));
    const zone = { name: 'Spot', focus: null };
    const g = { x: 0, z: 0, zone: 'Spot', members: [] };
    for (let k = 0, tries = 0; k < n && tries < n * 8 && people.length < max; tries++) {
      const a = rand() * Math.PI * 2, r = 0.4 + rand() * 1.6, x = sp.x + Math.cos(a) * r, z = sp.z + Math.sin(a) * r;
      if (!fits(x, z)) continue;
      people.push(person(x, z, wrap(face + (rand() - 0.5) * 0.6), zone, groups.length, upstream(course, x, z)));
      mark(x, z);
      g.members.push(people.length - 1); g.x += x; g.z += z; k++;
    }
    if (g.members.length) { g.x /= g.members.length; g.z /= g.members.length; groups.push(g); }
  }
  return { people, groups, flares };
}

// The nearest point of polyline P to (x, z)
function lineNearest(P, x, z) {
  let best = Infinity, bx = x, bz = z;
  for (let i = 2; i < P.length; i += 2) {
    const ax = P[i - 2], az = P[i - 1], dx = P[i] - ax, dz = P[i + 1] - az, len2 = dx * dx + dz * dz;
    const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
    const px = ax + dx * t, pz = az + dz * t, d = dist(x - px, z - pz);
    if (d < best) { best = d; bx = px; bz = pz; }
  }
  return { x: bx, z: bz, d: best };
}
// Where cars come from, seen from (x, z): the lap 30 m before its nearest point
function upstream(course, x, z) {
  const L = course.lap, A = course.lapAt;
  let best = Infinity, s = 0;
  for (let i = 2; i < L.length; i += 2) {
    const ax = L[i - 2], az = L[i - 1], dx = L[i] - ax, dz = L[i + 1] - az, len2 = dx * dx + dz * dz;
    const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
    const d = dist(x - ax - dx * t, z - az - dz * t);
    if (d < best) { best = d; s = A ? A[i / 2 - 1] + (A[i / 2] - A[i / 2 - 1]) * t : 0; }
  }
  const P = along(L, Math.max(0, s - 30), {});
  return [P.x, P.z];
}

// --- cheering -----------------------------------------------------------------------------------------------------
// How hard someone at (x, z) wants to cheer now (0..1) for the cars [{ x, z, speed }]: the nearest fast car within
// ~30 m most (a car stood still near them hardly at all)
export function cheerTarget(x, z, cars) {
  let best = 0;
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i], d = dist(c.x - x, c.z - z);
    if (d > 32) continue;
    const v = Math.abs(c.speed || 0);
    const k = (1 - smooth(7, 32, d)) * (v < 1 ? 0.12 : 0.3 + 0.7 * smooth(3, 24, v));
    if (k > best) best = k;
  }
  return best;
}
// Easing towards it: quick to rise, slow to settle after the cars have gone
export function stepCheer(e, target, dt) {
  const tau = target > e ? 0.22 : 2.2;
  return e + (target - e) * (1 - Math.exp(-dt / tau));
}
// The crowd's mood from the race itself, at least this excited (`d`: m from the finish line)
export function phaseBias(phase, t, d, count = 0) {
  const start = 1 - smooth(45, 90, d);
  switch (phase) {
    case 'countdown': return start * (0.2 + 0.1 * (3 - Math.min(3, count || 3)));
    case 'go': return start * 0.95;
    case 'running': return 0.08 + start * 0.85 * (1 - smooth(2, 7, t));
    case 'finished': return 0.08 + start * (0.85 - 0.45 * smooth(6, 12, t));
    case 'reveal': return 0.05;
    default: return 0;
  }
}

// The nearest car to (x, z) within `range` (index, or -1), and its distance in out.d
export function nearestCar(x, z, cars, range, out) {
  let best = range, idx = -1;
  for (let i = 0; i < cars.length; i++) {
    const d = dist(cars[i].x - x, cars[i].z - z);
    if (d < best) { best = d; idx = i; }
  }
  out.d = best;
  return idx;
}
// Head angles looking from a head at height `eye` over (x, z), turned `yaw`, at a point (tx, tz) `ty` m up: [turn, nod]
// (+turn to the left, +nod down), the turn kept to what a neck does
export function lookAngles(x, z, yaw, tx, tz, ty, eye, out) {
  const d = dist(tx - x, tz - z);
  out[0] = clampAbs(wrap(Math.atan2(tx - x, tz - z) - yaw), 1.25);
  out[1] = Math.max(-0.12, Math.min(0.5, Math.atan2(eye - ty, Math.max(d, 0.5))));
  return out;
}

// --- a spectator's pose -------------------------------------------------------------------------------------------
const set3 = (o, x, y, z) => { o[0] = x; o[1] = y; o[2] = z; return o; };
const _A = [[0, 0, 0], [0, 0, 0]], _B = [[0, 0, 0], [0, 0, 0]], _C = [[0, 0, 0], [0, 0, 0]], _D = [[0, 0, 0], [0, 0, 0]];
const _oA = [0, 0], _oB = [0, 0], _oC = [0, 0], _oD = [0, 0];
// the hands standing (k: an IDLE), into h (and elbows out, o)
function idleHands(k, t, h, o) {
  const b = 0.012 * Math.sin(t * 1.3);
  o[0] = o[1] = 0;
  switch (k) {
    case IDLE.CROSSED: set3(h[0], -0.1, 1.17 + b, 0.2); set3(h[1], 0.11, 1.14 + b, 0.19); o[0] = o[1] = 0.3; break;
    case IDLE.HIPS: set3(h[0], 0.2, 1.0, -0.03); set3(h[1], -0.2, 1.0, -0.03); o[0] = o[1] = 1.3; break;
    case IDLE.POCKETS: set3(h[0], 0.165, 0.93, 0.07); set3(h[1], -0.165, 0.93, 0.07); o[0] = o[1] = 0.5; break;
    case IDLE.ONE_HIP: set3(h[0], 0.2, 1.0, -0.03); set3(h[1], -0.25, 0.84 + b, 0.05); o[0] = 1.3; break;
    default: set3(h[0], 0.245, 0.84 + b, 0.04); set3(h[1], -0.245, 0.84 - b, 0.04);
  }
}
// the hands at a cheer (k: an ACT) as excited as e, `turn` where the head looks (for pointing); returns the hop (m)
function actHands(k, t, e, turn, hand, h, o) {
  const TAU = Math.PI * 2;
  o[0] = o[1] = 0;
  switch (k) {
    case ACT.CLAP: {
      const f = 2.6 + 1.6 * e, apart = 0.035 + 0.085 * (0.5 + 0.5 * Math.sin(TAU * f * t));
      const y = 1.17 + 0.32 * smooth(0.6, 1, e); // up over the head when it's wild
      set3(h[0], apart, y, 0.3 - 0.06 * smooth(0.6, 1, e)); set3(h[1], -apart, y, 0.3 - 0.06 * smooth(0.6, 1, e));
      return 0;
    }
    case ACT.ARMS_UP: case ACT.HOP: {
      const y = lerp(1.5, 2.02, smooth(0.2, 0.8, e)), w = 0.13 * e, f = 1.25 + 0.5 * e;
      set3(h[0], 0.27 + w * Math.sin(TAU * f * t), y - 0.05 * Math.abs(Math.sin(TAU * f * t)), 0.12);
      set3(h[1], -0.27 + w * Math.sin(TAU * f * t + 0.7), y - 0.05 * Math.abs(Math.sin(TAU * f * t + 0.7)), 0.12);
      if (k !== ACT.HOP) return 0;
      const ph = (t * 1.7) % 1;
      return ph < 0.5 ? 0.13 * smooth(0.45, 0.85, e) * 4 * (ph / 0.5) * (1 - ph / 0.5) : 0;
    }
    case ACT.FIST: {
      const pump = 0.5 - 0.5 * Math.cos(TAU * 1.9 * t);
      const s = hand ? -1 : 1;
      set3(h[hand], s * 0.2, 1.62 + 0.36 * pump * (0.4 + 0.6 * e), 0.2);
      set3(h[1 - hand], -s * 0.23, 0.95 + 0.25 * e, 0.12);
      o[1 - hand] = 0.4;
      return 0;
    }
    case ACT.WAVE: {
      const s = hand ? -1 : 1, sw = Math.sin(TAU * 1.6 * t);
      set3(h[hand], s * (0.26 + 0.15 * sw), 1.92, 0.16);
      set3(h[1 - hand], -s * 0.24, 0.86, 0.06);
      return 0;
    }
    case ACT.POINT: {
      // the arm out at the car, turned with the head
      const s = hand ? -1 : 1, a = clampAbs(turn, 1.1), r = 0.6, sx = s * 0.17;
      set3(h[hand], sx + Math.sin(a) * r, 1.48 + 0.08 * Math.sin(TAU * 0.8 * t), Math.cos(a) * r);
      set3(h[1 - hand], -s * 0.24, 0.86, 0.06);
      return 0;
    }
    default: return 0;
  }
}
const pick = (list, seed, k) => list[Math.floor(hash01(seed * 0.1373 + k * 12.7193) * list.length) % list.length];
const mix3 = (out, a, b, w) => { out[0] = lerp(a[0], b[0], w); out[1] = lerp(a[1], b[1], w); out[2] = lerp(a[2], b[2], w); return out; };

/**
 * A spectator's pose at time t (s) as excited as e (0..1), the head turned `turn` (rad, + left): their hands in their
 * own frame (out.hands[0] left, [1] right), the elbows' outward bend (out.out), how high they hop (out.hop, m) and how
 * far they lean in (out.lean, rad). Continuous in t and e: one move blends into the next. Writes into `out`.
 */
export function spectatorPose(p, t, e, turn, out) {
  const tt = t + p.off;
  // standing: their idle way, changing now and then
  const ki = Math.floor(tt / p.idleLen), ui = tt - ki * p.idleLen;
  idleHands(pick(p.idles, p.seed, ki - 1), tt, _A, _oA);
  idleHands(pick(p.idles, p.seed, ki), tt, _B, _oB);
  const wi = smooth(0, 0.9, ui);
  // cheering: one move after another, each blending into the next
  const hand = p.phone >= 0 ? 1 - p.phone : (p.seed & 1);
  const ka = Math.floor(tt / p.actLen), ua = tt - ka * p.actLen;
  const actA = pick(p.acts, p.seed + 3, ka - 1), actB = pick(p.acts, p.seed + 3, ka);
  const hopA = actHands(actA, tt, e, turn, hand, _C, _oC), hopB = actHands(actB, tt, e, turn, hand, _D, _oD);
  const wa = smooth(0, 0.35, ua);
  const amount = smooth(0.1, 0.5, e * p.energy);
  for (let i = 0; i < 2; i++) {
    mix3(_A[i], _A[i], _B[i], wi);
    mix3(_C[i], _C[i], _D[i], wa);
    mix3(out.hands[i], _A[i], _C[i], amount);
    out.out[i] = lerp(lerp(_oA[i], _oB[i], wi), lerp(_oC[i], _oD[i], wa), amount);
  }
  out.hop = lerp(hopA, hopB, wa) * amount;
  out.lean = 0.05 * amount - 0.04 * smooth(0.6, 1, e);
  // a phone held up, filming, its light on: higher and out towards the cars the more it's worth it
  if (p.phone >= 0) {
    const s = p.phone ? -1 : 1, a = clampAbs(turn, 0.9) * 0.6, up = smooth(0.15, 0.8, e);
    set3(out.hands[p.phone], s * 0.07 + Math.sin(a) * 0.36, 1.5 + 0.3 * up + 0.01 * Math.sin(tt * 2.1), Math.cos(a) * (0.33 + 0.08 * up));
    out.out[p.phone] = 0.2;
  }
  return out;
}
export const makePose = () => ({ hands: [[0, 0, 0], [0, 0, 0]], out: [0, 0], hop: 0, lean: 0, faceOff: 0, twist: 0, flag: 0 });

// --- the starter ---------------------------------------------------------------------------------------------------
// Should she get out of the way of one of `cars` ([{ x, z, speed, heading }])? Into out: { dodge, car, heading (the
// way she dives), t (s to the closest pass), miss (m) }
export function dodgeDecision(x, z, cars, out = {}) {
  out.dodge = false; out.car = -1; out.t = Infinity; out.miss = Infinity; out.heading = 0;
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i], v = c.speed || 0;
    if (Math.abs(v) < DODGE.minSpeed) continue;
    const ux = Math.sin(c.heading) * Math.sign(v), uz = Math.cos(c.heading) * Math.sign(v), sp = Math.abs(v);
    const dx = x - c.x, dz = z - c.z, d = dist(dx, dz);
    const ahead = dx * ux + dz * uz; // how far ahead of the car she is along its way
    if (ahead < -1) continue; // behind it, going away
    const tc = Math.max(0, ahead) / sp, miss = Math.abs(dx * uz - dz * ux);
    const aimed = (miss < DODGE.miss && tc <= DODGE.horizon) || (d < DODGE.near && ahead > 0 && Math.atan2(miss, ahead) < DODGE.cone);
    if (aimed && tc < out.t) { out.dodge = true; out.car = i; out.t = tc; out.miss = miss; }
  }
  if (out.dodge) {
    // across the car's way, to whichever side ends furthest from every car's path (away from the threat's line if close)
    const c = cars[out.car], ux = Math.sin(c.heading), uz = Math.cos(c.heading);
    const side0 = Math.sign((x - c.x) * uz - (z - c.z) * ux) || 1; // +: she's on the car's left
    let best = -Infinity, pick = side0;
    for (const s of [side0, -side0]) {
      const lx = x + uz * s * DODGE.distance, lz = z - ux * s * DODGE.distance;
      let worst = Infinity;
      for (const o of cars) {
        if (Math.abs(o.speed || 0) < DODGE.minSpeed) { worst = Math.min(worst, dist(o.x - lx, o.z - lz) + 2); continue; }
        const ox = Math.sin(o.heading) * Math.sign(o.speed), oz = Math.cos(o.heading) * Math.sign(o.speed);
        const ax = lx - o.x, az = lz - o.z, ah = ax * ox + az * oz;
        worst = Math.min(worst, ah < -1 ? dist(ax, az) + 3 : Math.abs(ax * oz - az * ox));
      }
      const score = worst + (s === side0 ? 0.4 : 0);
      if (score > best) { best = score; pick = s; }
    }
    out.heading = Math.atan2(uz * pick, -ux * pick);
  }
  return out;
}

// Has the field gone by her (each car past her, parked well back, or off Kingsley), so she can cross to the curb?
export function fieldClear(F, x, z, cars, tGo) {
  if (tGo < 1.2) return false;
  const a = alongOf(F, x, z);
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i], ca = alongOf(F, c.x, c.z), cl = latOf(F, c.x, c.z), v = Math.abs(c.speed || 0);
    if (Math.abs(cl) > 12) continue;
    if (ca > a + 4) continue;
    if (v < 0.5 && ca < a - 10) continue;
    return false;
  }
  return true;
}

// The starter's authored poses, each a function of its own clock: hands in her frame (out.hands), the elbows' bend out
// (out.out), the chest's lean (+ forward), how far her body turns from where she faces (out.faceOff), how much the flags
// stream (out.flag)
const UP = 2.02;
function starterKey(key, t, side, out) {
  const h = out.hands, TAU = Math.PI * 2;
  out.out[0] = out.out[1] = 0; out.lean = 0; out.faceOff = 0; out.flag = 0.2; out.twist = 0;
  switch (key) {
    case 'idle': {
      // a hand on her hip, the other easy with its flag, swinging it a little
      set3(h[0], 0.2, 1.0, -0.03); out.out[0] = 1.3;
      set3(h[1], -0.26, 0.86 + 0.02 * Math.sin(t * 1.1), 0.1 + 0.05 * Math.sin(t * 0.9));
      break;
    }
    case 'count3': {
      // the right flag high
      set3(h[0], 0.25, 0.88, 0.08);
      set3(h[1], -0.2, UP + 0.008 * Math.sin(t * 7), 0.12);
      out.lean = -0.03; out.flag = 0.5;
      break;
    }
    case 'count2': {
      set3(h[0], 0.21, UP, 0.12); set3(h[1], -0.21, UP, 0.12);
      out.lean = -0.04; out.flag = 0.5;
      break;
    }
    case 'count1': {
      // both up, pumping
      const k = smooth(0, 0.18, t), f = 2.6;
      const pump = 0.5 - 0.5 * Math.cos(TAU * f * t), sway = Math.sin(TAU * f * t);
      set3(h[0], 0.21 + 0.03 * sway * k, UP - 0.09 * pump * k, 0.12 + 0.02 * pump * k);
      set3(h[1], -0.21 + 0.03 * sway * k, UP - 0.09 * pump * k, 0.12 + 0.02 * pump * k);
      out.lean = -0.04; out.flag = 0.7;
      break;
    }
    case 'go': {
      // GO: up and back a touch, then a decisive sweep of both flags down and forward along the road, held; then
      // side-on, the right arm out down the road, the left sweeping the field through; then cheering them on
      const K = GO_KEYS;
      let i = 0;
      while (i < K.length - 2 && t > K[i + 1][0]) i++;
      const a = K[i], b = K[i + 1], w = smooth(a[0], b[0], t);
      for (let j = 0; j < 2; j++) set3(h[j], lerp(a[1 + j * 3], b[1 + j * 3], w), lerp(a[2 + j * 3], b[2 + j * 3], w), lerp(a[3 + j * 3], b[3 + j * 3], w));
      out.lean = lerp(a[7], b[7], w);
      // the wave through (from 0.95 s) and the cheer after it (from 2.6 s)
      const wv = smooth(0.85, 1.15, t), ch = smooth(2.5, 3.0, t);
      if (wv > 0) {
        const ph = 0.5 - 0.5 * Math.cos(TAU * 1.15 * (t - 0.95));
        _W0[0] = lerp(0.55, -0.12, ph); _W0[1] = lerp(1.52, 1.3, ph); _W0[2] = lerp(0.22, 0.5, ph);
        _W1[0] = -0.6; _W1[1] = 1.42 + 0.05 * Math.sin(TAU * 1.15 * t); _W1[2] = 0.14;
        mix3(h[0], h[0], _W0, wv); mix3(h[1], h[1], _W1, wv);
        out.lean = lerp(out.lean, 0.06, wv);
      }
      if (ch > 0) {
        const f = 1.3, s0 = Math.sin(TAU * f * t);
        _W0[0] = 0.26 + 0.16 * s0; _W0[1] = 1.98 - 0.05 * Math.abs(s0); _W0[2] = 0.12;
        _W1[0] = -0.26 + 0.16 * s0; _W1[1] = 1.98 - 0.05 * Math.abs(s0); _W1[2] = 0.12;
        mix3(h[0], h[0], _W0, ch); mix3(h[1], h[1], _W1, ch);
        out.lean = lerp(out.lean, -0.04, ch);
      }
      out.faceOff = side * smooth(0.7, 1.1, t);
      out.flag = 1;
      break;
    }
    case 'walk': {
      set3(h[0], 0.25, 0.86, 0.08); set3(h[1], -0.25, 0.86, 0.08);
      break;
    }
    case 'watch': {
      // at the curb: watching, a hand on her hip; every so often a burst of applause, flags and all
      const c = smooth(0.55, 0.8, 0.5 + 0.5 * Math.sin(TAU * t / 9));
      set3(h[0], 0.2, 1.0, -0.03); set3(h[1], -0.26, 0.86 + 0.02 * Math.sin(t * 1.1), 0.1);
      const apart = 0.04 + 0.07 * (0.5 + 0.5 * Math.sin(TAU * 3.1 * t));
      _W0[0] = apart; _W0[1] = 1.2; _W0[2] = 0.32; _W1[0] = -apart; _W1[1] = 1.2; _W1[2] = 0.32;
      mix3(h[0], h[0], _W0, c); mix3(h[1], h[1], _W1, c);
      out.out[0] = 1.3 * (1 - c);
      out.lean = 0.04 * c; out.flag = 0.3;
      break;
    }
    case 'wavein': case 'finish': {
      // waving the winner in: both flags high, swinging together side to side; then (finish) applauding
      const f = 1.2, s0 = Math.sin(TAU * f * t), k = smooth(0, 0.3, t);
      set3(h[0], 0.3 + 0.22 * s0 * k, 1.96 - 0.06 * Math.abs(s0) * k, 0.16);
      set3(h[1], -0.3 + 0.22 * s0 * k, 1.96 - 0.06 * Math.abs(s0) * k, 0.16);
      out.lean = -0.04; out.flag = 1;
      if (key === 'finish') {
        const c = smooth(5, 6, t), apart = 0.04 + 0.07 * (0.5 + 0.5 * Math.sin(TAU * 3.1 * t));
        _W0[0] = apart; _W0[1] = 1.24; _W0[2] = 0.32; _W1[0] = -apart; _W1[1] = 1.24; _W1[2] = 0.32;
        mix3(h[0], h[0], _W0, c); mix3(h[1], h[1], _W1, c);
        out.lean = lerp(-0.04, 0.03, c); out.flag = lerp(1, 0.4, c);
      }
      break;
    }
    default: set3(h[0], 0.25, 0.86, 0.08); set3(h[1], -0.25, 0.86, 0.08);
  }
  return out;
}
const _W0 = [0, 0, 0], _W1 = [0, 0, 0];
// GO's keys: t, left hand xyz, right hand xyz, lean
const GO_KEYS = [
  [0, 0.21, UP, 0.12, -0.21, UP, 0.12, -0.04],
  [0.12, 0.25, UP + 0.04, -0.05, -0.25, UP + 0.04, -0.05, -0.08],
  [0.34, 0.14, 1.02, 0.6, -0.14, 1.02, 0.6, 0.22],
  [0.6, 0.13, 0.98, 0.62, -0.13, 0.98, 0.62, 0.2],
  [0.95, 0.4, 1.35, 0.4, -0.55, 1.35, 0.25, 0.08],
  [4, 0.4, 1.35, 0.4, -0.55, 1.35, 0.25, 0.08]
];

/**
 * The starter's brain: where she stands and walks, which way she faces, her pose (blended, never a pop), when she
 * dives clear. `setPhase(phase, info)` as the race goes ('idle', 'reveal', 'countdown' (info.count 3, 2, 1), 'go',
 * 'running', 'finished'); `step(dt, cars)` each frame. Read back: x, z, heading (for the rig), diveTime (>= 0 in a dive),
 * pose ({ hands, out, lean, faceOff, flag }), armWeight (how much of her arms are the pose's: 0 in a dive), look
 * (a car's index to look at, or -1: ahead), key (the pose playing).
 */
export class StarterBrain {
  constructor(course, { diveDuration = DIVE_DURATION, blend = 0.32 } = {}) {
    const F = this.F = courseFrame(course), f = course.finish, fa = alongOf(F, f.x, f.z);
    this.diveDuration = diveDuration;
    this.blendFor = blend;
    const c = at(F, fa + STATION.ahead, 0, {}), k = at(F, fa + STATION.curbAhead, STATION.curbLat, {});
    // facing the grid on the line; on the curb, facing back up the road towards the line and the cars coming
    this.centre = { x: c.x, z: c.z, face: wrap(F.heading + Math.PI) };
    const lf = at(F, fa - 4, 0, {});
    this.curb = { x: k.x, z: k.z, face: Math.atan2(lf.x - k.x, lf.z - k.z) };
    this.finishX = f.x; this.finishZ = f.z;
    // side-on at GO: facing the north curb (her right arm then down the road)
    this.sideOn = wrap(Math.atan2(F.lx, F.lz) - this.centre.face);
    this.pose = makePose();
    this.from = [[0, 0, 0], [0, 0, 0]];
    this.fromOut = [0, 0];
    this.fromLean = 0;
    this._key = makePose();
    this._dodge = {};
    this.reset();
  }

  reset() {
    this.x = this.centre.x; this.z = this.centre.z; this.heading = this.centre.face;
    this.phase = 'idle'; this.count = 0; this.t = 0; this.tPhase = 0; this.tGo = -1; this.tFin = -1;
    this.station = 'centre'; this.moving = false;
    this.diveTime = -1; this.diveHeading = 0; this.dives = 0;
    this.key = 'idle'; this.keyT = 0; this.blend = 1;
    this.look = -1; this.lookAt = 0; this.armWeight = 1;
    starterKey('idle', 0, this.sideOn, this.pose);
  }

  setPhase(phase, info = {}) {
    const count = phase === 'countdown' ? (info.count ?? 3) : 0;
    if (phase === this.phase && count === this.count) return;
    const was = this.phase;
    this.phase = phase; this.count = count; this.tPhase = 0;
    if (phase === 'go' || (phase === 'running' && was !== 'go')) {
      this.tGo = 0;
      // at the GO: in the gap between the lanes she stays there till they've gone by; anywhere else, the curb now
      this.station = Math.abs(latOf(this.F, this.x, this.z)) < 1 ? 'centre' : 'curb';
    }
    if (phase === 'finished') { this.tFin = 0; this.station = 'curb'; }
    if (phase === 'idle' || phase === 'reveal' || phase === 'countdown') { this.station = 'centre'; this.tGo = -1; }
  }

  // which pose now, into this.pk, and the clock it plays on into this.pc ('k' its own, 't' hers, 'p' the phase's,
  // 'g' since GO, 'f' since the finish)
  pick(cars) {
    const p = this.phase;
    let k = 'idle', c = 't';
    if (p === 'idle' || p === 'reveal') { if (this.moving) { k = 'walk'; c = 'k'; } }
    else if (p === 'countdown') { k = this.count >= 3 ? 'count3' : this.count === 2 ? 'count2' : 'count1'; c = 'p'; }
    else if (p === 'finished') { if (this.moving) { k = 'walk'; c = 'k'; } else { k = 'finish'; c = 'f'; } }
    else if (p === 'go' || p === 'running') {
      if (this.station === 'centre' && Math.abs(latOf(this.F, this.x, this.z)) < 1.2) { k = 'go'; c = 'g'; }
      else if (this.moving) { k = 'walk'; c = 'k'; }
      else if (this.carComing(cars)) { k = 'wavein'; c = 'k'; }
      else k = 'watch';
    }
    this.pk = k; this.pc = c;
  }

  // a car on its way in to the line (well into the lap)
  carComing(cars) {
    if (this.tGo < 12) return false;
    for (const c of cars) {
      const dx = this.finishX - c.x, dz = this.finishZ - c.z, d = dist(dx, dz);
      if (d > 80 || d < 2 || Math.abs(c.speed || 0) < 3) continue;
      if ((dx * Math.sin(c.heading) + dz * Math.cos(c.heading)) / d > 0.5) return true;
    }
    return false;
  }

  step(dt, cars = []) {
    dt = Math.max(0, Math.min(dt, 0.1));
    this.t += dt; this.tPhase += dt; this.keyT += dt;
    if (this.tGo >= 0) this.tGo += dt;
    if (this.tFin >= 0) this.tFin += dt;
    // the dive: out of the way, flat, then back up
    if (this.diveTime >= 0) {
      this.diveTime += dt;
      if (this.diveTime < DODGE.distance / DODGE.speed) {
        this.x += Math.sin(this.diveHeading) * DODGE.speed * dt;
        this.z += Math.cos(this.diveHeading) * DODGE.speed * dt;
      }
      if (this.diveTime >= this.diveDuration) this.diveTime = -1;
    } else if (dodgeDecision(this.x, this.z, cars, this._dodge).dodge) {
      this.diveTime = 0; this.diveHeading = this._dodge.heading; this.dives++;
    }
    // over to the curb once the field's gone by
    if ((this.phase === 'go' || this.phase === 'running') && this.station === 'centre' && this.tGo > 3.2 && fieldClear(this.F, this.x, this.z, cars, this.tGo)) this.station = 'curb';
    const S = this.station === 'curb' ? this.curb : this.centre;
    const dx = S.x - this.x, dz = S.z - this.z, d = dist(dx, dz);
    if (this.diveTime < 0) {
      const hurry = this.phase === 'countdown' || this.phase === 'reveal' ? 2.4 : 1.5;
      if (d > 0.03) { const k = Math.min(d, hurry * dt) / d; this.x += dx * k; this.z += dz * k; }
      const moving = d > (this.moving ? 0.05 : 0.35);
      if (moving !== this.moving) { this.moving = moving; }
    }
    // the pose: the one for now, blended over from whatever she was doing when it changed
    this.pick(cars);
    const key = this.pk;
    if (key !== this.key) {
      for (let i = 0; i < 2; i++) { const h = this.pose.hands[i]; set3(this.from[i], h[0], h[1], h[2]); this.fromOut[i] = this.pose.out[i]; }
      this.fromLean = this.pose.lean; this.fromFace = this.pose.faceOff;
      this.blendDur = key === 'go' ? 0.1 : this.blendFor;
      this.key = key; this.keyT = 0; this.blend = 0;
    }
    this.blend = Math.min(1, this.blend + dt / (this.blendDur || this.blendFor));
    const c = this.pc, kt = c === 'k' ? this.keyT : c === 'p' ? this.tPhase : c === 'g' ? this.tGo : c === 'f' ? this.tFin : this.t;
    const K = starterKey(key, kt, this.sideOn, this._key);
    const w = smooth(0, 1, this.blend);
    for (let i = 0; i < 2; i++) { mix3(this.pose.hands[i], this.from[i], K.hands[i], w); this.pose.out[i] = lerp(this.fromOut[i], K.out[i], w); }
    this.pose.lean = lerp(this.fromLean, K.lean, w);
    this.pose.faceOff = lerp(this.fromFace ?? 0, K.faceOff, w);
    this.pose.flag = K.flag;
    // walking: arms swing (night-run-crowd.js adds the stride's own), and she faces where she goes
    if (this.diveTime >= 0) this.heading = this.diveHeading;
    else if (this.moving) this.heading = Math.atan2(dx, dz);
    else this.heading = wrap(S.face + (S === this.centre ? this.pose.faceOff : 0));
    // in a dive her arms are the dive's; back to hers as she rises
    this.armWeight = this.diveTime < 0 ? 1 : 1 - smooth(0, 0.12, this.diveTime) + smooth(this.diveDuration - 0.35, this.diveDuration, this.diveTime);
    // what she looks at: the nearest car on the move; on the grid, a glance at one then the other
    this.look = -1;
    if (cars.length) {
      if (this.phase === 'idle' || this.phase === 'reveal' || this.phase === 'countdown') {
        if (this.t >= this.lookAt) { this.lookAt = this.t + 1.6 + 1.6 * hash01(Math.floor(this.t) + 0.5); this.lookN = ((this.lookN ?? -1) + 1) % Math.min(2, cars.length); }
        const order = this._order || (this._order = [0, 1]);
        let a = -1, b = -1, da = Infinity, db = Infinity;
        for (let i = 0; i < cars.length; i++) {
          const dd = dist(cars[i].x - this.x, cars[i].z - this.z);
          if (dd < da) { b = a; db = da; a = i; da = dd; } else if (dd < db) { b = i; db = dd; }
        }
        order[0] = a; order[1] = b;
        const pickIdx = order[(this.lookN ?? 0) % 2];
        this.look = pickIdx >= 0 && dist(cars[pickIdx].x - this.x, cars[pickIdx].z - this.z) < 80 ? pickIdx : a;
      } else {
        this.look = nearestCar(this.x, this.z, cars, 120, this._near || (this._near = {}));
      }
    }
    return this;
  }
}

// (where the starter's look and the crowd's heads aim at a car)
export const CAR_LOOK_HEIGHT = CAR_EYE;
