// Kerrytown Night Run's rival racers: the field that lines up on the grid with the player and races them round the
// course. Pure simulation, with no three.js and no page in it (night-run-rivals.js draws and sounds it), deterministic
// from its seed, so it can be checked on its own (Assets/Tests/night-run-ai.test.mjs).
//
// - The racing line (buildLine): the lap, closed into a loop, resampled every ~2 m and smoothed into a reference, the
//   street's own edges found either side of each sample (GEO.roads' centre lines and widths, a car's half width and a
//   margin in from the curb), and an elastic band pulled tight for the least curvature between them: out-in-out
//   through every corner. Its curvature at each sample, and the band either side (lo..hi) a car may use to overtake.
// - The car (physics): each rival's own kind's figures, as controllers.js has them for the player's cars (carDrive):
//   pull falling off above powerSpeed, air drag, brakes; a bicycle's yaw from the steering, limited by the tyres' grip
//   left over from braking or pulling (a friction circle), and the body's slip, so a car asked for more than its tyres
//   have runs wide. Nitrous: a 6 s bottle, 60% more pull and a quarter more top end, refilling slowly.
// - The driver (drive): pure-pursuit steering to a point on its line ahead; the speed its tyres take each curve at
//   (√(grip × skill × R)) and braking back from it with its own brakes; skill, aggression and consistency of its own;
//   a few seeded mistakes (braking late, running wide); a tow behind another car; overtaking on the band beside the
//   line when there's room, lifting when there isn't; mild rubber-banding.
// - Contact: every car a box; boxes that meet are pushed apart and trade speed (the player's car too: its push is
//   given back to the caller as contacts). A car nose-in to something it can't get round backs off and tries again;
//   one that's got nowhere for 6 s (hemmed in, turned round) is put back on the line a little ahead (`recovered`
//   counts it, for a puff of smoke over the jump).
//
// World: metres, x east, z south; a heading is controllers.js's, atan2(dx, dz) (0 south, π/2 east); a positive steer,
// yaw or lateral offset is to the car's left (as night-run-course.js corners' turn).
import { progressAt } from './night-run-course.js';
import { GEO } from './city-geodata.js';

// --- the cars -------------------------------------------------------------------------------------------------------
// controllers.js CAR_HANDLING for the street-race kinds (its CAR_DRIVE defaults under them), with cars.js BODY_SPECS'
// box (half its widest, half bumper to bumper), wheel radius and tail lamps' place
const CAR_DRIVE = { rolling: 0.18, coast: 0.6, lock: 0.6, steer: 10, yaw: 11, roll: 0.012, pitch: 0.026 };
export const KINDS = {
  muscle: { mass: 1700, speed: 73.8, acceleration: 8.2, powerSpeed: 24, drag: 0.00032, brake: 9.5, grip: 8.5, cornering: 9.5, wheelbase: 2.84, steer: 10, roll: 0.016, pitch: 0.03, halfW: 0.945, halfL: 2.415, wheelR: 0.36, back: 2.38 },
  supercar: { mass: 1550, speed: 94, acceleration: 12.5, powerSpeed: 25, drag: 0.0002, brake: 13, grip: 16, cornering: 18, wheelbase: 2.65, steer: 16, roll: 0.006, pitch: 0.014, aero: 0.45, halfW: 1.02, halfL: 2.275, wheelR: 0.35, back: 2.3 },
  coupe: { mass: 1450, speed: 69.3, acceleration: 7.2, powerSpeed: 22, drag: 0.00033, brake: 12, grip: 12, cornering: 14, wheelbase: 2.64, steer: 14, roll: 0.011, pitch: 0.02, halfW: 0.905, halfL: 2.12, wheelR: 0.35, back: 2.04 },
  gt: { mass: 1950, speed: 85, acceleration: 9.6, powerSpeed: 24, drag: 0.00024, brake: 12.5, grip: 13, cornering: 14, wheelbase: 3.0, steer: 11, yaw: 9, roll: 0.008, pitch: 0.016, planted: 1, halfW: 0.96, halfL: 2.465, wheelR: 0.36, back: 2.38 },
  roadster: { mass: 1000, speed: 62, acceleration: 6.2, powerSpeed: 20, drag: 0.0003, brake: 11.5, grip: 12, cornering: 16, wheelbase: 2.31, steer: 18, yaw: 17, roll: 0.012, pitch: 0.02, halfW: 0.87, halfL: 1.99, wheelR: 0.32, back: 2.0 },
  // (the player's own, for its mass and box when it's given without them)
  sports: { mass: 1640, speed: 91.6, acceleration: 12, powerSpeed: 23.4, drag: 0.000227, brake: 12.6, grip: 15, cornering: 17, wheelbase: 2.72, steer: 16, roll: 0.007, pitch: 0.016, halfW: 0.968, halfL: 2.225, wheelR: 0.345, back: 2.25 }
};
export const NOS = { pull: 0.6, top: 0.25, seconds: 6, refill: 120 };

// How a kind drives, as controllers.js carDrive makes it: the game's grip and quicker wheel over the real figures, and
// the air's drag never holding it short of its top speed. `tune` ({ power, grip }) is a street racer's own work on it
export function carDrive(kind, tune = null) {
  const spec = KINDS[kind] || KINDS.gt;
  const d = { ...CAR_DRIVE, ...spec, kind: KINDS[kind] ? kind : 'gt', dtK: 0, steerK: 0, yawK: 0, tireK: 0 };
  d.grip *= 1.3; d.cornering *= 1.45; d.steer *= 1.6;
  const pull = d.acceleration * (d.powerSpeed / Math.max(d.powerSpeed, d.speed)) - d.rolling;
  d.drag = Math.min(d.drag, (0.8 * pull) / (d.speed * d.speed));
  if (tune) {
    d.acceleration *= tune.power ?? 1;
    d.grip *= tune.grip ?? 1;
    if (tune.top) d.speed = tune.top;
  }
  return doubles(d);
}

// The field: five street racers, each with a car of their own (made up: no real people, teams or makers). `skill` is
// how much of the tyres' grip they dare use, `aggression` how readily they go for a gap (and open the nitrous),
// `consistency` how rarely they get a corner wrong; `tune` their car's work ({ power: × its pull, grip: × its tyres,
// top: its top speed, m/s}: the field within a couple of seconds of each other, and no faster than ~70 m/s down the Main
// Line with the nitrous: the player's own sports car is quicker in a straight line, the rivals' craft is in the corners); `hex` the
// paint, `accent` the underglow and livery, `number` on the doors.
export const DRIVERS = [
  { id: 'nyx', name: 'Nyx Calloway', kind: 'supercar', hex: 0x4b1fd6, accent: 0x19e6ff, number: 7, skill: 0.9, aggression: 0.75, consistency: 0.9, tune: { power: 0.52, grip: 0.88 }, style: { trim: 2, wheel: 1, stripes: false } },
  { id: 'rourke', name: 'Dante Rourke', kind: 'muscle', hex: 0xff5512, accent: 0xffc21a, number: 22, skill: 0.97, aggression: 0.9, consistency: 0.82, tune: { power: 0.95, grip: 1.5 }, style: { trim: 2, wheel: 2 } },
  { id: 'vesper', name: 'Vera Solano', kind: 'gt', hex: 0x101218, accent: 0xff2d8f, number: 13, skill: 0.95, aggression: 0.55, consistency: 0.95, tune: { power: 0.74, grip: 1.03 }, style: { trim: 1, wheel: 3 } },
  { id: 'brix', name: 'Kai Brennick', kind: 'coupe', hex: 0x15c27a, accent: 0xb8ff1f, number: 44, skill: 0.97, aggression: 0.7, consistency: 0.88, tune: { power: 1.05, grip: 1.12 }, style: { trim: 2, wheel: 0 } },
  { id: 'halo', name: 'Mila Haverford', kind: 'roadster', hex: 0xf1f2f4, accent: 0x2f6bff, number: 88, skill: 0.98, aggression: 0.6, consistency: 0.93, tune: { power: 1.2, grip: 1.12, top: 65 }, style: { trim: 0, wheel: 1 } }
];

// --- a seeded random -------------------------------------------------------------------------------------------------
export function rng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// Every number on an object held as a double from the start (a field that starts as a whole number and later holds a
// fraction changes the object's shape, and the engine throws away its fastest code for whatever reads it: the cars'
// state is read every step)
const doubles = (o) => { for (const k in o) if (typeof o[k] === 'number') { const v = o[k]; o[k] = 0.5; o[k] = v; } return o; };

// --- the racing line ---------------------------------------------------------------------------------------------------
export const LINE_MARGIN = 1.6; // m in from the curb for the line's middle: a car's half width and half a metre more
const BAND_CAP = 10; // m either side of the reference at most (a cross street's mouth is no wider than this)
const lines = new Map();

// The streets near a course, as segments [ax, az, bx, bz, half width]
function roadSegments(course, pad = 60) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < course.lap.length; i += 2) {
    x0 = Math.min(x0, course.lap[i]); x1 = Math.max(x1, course.lap[i]);
    z0 = Math.min(z0, course.lap[i + 1]); z1 = Math.max(z1, course.lap[i + 1]);
  }
  const out = [];
  for (const row of GEO.roads) {
    const w = row[1], L = row[5];
    if (row[4] || !(w > 0)) continue;
    for (let i = 2; i < L.length; i += 2) {
      const ax = L[i - 2], az = L[i - 1], bx = L[i], bz = L[i + 1];
      if (Math.max(ax, bx) < x0 - pad || Math.min(ax, bx) > x1 + pad || Math.max(az, bz) < z0 - pad || Math.min(az, bz) > z1 + pad) continue;
      out.push([ax, az, bx, bz, w / 2]);
    }
  }
  return out;
}
const segDist = (s, x, z) => {
  const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz;
  const t = l2 ? clamp(((x - s[0]) * dx + (z - s[1]) * dz) / l2, 0, 1) : 0;
  return Math.hypot(x - s[0] - dx * t, z - s[1] - dz * t);
};
// How far (x, z) is inside the nearest street's edge (m; < 0 outside every street), over `segs`
export function roadMargin(segs, x, z) {
  let best = -Infinity;
  for (let i = 0; i < segs.length; i++) { const m = segs[i][4] - segDist(segs[i], x, z); if (m > best) best = m; }
  return best;
}

// The lap as a loop: course.lap runs from just behind the grid round to just past the finish, its two ends on the same
// street (Kingsley); dropping its last point and closing it gives the loop, the same metres along as the lap for the
// whole of it (a car's progress past the loop's end wraps round to its start)
function loopOf(course) {
  const L = course.lap, pts = [];
  for (let i = 0; i < L.length - 2; i += 2) pts.push(L[i], L[i + 1]);
  return pts;
}

// The racing line for `course` (made once for each and kept). Arrays over its n samples, `ds` apart round the loop
// (`loopLen` m): the smoothed reference (x, z), its left normal (nx, nz), the band a car's middle may use either side
// of it (lo < 0 right, hi > 0 left), the racing line's offset in it (off), its points (rx, rz), heading (hd) and
// curvature (k, 1/m: + left)
export function buildLine(course, { spacing = 2, margin = LINE_MARGIN } = {}) {
  const key = `${course.id}|${spacing}|${margin}`;
  if (lines.has(key)) return lines.get(key);
  const loop = loopOf(course), m = loop.length / 2;
  const cum = [0];
  for (let i = 1; i <= m; i++) {
    const a = (i - 1) * 2, b = (i % m) * 2;
    cum.push(cum[i - 1] + Math.hypot(loop[b] - loop[a], loop[b + 1] - loop[a + 1]));
  }
  const loopLen = cum[m], n = Math.round(loopLen / spacing), ds = loopLen / n;
  let x = new Float64Array(n), z = new Float64Array(n);
  for (let i = 0, j = 0; i < n; i++) {
    const s = i * ds;
    while (j < m - 1 && cum[j + 1] < s) j++;
    const a = j * 2, b = ((j + 1) % m) * 2, k = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
    x[i] = loop[a] + (loop[b] - loop[a]) * k; z[i] = loop[a + 1] + (loop[b + 1] - loop[a + 1]) * k;
  }
  // smoothed hard (a moving average over ±12 m, four times): a 90° street corner becomes a curve of a car's whole
  // band's radius and more, so the normals either side of it never cross; it may cut a corner's curb, and the band
  // below is found from wherever the street is along its normal
  const W = Math.max(1, Math.round(12 / ds));
  for (let pass = 0; pass < 4; pass++) {
    const sx2 = new Float64Array(n), sz2 = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let sx = 0, sz = 0;
      for (let k = -W; k <= W; k++) { const j = (i + k + n) % n; sx += x[j]; sz += z[j]; }
      sx2[i] = sx / (2 * W + 1); sz2[i] = sz / (2 * W + 1);
    }
    x = sx2; z = sz2;
  }
  const nx = new Float64Array(n), nz = new Float64Array(n), kref = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n, b = (i + 1) % n, dx = x[b] - x[a], dz = z[b] - z[a], l = Math.hypot(dx, dz) || 1;
    // left of the way it runs: (cos h, -sin h) for h = atan2(dx, dz)
    nx[i] = dz / l; nz[i] = -dx / l;
  }
  for (let i = 0; i < n; i++) {
    const a = (i - 3 + n) % n, b = (i + 3) % n;
    const ax = x[i] - x[a], az = z[i] - z[a], bx = x[b] - x[i], bz = z[b] - z[i], cx = x[b] - x[a], cz = z[b] - z[a];
    kref[i] = -2 * (ax * bz - az * bx) / ((Math.hypot(ax, az) * Math.hypot(bx, bz) * Math.hypot(cx, cz)) || 1);
  }
  // the band: along each sample's normal, the stretch where a car's middle is `margin` inside a street (the one
  // nearest the reference), and the street's own edges beyond it; no further in toward a bend's middle than most of
  // the reference's own radius (so its normals never cross)
  const segs = roadSegments(course);
  const lo = new Float64Array(n), hi = new Float64Array(n), edgeLo = new Float64Array(n), edgeHi = new Float64Array(n);
  const REACH = 24, STEP = 0.25, nearOf = [];
  for (let i = 0; i < n; i++) {
    const near = nearOf[i] = segs.filter((sg) => segDist(sg, x[i], z[i]) < REACH + 30);
    const mAt = (t) => roadMargin(near, x[i] + nx[i] * t, z[i] + nz[i] * t);
    // how far from t (inside `need`) the stretch reaches toward `dir`, at most to `lim`, to a centimetre or two
    const reach = (t, dir, need, lim) => {
      while ((lim - t) * dir >= STEP && mAt(t + dir * STEP) >= need) t += dir * STEP;
      let step = STEP / 2;
      while (step > 0.015) { if ((lim - t) * dir >= step && mAt(t + dir * step) >= need) t += dir * step; step /= 2; }
      return t;
    };
    let start = null;
    for (let q = 0; q <= REACH / 0.1 && start === null; q++) {
      if (mAt(q * 0.1) >= margin) start = q * 0.1; else if (q && mAt(-q * 0.1) >= margin) start = -q * 0.1;
    }
    if (start === null) start = 0;
    const inside = Math.abs(kref[i]) > 1e-4 ? 0.85 / Math.abs(kref[i]) : Infinity;
    const limHi = Math.min(start + BAND_CAP + 4, kref[i] > 0 ? inside : Infinity), limLo = Math.max(start - BAND_CAP - 4, kref[i] < 0 ? -inside : -Infinity);
    hi[i] = reach(start, 1, margin, limHi);
    edgeHi[i] = reach(hi[i], 1, 0, limHi + margin);
    lo[i] = reach(start, -1, margin, limLo);
    edgeLo[i] = reach(lo[i], -1, 0, limLo - margin);
  }
  // the elastic band: the line's points pulled toward the least curvature (each to where its neighbours' second
  // difference is smallest), kept in the band, coarse to fine
  const off = new Float64Array(n);
  for (let i = 0; i < n; i++) off[i] = clamp(0, lo[i], hi[i]);
  const P = (j, out) => { j = (j + n) % n; out[0] = x[j] + nx[j] * off[j]; out[1] = z[j] + nz[j] * off[j]; return out; };
  const a = [0, 0], b = [0, 0], c = [0, 0], d = [0, 0];
  const relax = (levels) => {
    for (const [span, iters] of levels) {
      for (let it = 0; it < iters; it++) {
        for (let i = 0; i < n; i++) {
          P(i - span, a); P(i + span, b); P(i - 2 * span, c); P(i + 2 * span, d);
          const tx = (4 * (a[0] + b[0]) - (c[0] + d[0])) / 6, tz = (4 * (a[1] + b[1]) - (c[1] + d[1])) / 6;
          const want = (tx - x[i]) * nx[i] + (tz - z[i]) * nz[i];
          off[i] = clamp(off[i] + (want - off[i]) * 0.8, lo[i], hi[i]);
        }
      }
    }
  };
  relax([[24, 300], [12, 300], [6, 300], [3, 300], [1, 300]]);
  // between two samples the line may pass nearer a curb's corner than at either (where two streets meet, the curb
  // turns a right angle): looked at every quarter metre, and where it does, the band narrowed away from that corner
  // at both ends and the line pulled straight again
  for (let pass = 0; pass < 6; pass++) {
    let fixed = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = x[i] + nx[i] * off[i], az = z[i] + nz[i] * off[i], bx = x[j] + nx[j] * off[j], bz = z[j] + nz[j] * off[j];
      let worst = Infinity, wx = 0, wz = 0;
      for (let q = 0; q <= 8; q++) {
        const px = ax + (bx - ax) * q / 8, pz = az + (bz - az) * q / 8, m = roadMargin(nearOf[i], px, pz);
        if (m < worst) { worst = m; wx = px; wz = pz; }
      }
      if (worst >= margin - 0.01) continue;
      const need = margin - worst + 0.05;
      const left = roadMargin(nearOf[i], wx + nx[i] * 0.3, wz + nz[i] * 0.3) > roadMargin(nearOf[i], wx - nx[i] * 0.3, wz - nz[i] * 0.3);
      for (const q of [i, j]) {
        if (left) lo[q] = Math.min(hi[q], Math.max(lo[q], off[q] + need));
        else hi[q] = Math.max(lo[q], Math.min(hi[q], off[q] - need));
        off[q] = clamp(off[q], lo[q], hi[q]);
      }
      fixed++;
    }
    if (!fixed) break;
    relax([[3, 100], [1, 200]]);
  }
  const rx = new Float64Array(n), rz = new Float64Array(n), hd = new Float64Array(n), kr = new Float64Array(n), k = new Float64Array(n);
  for (let i = 0; i < n; i++) { rx[i] = x[i] + nx[i] * off[i]; rz[i] = z[i] + nz[i] * off[i]; }
  for (let i = 0; i < n; i++) {
    const i0 = (i - 2 + n) % n, i1 = (i + 2) % n;
    const ax = rx[i] - rx[i0], az = rz[i] - rz[i0], bx = rx[i1] - rx[i], bz = rz[i1] - rz[i];
    const cx = rx[i1] - rx[i0], cz = rz[i1] - rz[i0];
    const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz), lc = Math.hypot(cx, cz);
    // (x east, z south: a turn to the left is a negative cross product)
    kr[i] = la && lb && lc ? -2 * (ax * bz - az * bx) / (la * lb * lc) : 0;
    hd[i] = Math.atan2(cx, cz);
  }
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let q = -2; q <= 2; q++) s += kr[(i + q + n) % n];
    k[i] = s / 5;
  }
  const line = { course: course.id, n, ds, loopLen, x, z, nx, nz, kref, lo, hi, edgeLo, edgeHi, off, rx, rz, hd, k, margin };
  lines.set(key, line);
  return line;
}

// --- along the line -----------------------------------------------------------------------------------------------------
// `U` is metres round the loop, unwrapped (a second time round is loopLen more); the same metres as the lap's own for
// the first time round
const idx = (line, U) => {
  const f = U / line.ds, i = Math.floor(f);
  return { i: ((i % line.n) + line.n) % line.n, f: f - i };
};
const _at = doubles({ x: 0, z: 0, nx: 0, nz: 0, lo: 0, hi: 0, off: 0, k: 0, edgeLo: 0, edgeHi: 0 });
// The line's values at U, between its samples (into a shared scratch object: read it before the next call)
export function lineAt(line, U, out = _at) {
  const n = line.n;
  let f = U / line.ds;
  const i0f = Math.floor(f);
  f -= i0f;
  const i = ((i0f % n) + n) % n, j = (i + 1) % n, g = 1 - f;
  out.x = line.x[i] * g + line.x[j] * f; out.z = line.z[i] * g + line.z[j] * f;
  out.nx = line.nx[i] * g + line.nx[j] * f; out.nz = line.nz[i] * g + line.nz[j] * f;
  out.lo = line.lo[i] * g + line.lo[j] * f; out.hi = line.hi[i] * g + line.hi[j] * f;
  out.edgeLo = line.edgeLo[i] * g + line.edgeLo[j] * f; out.edgeHi = line.edgeHi[i] * g + line.edgeHi[j] * f;
  out.off = line.off[i] * g + line.off[j] * f; out.k = line.k[i] * g + line.k[j] * f;
  return out;
}
// Where (x, z) is along the line, near the hint (U, unwrapped): into `o` its U and its offset `e` from the reference
// (+ left). With no hint, the whole loop is looked through
function locate(line, x, z, hintU, o, near = false) {
  const n = line.n, ds = line.ds, LX = line.x, LZ = line.z;
  let bd = Infinity, base = 0, bw = 0;
  const free = hintU === null || hintU === undefined || !Number.isFinite(hintU);
  if (free) {
    for (let i = 0; i < n; i++) { const ex = LX[i] - x, ez = LZ[i] - z, d = ex * ex + ez * ez; if (d < bd) { bd = d; base = i; } }
    bw = base;
  } else {
    const q0 = near ? -3 : -8, q1 = near ? 4 : 12, h = Math.round(hintU / ds) + q0;
    let w = h % n;
    if (w < 0) w += n;
    for (let q = 0; q <= q1 - q0; q++) {
      const ex = LX[w] - x, ez = LZ[w] - z, d = ex * ex + ez * ez;
      if (d < bd) { bd = d; base = h + q; bw = w; }
      if (++w === n) w = 0;
    }
  }
  // onto the segment either side of the nearest sample
  let bestU = base * ds, bestE = 0, bestD = Infinity;
  for (let side = -1; side <= 0; side++) {
    const a = side < 0 ? (bw === 0 ? n - 1 : bw - 1) : bw, b = a === n - 1 ? 0 : a + 1;
    const dx = LX[b] - LX[a], dz = LZ[b] - LZ[a], l2 = dx * dx + dz * dz;
    let t = l2 ? ((x - LX[a]) * dx + (z - LZ[a]) * dz) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = LX[a] + dx * t, pz = LZ[a] + dz * t, ex = x - px, ez = z - pz, d = ex * ex + ez * ez;
    if (d < bestD) {
      bestD = d; bestU = (base + side + t) * ds;
      bestE = ex * (line.nx[a] * (1 - t) + line.nx[b] * t) + ez * (line.nz[a] * (1 - t) + line.nz[b] * t);
    }
  }
  // (unwrapped: a place in the loop's last half before the start is just behind it)
  if (free && bestU > line.loopLen / 2) bestU -= line.loopLen;
  o.U = bestU; o.e = bestE;
  return o;
}

// The speed a driver takes each sample of the line at: the curve's (√(lateral grip × R), the supercar's downforce
// counted), then braked back from each slower one with what the tyres have left beside the turning (a friction circle)
function speedProfile(line, drive, skill, brakeShare) {
  const n = line.n, v = new Float32Array(n), top = drive.speed * (1 + NOS.top);
  const G = (vv) => drive.grip * (drive.aero ? 1 + drive.aero * Math.min(1, (vv / 60) ** 2) : 1);
  for (let i = 0; i < n; i++) {
    const kk = Math.abs(line.k[i]);
    let vc = top;
    if (kk > 1e-5) {
      vc = Math.sqrt(Math.min(G(0), drive.cornering) * skill / kk);
      for (let it = 0; it < 4; it++) vc = Math.sqrt(Math.min(G(vc), drive.cornering) * skill / kk);
    }
    v[i] = Math.min(top, vc);
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let q = n - 1; q >= 0; q--) {
      const i = q, j = (q + 1) % n, vj = v[j];
      const A = G(vj) * skill, lat = vj * vj * Math.abs(line.k[i]);
      const along = Math.min(drive.brake * brakeShare, Math.sqrt(Math.max(0.1 * A * A, A * A - lat * lat)));
      const vb = Math.sqrt(vj * vj + 2 * line.ds * along);
      if (vb < v[i]) v[i] = vb;
    }
  }
  return v;
}

// How far round the lap (m) (x, z) is: progressAt's answer (night-run-course.js), the same as the player's, found
// from the lap's segment it was on last (`r.seg`) and the two either side of it, so it costs a handful of sums
function lapProgress(course, x, z, r) {
  const L = course.lap, A = course.lapAt, last = A.length - 1;
  let best = r.s, bd = Infinity, bseg = r.seg;
  for (let i = Math.max(1, r.seg - 1); i <= Math.min(last, r.seg + 2); i++) {
    const ax = L[i * 2 - 2], az = L[i * 2 - 1], dx = L[i * 2] - ax, dz = L[i * 2 + 1] - az, len = A[i] - A[i - 1];
    let k = ((x - ax) * dx + (z - az) * dz) / (len * len);
    k = k < 0 ? 0 : k > 1 ? 1 : k;
    const ex = x - ax - dx * k, ez = z - az - dz * k, d = ex * ex + ez * ez;
    if (d < bd) { bd = d; best = A[i - 1] + len * k; bseg = i; }
  }
  r.seg = bseg;
  return best;
}
const segOf = (course, s) => { let i = 1; while (i < course.lapAt.length - 1 && course.lapAt[i] < s) i++; return i; };

// --- the grid -----------------------------------------------------------------------------------------------------------
export const GRID_COLUMN = 4.6, GRID_ROW = 7.5; // m between the two lanes, and between rows
// The six places on the grid, front row first, each row the right lane (the player's own, course.grid's) then the left:
// [{ x, z, heading }], laid out so slot `playerSlot` is course.grid itself (an odd one, in the left lane, is course.grid
// moved across to it: put the player's car there yourself)
export function gridSlots(course, playerSlot = 2, count = 6) {
  const G = course.grid, fx = Math.sin(G.heading), fz = Math.cos(G.heading), lx = Math.cos(G.heading), lz = -Math.sin(G.heading);
  const prow = Math.floor(playerSlot / 2), out = [];
  for (let k = 0; k < count; k++) {
    const row = Math.floor(k / 2), col = k % 2, back = (row - prow) * GRID_ROW;
    out.push({ x: G.x - fx * back + lx * col * GRID_COLUMN, z: G.z - fz * back + lz * col * GRID_COLUMN, heading: G.heading });
  }
  return out;
}

// --- the field ----------------------------------------------------------------------------------------------------------
const DEFAULTS = {
  seed: 1,
  playerSlot: 2, // where the player starts (gridSlots); the rivals take the others, in order
  pace: 1, // × every rival's power and grip (the race's difficulty; 1: the field as tuned, near silver pace)
  chase: 0, // 0 to 1: rivals behind a player who leads the race find up to 7% more pace (keeps a fast player in a fight)
  rubber: 0.35, // the rubber band, 0 (none) to 1: those far behind the leader find a little more, those far ahead of the player lift a touch
  slipstream: true,
  mistakes: 1, // how often the drivers get a corner wrong, times their own (0: never)
  shuffle: true, // the grid's order drawn from the seed (false: DRIVERS' own order, front to back)
  playerMass: KINDS.sports.mass,
  recover: 6 // s without getting anywhere (hemmed in, turned round): put back on the line a little ahead (0: never)
};

// A new field on `course`: `drivers` (DRIVERS by default; any of them may be left out or changed), `grid` the places
// they start in order (gridSlots without the player's by default), held there until go(); and DEFAULTS' options.
// Each of field.rivals, for drawing: id, name, kind, hex, accent, number, style; x, z, heading (rad), speed (m/s along
// its heading; < 0 backing up), steer (the front wheels' angle, rad, + left), yawRate (rad/s), throttle (0..1, -1
// backing up), brake (0..1), nos (the flames lit), nosOn (0..1), s (m round the lap, as night-run-course.js
// progressAt), finished, time (s from GO over the line; 0 till then), pos (its place, from standings), rpm (0..1),
// gear (1..6), bodyRoll and bodyPitch (rad: chassisPivot's rotation.z and .x), wheelSpin (the wheels' roll, rad),
// slip (0..1: tyre smoke), launch (0..1), hit (m/s of its last knock, dying away) at hitX, hitZ, scrape (1 on a curb),
// halfW, halfL
export function createField(course, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const line = buildLine(course);
  const drivers = o.drivers || DRIVERS;
  const R = rng(o.seed);
  const slots = o.grid || gridSlots(course, o.playerSlot).filter((_, k) => k !== o.playerSlot);
  // who starts where: drawn from the seed (as a qualifying would), unless the order's asked to be kept
  const order = drivers.map((_, k) => k);
  if (o.shuffle) for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(R() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; }
  const field = {
    course, line, opts: o, t: 0, clock: 0, started: false, rand: R,
    rivals: [], contacts: [], hits: [], player: { U: 0, located: false, e: 0, s: 0, x: 0, z: 0, heading: 0, speed: 0, halfW: KINDS.sports.halfW, halfL: KINDS.sports.halfL, vx: 0, vz: 0, mass: o.playerMass, on: false },
    finishS: progressAt(course.finish.x, course.finish.z, course.lapLength - 30, 40, 40, course),
    straight: course.straight || null,
    corners: []
  };
  doubles(field); doubles(field.player);
  // the corners (where the line's slowest), for where a mistake can happen
  const prof0 = speedProfile(line, carDrive('gt'), 0.95, 0.9);
  for (let i = 0; i < line.n; i++) {
    const v = prof0[i];
    let min = true;
    for (let q = -15; q <= 15 && min; q++) if (q && prof0[(i + q + line.n) % line.n] < v) min = false;
    if (min && v < 45 && (!field.corners.length || i * line.ds - field.corners[field.corners.length - 1] > 40)) field.corners.push(i * line.ds);
  }
  drivers.forEach((d, k) => {
    const pace = field.opts?.pace ?? opts.pace ?? 1;
    const drive = carDrive(d.kind, d.tune ? { ...d.tune, power: (d.tune.power ?? 1) * pace, grip: (d.tune.grip ?? 1) * pace } : { power: pace, grip: pace });
    const slot = slots[order[k] % slots.length];
    const r = {
      index: k, id: d.id ?? `rival${k}`, name: d.name, kind: drive.kind, hex: d.hex ?? 0xffffff, accent: d.accent ?? 0x00e5ff, number: d.number ?? k + 1,
      style: d.style || null, skill: d.skill ?? 0.95, aggression: d.aggression ?? 0.6, consistency: d.consistency ?? 0.9,
      drive, halfW: drive.halfW, halfL: drive.halfL, mass: drive.mass, wheelR: drive.wheelR, back: drive.back,
      grid: { ...slot },
      // the speed it takes the line at (its own grip, skill and brakes)
      prof: speedProfile(line, drive, d.skill ?? 0.95, 0.88),
      // a second of its own: the moment it reacts to the lights, and its own seed for mistakes and revs
      react: 0.12 + R() * 0.28, rand: rng(Math.floor(R() * 4294967296)),
      x: slot.x, z: slot.z, heading: slot.heading, speed: 0, v: 0, steer: 0, yawRate: 0, throttle: 0, brake: 0,
      nos: false, nosOn: 0, nosLeft: 1, nosFrom: 0, nosBurst: 0.5, nosDone: false, s: 0, U: 0, e: 0, finished: false, time: 0, pos: k + 1,
      rpm: 0.12, gear: 1, shift: 0, bodyRoll: 0, bodyPitch: 0, rollVel: 0, pitchVel: 0, wheelSpin: 0, slip: 0, spinOver: 0, launch: 0,
      steerCmd: 0, aLong: 0, aLat: 0, tow: 0, bias: 0, pass: null, passFor: 0, passFrom: null, minE: -Infinity, maxE: Infinity,
      cap: Infinity, vt: 0, pull: 1, rubber: 0, squeeze: 0, away: 1,
      mistake: null, nextCorner: 0, hit: 0, hitX: 0, hitZ: 0, scrape: 0, after: 0, blip: 0, seg: 1, stuck: 0, reverse: 0, revSide: 1, vt0: 0, bestU: 0, bestAt: 0, recovered: 0
    };
    doubles(r);
    // where on the straight it opens the nitrous: the bold at the corner's exit, the careful further down it
    if (field.straight) r.nosFrom = field.straight.from + 20 + (1 - r.aggression) * 260 + r.rand() * 40;
    // and how much of the bottle it'll use in one go (the bold more)
    r.nosBurst = d.nos === false ? 0 : d.nosBurst ?? 0.3 + 0.35 * r.aggression;
    place(field, r);
    field.rivals.push(r);
  });
  return field;
}

function place(field, r) {
  const L = locate(field.line, r.grid.x, r.grid.z, null, {});
  Object.assign(r, { x: r.grid.x, z: r.grid.z, heading: r.grid.heading, speed: 0, v: 0, steer: 0, yawRate: 0, throttle: 0, brake: 0,
    nos: false, nosOn: 0, nosLeft: 1, nosDone: false, U: L.U, e: L.e, finished: false, time: 0, rpm: 0.12, gear: 1, shift: 0, bodyRoll: 0, bodyPitch: 0,
    rollVel: 0, pitchVel: 0, slip: 0, tow: 0, bias: 0, pass: null, passFor: 0, mistake: null, nextCorner: 0, hit: 0, scrape: 0, after: 0, stuck: 0, reverse: 0, bestAt: 0 });
  r.bestU = r.U;
  r.s = progressAt(r.x, r.z, 0, 25, 80, field.course);
  r.seg = segOf(field.course, r.s);
  // (the first corner ahead of the grid)
  while (r.nextCorner < field.corners.length && field.corners[r.nextCorner] < r.U + 50) r.nextCorner++;
}

// Back on the grid, held, the clock at 0
export function resetField(field) {
  field.t = 0; field.clock = 0; field.started = false; field.player.located = false;
  for (const r of field.rivals) place(field, r);
}
// The lights go green: from the next step they race (each after its own reaction)
export function go(field) { field.started = true; field.t = 0; }

// A rival put somewhere along the line (for tests and tools): `U` m round, `e` m left of the reference, at `speed`
export function placeRival(field, r, U, e = null, speed = 0) {
  const a = lineAt(field.line, U);
  const off = e ?? a.off;
  r.x = a.x + a.nx * off; r.z = a.z + a.nz * off;
  const i = idx(field.line, U).i;
  r.heading = field.line.hd[i];
  r.speed = speed; r.v = 0; r.yawRate = 0; r.steer = 0; r.U = U; r.e = off;
  r.s = progressAt(r.x, r.z, Math.max(0, Math.min(field.course.lapLength, U)), 25, 80, field.course);
  r.seg = segOf(field.course, r.s);
}

// --- one step -----------------------------------------------------------------------------------------------------------
const SUB = 1; // physics steps in each of the field's (the tyres' and the yaw's responses are exact for any step)
const _loc = doubles({ U: 0, e: 0 }), _a = doubles({ ..._at }), _b = doubles({ ..._at }), _c = doubles({ ..._at });
const P = doubles({ acceleration: 0, powerSpeed: 0, speed: 0 }); // the drive as it is this step (nitrous, rubber band)

// One step of `dt` s for the whole field. `player`: { x, z, heading, speed, halfW, halfL, vx?, vz?, mass?, s? } (the
// player's car: speed along its heading, vx/vz any sideways slip; s its progress round the lap if known) or null.
// Gives the contacts with the player's car this step: [{ rival, nx, nz, impulse, depth }]: (nx, nz) the way from the
// rival to the player's car, `impulse` the change in the player's car's velocity along it (m/s), `depth` how far they
// were into each other (m, already taken out of the rival). The array is the field's own, reused each step
export function stepField(field, dt, player = null) {
  dt = Math.max(0, Math.min(0.1, dt));
  field.clock += dt;
  field.contacts.length = 0;
  field.hits.length = 0;
  const line = field.line, course = field.course, pl = field.player;
  // the player, where they are along the line
  pl.on = !!player;
  if (player) {
    if (!pl.located) {
      // first seen: how far round it is (its own progress if given, else the nearest point of the whole lap), and the
      // place on the line nearest that
      pl.s = Number.isFinite(player.s) ? player.s : progressAt(player.x, player.z, 0, 0, course.lapLength, course);
      locate(line, player.x, player.z, null, _loc);
      const L = line.loopLen;
      _loc.U += Math.round((pl.s - _loc.U) / L) * L;
    } else {
      pl.s = Number.isFinite(player.s) ? player.s : progressAt(player.x, player.z, pl.s, 25, 80, course);
      locate(line, player.x, player.z, pl.U, _loc);
    }
    pl.located = true;
    pl.U = _loc.U; pl.e = _loc.e; pl.x = player.x; pl.z = player.z; pl.heading = player.heading ?? 0; pl.speed = player.speed ?? 0;
    pl.halfW = player.halfW ?? KINDS.sports.halfW; pl.halfL = player.halfL ?? KINDS.sports.halfL;
    pl.vx = player.vx ?? 0; pl.vz = player.vz ?? 0; pl.mass = player.mass ?? field.opts.playerMass;
  }
  if (field.started) field.t += dt;
  // the leader's progress, for the rubber band
  let lead = pl.on ? pl.U : -Infinity;
  for (const r of field.rivals) if (!r.finished && r.U > lead) lead = r.U;
  for (const r of field.rivals) drive(field, r, dt, lead);
  for (const r of field.rivals) {
    const s0 = r.s;
    for (let k = 0; k < SUB; k++) physics(field, r, dt / SUB);
    // the curbs: a car pushed wide of the street is stopped at its edge, scrubbing speed
    if (field.started && field.t >= r.react) wall(field, r, dt);
    if (!r.finished) {
      r.s = lapProgress(course, r.x, r.z, r);
      // over the line at the end of the lap: the time it crossed, between this step's ends
      if (field.started && s0 > course.lapLength / 2 && s0 < field.finishS && r.s >= field.finishS) {
        r.finished = true;
        r.time = field.t - dt + dt * clamp((field.finishS - s0) / (r.s - s0 || 1), 0, 1);
      }
    }
    pose(r, dt);
  }
  collide(field);
  // a car that's got nowhere for a while (hemmed in, turned round): back on the line a little way on, where it's clear
  if (field.started && field.opts.recover > 0) {
    for (const r of field.rivals) {
      if (r.finished || field.t < r.react) continue;
      if (r.U > r.bestU + 3) { r.bestU = r.U; r.bestAt = field.t; }
      else if (field.t - r.bestAt > field.opts.recover) recover(field, r);
    }
  }
  return field.contacts;
}

const _probe = doubles({ x: 0, z: 0, heading: 0, halfW: 0, halfL: 0 }), _ro = doubles({ depth: 0, nx: 0, nz: 0 });
function recover(field, r) {
  const line = field.line, probe = _probe;
  probe.halfW = r.halfW + 0.6; probe.halfL = r.halfL + 1.5;
  for (let ahead = 10; ahead < 120; ahead += 5) {
    const U = r.bestU + ahead, a = lineAt(line, U, _b);
    const i = (((Math.floor(U / line.ds)) % line.n) + line.n) % line.n;
    for (let q = 0; q < 3; q++) {
      const e = q === 0 ? a.off : q === 1 ? (a.off + a.lo) / 2 : (a.off + a.hi) / 2;
      probe.x = a.x + a.nx * e; probe.z = a.z + a.nz * e; probe.heading = line.hd[i];
      let free = !(field.player.on && boxOverlap(probe, field.player, _ro).depth > 0);
      for (let k = 0; k < field.rivals.length && free; k++) { const c = field.rivals[k]; if (c !== r && boxOverlap(probe, c, _ro).depth > 0) free = false; }
      if (!free) continue;
      const off = a.off;
      placeRival(field, r, U, e, 8);
      r.reverse = 0; r.stuck = 0; r.pass = null; r.bias = e - off; r.bestU = U; r.bestAt = field.t; r.recovered++;
      return true;
    }
  }
  // (nowhere clear just now: another look in a second)
  r.bestAt = field.t - field.opts.recover + 1;
  return false;
}

// --- the driver -----------------------------------------------------------------------------------------------------------
function drive(field, r, dt, lead) {
  r.hit = Math.max(0, r.hit - dt * 4);
  if (!field.started || field.t < r.react) { held(field, r, dt); return; }
  let vt = targetSpeed(field, r, dt, lead);
  // --- the others: following, passing, keeping out of their way --------------------------------------------------------
  traffic(field, r, vt, dt);
  r.vt0 = vt;
  vt = Math.min(vt, r.cap);
  r.vt = vt;
  aim(field, r, dt);
  if (unstick(field, r, dt)) return;
  const th = pedals(field, r, vt, dt);
  nitrous(field, r, th, dt);
}

// held on the grid: blipping the throttle (the revs only), the brakes on
function held(field, r, dt) {
  const R = r.rand;
  r.throttle = 0; r.brake = 1; r.steer = 0;
  r.blip = Math.max(0, r.blip - dt);
  if (r.blip <= 0 && R() < dt * (0.8 + r.aggression * 1.6)) r.blip = 0.25 + R() * 0.35;
  const want = field.started ? 0.62 : r.blip > 0 ? 0.55 + 0.35 * r.aggression : 0.14;
  r.rpm += (want - r.rpm) * Math.min(1, dt * (want > r.rpm ? 9 : 4));
}

// the speed it means to be doing: the line's for here and just ahead, its mistakes, the rubber band, after the finish
function targetSpeed(field, r, dt, lead) {
  const line = field.line, o = field.opts, R = r.rand;
  const U = r.U, u = r.speed;
  // off the line: the back wheels spinning up a little smoke for the first second
  r.launch = !r.finished && u < 16 ? Math.max(0, 1 - (field.t - r.react) / 1.1) * 0.7 : 0;
  // a corner coming: a mistake in it, now and then (the less consistent, the more often)
  if (!r.finished && r.nextCorner < field.corners.length && U > field.corners[r.nextCorner] - 160) {
    const at = field.corners[r.nextCorner];
    r.nextCorner++;
    if (R() < (1 - r.consistency) * 1.3 * o.mistakes) {
      const late = R() < 0.55;
      r.mistake = late ? { kind: 'late', at, by: 6 + R() * 12 } : { kind: 'wide', at, by: 0.05 + R() * 0.05 };
    }
  }
  if (r.mistake && U > r.mistake.at + 35) r.mistake = null;
  // the speed for here and just ahead (braking late: as if the corner were further on)
  const late = r.mistake?.kind === 'late' ? r.mistake.by : 0;
  const wide = r.mistake?.kind === 'wide' ? 1 + r.mistake.by : 1;
  const ahead = U + 1 + u * 0.12 - late;
  let vt = Math.min(profAt(line, r.prof, ahead), profAt(line, r.prof, ahead + u * 0.25)) * wide;
  // off the racing line (passing, or kept out of it), the curve's tighter: a little slower
  if (Math.abs(r.bias) > 0.8) vt *= 1 - Math.min(0.06, 0.03 * (Math.abs(r.bias) - 0.8));
  // finished: a lap of honour's pace for a little way, then pulled up at the side
  if (r.finished) {
    r.after += u * dt;
    vt = r.after < 140 ? Math.min(vt, 14) : Math.max(0, 14 - (r.after - 140) * 0.25);
  }
  // the rubber band: the far behind find a little more, the far ahead of the player lift a touch
  let pull = 1;
  r.rubber = 0;
  if (o.rubber > 0 && !r.finished) {
    const behind = lead - U;
    if (behind > 40) { const k = Math.min(1, (behind - 40) / 220) * o.rubber; pull += 0.25 * k; vt *= 1 + 0.03 * k; r.rubber = k; }
    if (field.player.on) {
      const aheadOf = U - field.player.U;
      if (aheadOf > 50) { const k = Math.min(1, (aheadOf - 50) / 250) * o.rubber; pull -= 0.15 * k; vt *= 1 - 0.03 * k; r.rubber = -k; }
      // the chase: a player leading the race pulls the field along behind them
      const gap = field.player.U - U;
      if (o.chase > 0 && gap > 15 && field.player.U >= lead - 1) { const k = Math.min(1, (gap - 15) / 120) * o.chase; pull += 0.5 * k; vt *= 1 + 0.07 * k; r.rubber = k; }
    }
  }
  r.pull = pull;
  return vt;
}

// where it steers: the racing line, or beside it, by pure pursuit
function aim(field, r, dt) {
  const line = field.line, U = r.U, u = r.speed;
  // the line to follow: the racing line, or beside it to pass (bias: how far from it), eased across at a few m/s
  let bias = 0;
  if (r.pass) bias = r.pass.e - lineAt(line, r.pass.U, _c).off;
  else if (r.mistake?.kind === 'wide' && U > r.mistake.at - 30) bias = -Math.sign(lineAt(line, r.mistake.at, _c).k) * 1.2;
  if (r.finished && r.after > 60) bias = -3;
  const rate = (r.pass ? 3.2 : 1.8) * dt;
  r.bias += clamp(bias - r.bias, -rate, rate);

  // --- steering: pure pursuit to a point on that line ahead ---------------------------------------------------------------
  // (shorter when a car alongside is too near, or it's out of the room it has: it moves across at once)
  const out = r.e > r.maxE + 0.1 || r.e < r.minE - 0.1;
  const Ld = clamp(5 + u * 0.36, 6, 34) * (r.squeeze > 0 || out ? 0.55 : 1);
  const p = lineAt(line, U + Ld, _a);
  let eT = clamp(p.off + r.bias, p.lo, p.hi);
  eT = clamp(eT, r.minE, r.maxE);
  // (a car alongside nearer than it should be: steer away from it now, as far as the street allows)
  if (r.squeeze > 0) eT = clamp(eT + r.away * r.squeeze * 2.5, Math.min(eT, p.lo), Math.max(eT, p.hi));
  const tx = p.x + p.nx * eT, tz = p.z + p.nz * eT;
  const sin = Math.sin(r.heading), cos = Math.cos(r.heading), dx = tx - r.x, dz = tz - r.z;
  const fwd = dx * sin + dz * cos, left = dx * cos - dz * sin, d2 = dx * dx + dz * dz;
  const kappa = 2 * left / Math.max(1, d2);
  const D = r.drive, turn = D.wheelbase * D.cornering;
  const maxSteer = Math.atan(turn / Math.max(u * u, turn / Math.tan(D.lock)));
  r.steerCmd = clamp(Math.atan(D.wheelbase * kappa * (fwd < 0 ? 3 : 1)) / maxSteer, -1, 1);

}

// stuck (nose to something it can't get round): back off a few metres, turning toward the side with more room
function unstick(field, r, dt) {
  const line = field.line, U = r.U, u = r.speed;
  if (!r.finished && r.reverse <= 0 && u < 1 && r.vt0 > 4) r.stuck += dt; else if (r.reverse <= 0) r.stuck = Math.max(0, r.stuck - dt * 2);
  if (r.stuck > 1.1 && r.reverse <= 0 && clearBehind(field, r)) {
    const here = lineAt(line, U, _b);
    r.reverse = 2;
    r.revSide = here.hi - r.e > r.e - here.lo ? 1 : -1;
    r.stuck = 0;
  }
  if (r.reverse > 0) {
    r.reverse -= dt;
    if (!clearBehind(field, r)) r.reverse = 0;
    // (backing up, the wheel turned the other way swings the nose toward that side; turned right round, back toward
    // the way the race goes)
    const hd = line.hd[(((Math.floor(U / line.ds)) % line.n) + line.n) % line.n];
    const dh = Math.atan2(Math.sin(hd - r.heading), Math.cos(hd - r.heading));
    r.steerCmd = Math.abs(dh) > 0.6 ? -Math.sign(dh) : -r.revSide;
    r.throttle = -1; r.brake = 0;
    r.nosOn = 0; r.nos = false;
    return true;
  }
  return false;

}

// throttle and brake
function pedals(field, r, vt, dt) {
  const line = field.line, U = r.U, u = r.speed, D = r.drive;
  const err = vt - u;
  let th = 0, br = 0;
  if (err >= 0) th = clamp(0.3 + err * 0.7, 0, 1);
  else if (err > -0.6) th = 0.2;
  else br = clamp(-err * 0.5, 0, 1);
  // on the power out of a bend: no more than the tyres have left beside the turning (a friction circle), and lifting a
  // little if it's running wide of the line
  if (th > 0) {
    const h = lineAt(line, U, _b), k = h.k;
    const G = D.grip * (D.aero ? 1 + D.aero * Math.min(1, (u / 60) ** 2) : 1), need = u * u * Math.abs(k);
    const room = Math.sqrt(Math.max(0, 0.9 * 0.9 * G * G - need * need));
    const pullNow = D.acceleration * r.pull * (D.powerSpeed / Math.max(D.powerSpeed, u));
    th = Math.min(th, Math.max(0.15, room / Math.max(0.1, pullNow)));
    const wideBy = (clamp(h.off + r.bias, h.lo, h.hi) - r.e) * Math.sign(k);
    if (Math.abs(k) > 0.004 && wideBy > 0.4) th *= clamp(1 - (wideBy - 0.4) * 0.8, 0.25, 1);
  }
  // the brake pressed in, not stamped on
  r.brake = br > r.brake ? Math.min(br, r.brake + dt * 7) : br;
  r.throttle = th;

  return th;
}

// the nitrous: on the straight, foot down, nothing in the way
function nitrous(field, r, th, dt) {
  const line = field.line, U = r.U, u = r.speed;
  const st = field.straight;
  const sNow = r.s;
  if (r.nosOn > 0.5 && r.nosLeft < 1 - r.nosBurst) r.nosDone = true;
  if (!st || r.s < st.from) r.nosDone = false;
  const want = !!st && r.nosBurst > 0 && !r.finished && !r.nosDone && r.nosLeft > 0 && th > 0.95 && u > 14 && sNow > r.nosFrom && sNow < st.to
    && r.cap === Infinity && profAt(line, r.prof, U + 40 + u) > u + 3;
  r.nosLeft = want ? Math.max(0, r.nosLeft - dt / NOS.seconds) : Math.min(1, r.nosLeft + dt / NOS.refill);
  r.nosOn += ((want ? 1 : 0) - r.nosOn) * (1 - Math.exp(-dt * (want ? 7 : 5)));
  if (r.nosOn < 0.01) r.nosOn = 0;
  r.nos = r.nosOn > 0.15;
}

// nothing within a couple of metres behind it to back into (its own box swept back that far)
function clearBehind(field, r) {
  const others = field.rivals, pl = field.player;
  for (let k = -1; k < others.length; k++) {
    const c = k < 0 ? (pl.on ? pl : null) : others[k];
    if (!c || c === r || Math.abs(c.x - r.x) > 9 || Math.abs(c.z - r.z) > 9) continue;
    if (swept(r, c, -1.6)) return false;
  }
  return true;
}

const profAt = (line, prof, U) => {
  const f = U / line.ds, i = Math.floor(f), n = line.n, a = ((i % n) + n) % n;
  return prof[a] + (prof[(a + 1) % n] - prof[a]) * (f - i);
};

// What the other cars mean for this one: a slower car ahead in its way is passed on the side with room (or followed,
// lifting, when there's none); one alongside is kept clear of; one just ahead and in line gives it a tow
// how wide b's box is across r's way (its half width and the part of its length turned across it), plus r's own
const across = (r, b) => {
  const d = b.heading - r.heading, sn = Math.abs(Math.sin(d)), cs = Math.abs(Math.cos(d));
  return r.halfW + b.halfW * cs + b.halfL * sn;
};
const _sw = doubles({ x: 0, z: 0, heading: 0, halfW: 0, halfL: 0 }), _so = doubles({ depth: 0, nx: 0, nz: 0 });
function swept(r, b, d) {
  const sn = Math.sin(r.heading), cs = Math.cos(r.heading);
  _sw.x = r.x + sn * d / 2; _sw.z = r.z + cs * d / 2; _sw.heading = r.heading;
  _sw.halfL = r.halfL + Math.abs(d) / 2; _sw.halfW = r.halfW + 0.15;
  return boxOverlap(_sw, b, _so).depth > 0;
}
function lane(field, r, e, U) {
  // is there a car (other than r) near U whose box would be in the way at offset e?
  const others = field.rivals, pl = field.player;
  for (let k = -1; k < others.length; k++) {
    const c = k < 0 ? (pl.on ? pl : null) : others[k];
    if (!c || c === r) continue;
    const ds = c.U - U;
    if (ds < -(r.halfL + c.halfL) - 4 || ds > 30) continue;
    if (Math.abs(c.e - e) < across(r, c) + 0.4 && c !== r.passFrom) return false;
  }
  return true;
}
function traffic(field, r, vt, dt) {
  const line = field.line, others = field.rivals, pl = field.player;
  r.cap = Infinity; r.minE = -Infinity; r.maxE = Infinity; r.tow = 0; r.squeeze = 0;
  r.passFor = Math.max(0, r.passFor - dt);
  let block = null, blockGap = Infinity, now = null, nowGap = Infinity;
  // (as far ahead as it takes to stop, and a margin)
  const u = r.speed, look = Math.max(12 + u * 1.6, (u * u) / (1.3 * Math.min(r.drive.brake, r.drive.grip)) + 25);
  const myE = r.pass ? r.pass.e : null, dec = 0.75 * Math.min(r.drive.brake, r.drive.grip);
  for (let k = -1; k < others.length; k++) {
    const b = k < 0 ? (pl.on ? pl : null) : others[k];
    if (!b || b === r) continue;
    let ds = b.U - r.U;
    const reach = r.halfL + b.halfL;
    if (ds < -reach - 1.5 || ds > look) continue;
    // (in a tight bend the way round the line is longer than the way between them: the nearer of the two)
    if (ds > 0 && ds < 40) { const dx = b.x - r.x, dz = b.z - r.z, d = Math.sqrt(dx * dx + dz * dz); if (d < ds) ds = d; }
    const wide = across(r, b), sep = wide + 0.5;
    const lat = Math.abs(b.e - r.e);
    if (ds > reach * 0.8) {
      // ahead: in the way of where it's going, or of where it is now?
      const there = lineAt(line, b.U, _c);
      const planned = myE ?? clamp(there.off + r.bias, there.lo, there.hi);
      const inWay = Math.abs(b.e - planned) < sep || lat < sep - 0.2;
      // a tow: close behind and nearly in line
      if (field.opts.slipstream && ds - reach < 30 && lat < 1.6 && b.speed > 8) r.tow = Math.max(r.tow, 0.5 * clamp(1 - (ds - reach - 3) / 27, 0, 1));
      if (inWay && ds - reach < blockGap) { block = b; blockGap = ds - reach; }
      // (and never faster than it could still stop behind any car in its way, the nearest or one beyond it)
      if (inWay) {
        const bv = Math.max(0, b.speed), room = Math.max(0, ds - reach - 2 - u * 0.25);
        r.cap = Math.min(r.cap, Math.sqrt(bv * bv + 2 * dec * room));
      }
      // right in front, boxes in line now: never closer than it can stop behind (its brakes, a safe gap)
      if (lat < wide + 0.25 && ds - reach < nowGap) { now = b; nowGap = ds - reach; }
    }
    // (close by: its own box swept a little way forward hits it, whatever the line says: it's in front, now)
    if (ds > -reach && ds < reach + 8 && lat < wide + 2 && swept(r, b, Math.max(1.5, u * 0.6))) {
      const sn = Math.sin(r.heading), cs = Math.cos(r.heading), d = b.heading - r.heading;
      const fwd = (b.x - r.x) * sn + (b.z - r.z) * cs;
      const g = Math.max(0, fwd - r.halfL - b.halfL * Math.abs(Math.cos(d)) - b.halfW * Math.abs(Math.sin(d)));
      if (fwd > 0 && g < nowGap) { now = b; nowGap = g; }
    }
    if (ds < reach + 0.8) {
      // alongside, any part of them level (or just behind): keep a car's width away from it, and move away at once if
      // nearer than that
      if (b.e > r.e) r.maxE = Math.min(r.maxE, b.e - sep);
      else r.minE = Math.max(r.minE, b.e + sep);
      if (lat < sep && sep - lat > r.squeeze) { r.squeeze = sep - lat; r.away = b.e < r.e || (b.e === r.e && b.U < r.U) ? 1 : -1; }
    }
  }
  if (now) {
    const safe = 1.5 + u * 0.12;
    const room = Math.max(0, nowGap - safe);
    r.cap = Math.min(r.cap, Math.sqrt(Math.max(0, now.speed) ** 2 + 2 * dec * room));
  }
  // a pass under way: done once clear of it (or if the gap it was going for has filled)
  if (r.pass) {
    const b = r.pass.car, ds = b.U - r.U;
    if (ds < -(r.halfL + b.halfL) - 3 || (r.passFor <= 0 && block !== b) || ds > look + 10) r.pass = null;
    else if (!lane(field, r, r.pass.e, r.U + Math.max(0, ds) * 0.5)) r.pass = null;
  }
  if (!block) return;
  const b = block, closing = u - b.speed, gap = blockGap;
  // (room beside it: where it is, and on along the way for one going the same way)
  const slow = b.speed < 8;
  const there = lineAt(line, b.U, _c), further = lineAt(line, b.U + (slow ? 4 : 25), _b);
  // faster than it and near: go for a gap beside it, inside the band and clear of anyone else
  // (or sitting in its tow, a few metres off its bumper, wanting more: a run at it)
  const near = gap < 8 + Math.max(0, closing) * (1.2 + r.aggression) || (gap < 6 + u * (0.2 + 0.15 * r.aggression) && r.tow > 0.15);
  if ((!r.pass || r.pass.car !== b) && vt > b.speed + 0.8 && near) {
    const sep = across(r, b) + 0.6;
    // (the racing band, or to pass something slow or stopped, as far as the street's own edge less the car's half width)
    const lo = slow ? Math.max(there.edgeLo, further.edgeLo) + r.halfW + 0.25 : Math.max(there.lo, further.lo);
    const hi = slow ? Math.min(there.edgeHi, further.edgeHi) - r.halfW - 0.25 : Math.min(there.hi, further.hi);
    const L = b.e + sep, Rr = b.e - sep;
    r.passFrom = b;
    const okL = L <= hi && lane(field, r, L, b.U), okR = Rr >= lo && lane(field, r, Rr, b.U);
    r.passFrom = null;
    if (okL || okR) {
      // the side nearer where it is now (the inside of the next bend if both)
      const bend = lineAt(line, b.U + 60, _b).k;
      let side = okL && okR ? (Math.abs(L - r.e) + (bend > 0.004 ? -1 : 0) < Math.abs(Rr - r.e) + (bend < -0.004 ? -1 : 0) ? 1 : -1) : okL ? 1 : -1;
      if (r.rand() > 0.35 + 0.65 * r.aggression && gap > 6) side = 0; // (some wait for a better chance)
      if (side) { r.pass = { car: b, e: side > 0 ? L : Rr, U: b.U }; r.passFor = 1.6; }
    }
  }
  if (r.pass && r.pass.car === b) {
    r.pass.U = b.U;
    // (round something stopped, close: creeping on while turning out, so it can get round at all)
    if (now === b && b.speed < 2 && nowGap > 0.5) r.cap = Math.max(r.cap, Math.min(3, nowGap * 2));
    return;
  }
  // no room: follow, a safe gap back (a quarter-second and a couple of metres), never faster than it can still stop
  // behind it in (its own brakes), easing off as it closes
  const safe = 2 + u * 0.25;
  const bv = Math.max(0, b.speed);
  r.cap = Math.min(r.cap, Math.sqrt(bv * bv + 2 * dec * Math.max(0, gap - safe)), bv + Math.max(-4, (gap - safe) * 0.9) + 6);
}

// --- the car -------------------------------------------------------------------------------------------------------------
const TIRE = 12; // 1/s: how quickly the tyres take a slide out (bounded by their grip)
function physics(field, r, dt) {
  const D = r.drive, held = !field.started || field.t < r.react;
  if (held) { r.speed = 0; r.v = 0; r.yawRate = 0; return; }
  const u = r.speed;
  // the drive as it is: the nitrous and the rubber band on its pull
  const nos = r.nosOn;
  P.acceleration = D.acceleration * (1 + NOS.pull * nos) * r.pull;
  P.powerSpeed = D.powerSpeed * (1 + NOS.pull * nos);
  P.speed = D.speed * (1 + NOS.top * nos);
  const G = D.grip * (D.aero ? 1 + D.aero * Math.min(1, (u / 60) ** 2) : 1);
  // longitudinal: the engine (traction-limited), the brakes (ABS-limited), rolling and the air (less in a tow)
  const shiftCut = r.shift > 0 ? 0.35 : 1;
  // (in a tow: the air ahead already moving with it, and the pocket behind the car in front drawing it on)
  const engine = r.throttle > 0 ? r.throttle * shiftCut * P.acceleration * (P.powerSpeed / Math.max(P.powerSpeed, u)) + r.tow * 0.8 : 0;
  const axCap = 0.95 * G;
  const push = Math.min(engine, axCap);
  r.spinOver = engine > axCap ? Math.min(1, (engine - axCap) / axCap) : 0;
  const braking = u > 0.05 ? Math.min(r.brake * D.brake, axCap) : 0;
  const drag = D.drag * (1 - r.tow) * u * u;
  const resist = D.rolling + (r.throttle <= 0 && r.brake <= 0 ? D.coast : 0) + drag;
  const coasting = u < 0 ? Math.min(0, u + (resist + D.brake * 0.5) * dt) : Math.max(0, u - (resist + braking) * dt);
  let un = coasting;
  if (push > 0) un = Math.min(Math.max(P.speed, coasting), coasting + push * dt);
  // (backing up: to a walking pace, gently)
  if (r.throttle < 0) un = Math.max(-3, Math.min(u, 0) - 4 * dt);
  const ax = push - braking;
  const latAvail = Math.sqrt(Math.max(0, G * G - ax * ax));
  // the steering: quick at a crawl, less lock the faster it goes
  const turn = D.wheelbase * D.cornering;
  const maxSteer = Math.atan(turn / Math.max(un * un, turn / Math.tan(D.lock)));
  if (D.dtK !== dt) { D.dtK = dt; D.steerK = 1 - Math.exp(-D.steer * dt); D.yawK = 1 - Math.exp(-(D.yaw || 11) * dt); D.tireK = 1 - Math.exp(-TIRE * dt); }
  r.steer += (r.steerCmd * maxSteer - r.steer) * D.steerK;
  // the yaw the wheel asks for, no more than the tyres' grip left can turn it (asked for more, it runs wide)
  const yawLimit = latAvail / Math.max(2, un);
  const rT = clamp(un * Math.tan(r.steer) / D.wheelbase, -yawLimit, yawLimit);
  const yawStep = G * 1.4 * dt;
  r.yawRate += clamp((rT - r.yawRate) * D.yawK, -yawStep, yawStep);
  const sin = Math.sin(r.heading), cos = Math.cos(r.heading);
  r.heading += r.yawRate * dt;
  if (r.heading > Math.PI) r.heading -= 2 * Math.PI; else if (r.heading < -Math.PI) r.heading += 2 * Math.PI;
  // the body's momentum stays where it was going: the tyres take the sideways part out, as fast as their grip allows
  const ns = Math.sin(r.heading), nc = Math.cos(r.heading);
  const wx = sin * un + cos * r.v, wz = cos * un - sin * r.v;
  r.speed = wx * ns + wz * nc;
  const slip = wx * nc - wz * ns;
  const corr = clamp(-slip * D.tireK, -latAvail * dt, latAvail * dt);
  r.v = slip + corr;
  r.x += (ns * r.speed + nc * r.v) * dt;
  r.z += (nc * r.speed - ns * r.v) * dt;
  r.aLong = (r.speed - u) / dt;
  r.aLat = corr / dt;
}

function wall(field, r, dt) {
  locate(field.line, r.x, r.z, r.U, _loc, true);
  r.U = _loc.U; r.e = _loc.e;
  const a = lineAt(field.line, _loc.U, _b);
  // (the street's own edge less the car's half width; never inside the band itself)
  const hi = Math.max(a.hi + 0.3, a.edgeHi - r.halfW), lo = Math.min(a.lo - 0.3, a.edgeLo + r.halfW);
  const e = _loc.e;
  if (e <= hi && e >= lo) { r.scrape = Math.max(0, r.scrape - dt * 3); return; }
  const side = e > hi ? 1 : -1, push = (side > 0 ? hi : lo) - e;
  r.x += a.nx * push; r.z += a.nz * push; r.e += push;
  // the velocity into the curb taken out, and a little of the speed with it
  const sin = Math.sin(r.heading), cos = Math.cos(r.heading);
  let wx = sin * r.speed + cos * r.v, wz = cos * r.speed - sin * r.v;
  const into = (wx * a.nx + wz * a.nz) * side;
  if (into > 0) { wx -= a.nx * into * side; wz -= a.nz * into * side; }
  const sp = wx * sin + wz * cos;
  r.speed = sp < 0 ? sp : Math.max(0, sp - Math.min(sp, Math.max(0, into) * 0.4 + 1.5 * dt));
  r.v = wx * cos - wz * sin;
  r.scrape = 1;
}

// The look of it from the drive: revs and gear, the body's roll and pitch, the wheels turning, tyre smoke
const GEARS = [0.3, 0.46, 0.6, 0.73, 0.86, 1.0];
function pose(r, dt) {
  const D = r.drive, u = Math.max(0, r.speed);
  r.yawRate = r.yawRate || 0;
  r.wheelSpin = (r.wheelSpin + Math.min(0.48, (u * dt) / r.wheelR + Math.max(r.spinOver || 0, r.launch || 0) * dt * 30)) % (Math.PI * 2);
  // a six-speed box: up near the top of each gear, down well below it, the revs dipping through a change
  const top = D.speed * 1.04;
  r.shift = Math.max(0, r.shift - dt);
  if (r.throttle > 0 || u > 1) {
    const hi = top * GEARS[r.gear - 1];
    if (r.gear < 6 && u > hi * 0.96) { r.gear++; r.shift = 0.14; }
    else if (r.gear > 1 && u < top * GEARS[r.gear - 2] * 0.7) r.gear--;
    const lo = r.gear > 1 ? top * GEARS[r.gear - 2] * 0.55 : 0;
    const want = 0.22 + 0.78 * clamp((u - lo) / (top * GEARS[r.gear - 1] - lo), 0, 1) * (0.85 + 0.15 * r.throttle) + (r.spinOver || 0) * 0.2 + (r.launch || 0);
    r.rpm += (Math.min(1, want) - r.rpm) * Math.min(1, dt * (r.shift > 0 ? 18 : 10));
  }
  // the body: rolled out of a bend by the tyres' pull, pitched by the pull and the brakes (a damped spring each)
  const targetRoll = clamp(r.aLat * D.roll, -0.09, 0.09);
  const targetPitch = -clamp(r.aLong / D.acceleration, -1, 1) * D.pitch - r.nosOn * D.pitch * 0.35;
  r.pitchVel += ((targetPitch - r.bodyPitch) * 68 - r.pitchVel * 11.2) * dt;
  r.rollVel += ((targetRoll - r.bodyRoll) * 68 - r.rollVel * 11.2) * dt;
  r.bodyPitch = clamp(r.bodyPitch + r.pitchVel * dt, -0.22, 0.22);
  r.bodyRoll = clamp(r.bodyRoll + r.rollVel * dt, -0.26, 0.26);
  // tyre smoke: wheelspin off the line, locking up under hard braking, the tail sliding
  const lock = r.brake > 0.85 && u > 12 ? (r.brake - 0.85) * 4 : 0;
  r.slip = clamp(Math.max(r.spinOver || 0, lock, (Math.abs(r.v) - 1.2) / 3, r.launch || 0), 0, 1);
}

// --- contact --------------------------------------------------------------------------------------------------------------
// How far two boxes ({ x, z, heading, halfW, halfL }) are into each other (m; ≤ 0 apart), and the way from a to b
// along which they're least far in (into `out`: nx, nz)
export function boxOverlap(a, b, out = {}) {
  const afx = Math.sin(a.heading), afz = Math.cos(a.heading), bfx = Math.sin(b.heading), bfz = Math.cos(b.heading);
  // (each box's forward and left: (sin h, cos h) and (cos h, -sin h))
  const dx = b.x - a.x, dz = b.z - a.z;
  let best = Infinity, nx = 0, nz = 0;
  for (let k = 0; k < 4; k++) {
    const ux = k === 0 ? afx : k === 1 ? afz : k === 2 ? bfx : bfz;
    const uz = k === 0 ? afz : k === 1 ? -afx : k === 2 ? bfz : -bfx;
    const ra = a.halfL * Math.abs(afx * ux + afz * uz) + a.halfW * Math.abs(afz * ux - afx * uz);
    const rb = b.halfL * Math.abs(bfx * ux + bfz * uz) + b.halfW * Math.abs(bfz * ux - bfx * uz);
    const d = dx * ux + dz * uz;
    const pen = ra + rb - Math.abs(d);
    if (pen < best) { best = pen; const sg = d < 0 ? -1 : 1; nx = ux * sg; nz = uz * sg; }
    if (pen <= 0) break;
  }
  out.depth = best; out.nx = nx; out.nz = nz;
  return out;
}

const _o = doubles({ depth: 0, nx: 0, nz: 0 });
const _va = [0, 0], _vb = [0, 0];
function worldVel(c, out) {
  const s = Math.sin(c.heading), co = Math.cos(c.heading);
  out[0] = s * c.speed + co * c.v; out[1] = co * c.speed - s * c.v;
  return out;
}
function setVel(c, wx, wz) {
  const s = Math.sin(c.heading), co = Math.cos(c.heading);
  c.speed = c.reverse > 0 ? wx * s + wz * co : Math.max(0, wx * s + wz * co);
  c.v = wx * co - wz * s;
}
// Boxes that meet pushed apart (half each, by their weight; a rival all the way off the player's car, which the game
// moves itself) and trading speed along the way they met, a little bounce and a little spin
function collide(field) {
  const rs = field.rivals, pl = field.player;
  let moved = false;
  for (let iter = 0; iter < 4; iter++) {
    let any = false;
    for (let i = 0; i < rs.length; i++) {
      const a = rs[i];
      for (let j = i + 1; j < rs.length; j++) {
        const b = rs[j];
        if (Math.abs(a.x - b.x) > 6 || Math.abs(a.z - b.z) > 6) continue;
        boxOverlap(a, b, _o);
        if (_o.depth <= 0) continue;
        any = true;
        const wa = b.mass / (a.mass + b.mass), wb = 1 - wa, push = _o.depth + 0.002;
        a.x -= _o.nx * push * wa; a.z -= _o.nz * push * wa;
        b.x += _o.nx * push * wb; b.z += _o.nz * push * wb;
        if (iter === 0) {
          const va = worldVel(a, _va), vb = worldVel(b, _vb);
          const closing = (va[0] - vb[0]) * _o.nx + (va[1] - vb[1]) * _o.nz;
          if (closing > 0) {
            const j2 = (1.2 * closing) / (1 / a.mass + 1 / b.mass);
            setVel(a, va[0] - _o.nx * j2 / a.mass, va[1] - _o.nz * j2 / a.mass);
            setVel(b, vb[0] + _o.nx * j2 / b.mass, vb[1] + _o.nz * j2 / b.mass);
            spin(a, b.x, b.z, -_o.nx, -_o.nz, j2 / a.mass);
            spin(b, a.x, a.z, _o.nx, _o.nz, j2 / b.mass);
            const hit = closing;
            a.hit = Math.max(a.hit, hit); b.hit = Math.max(b.hit, hit);
            a.hitX = b.hitX = (a.x + b.x) / 2; a.hitZ = b.hitZ = (a.z + b.z) / 2;
            field.hits.push(a.index, b.index);
          }
        }
      }
      if (pl.on && Math.abs(a.x - pl.x) < 7 && Math.abs(a.z - pl.z) < 7) {
        boxOverlap(a, pl, _o);
        if (_o.depth > 0) {
          any = true;
          a.x -= _o.nx * (_o.depth + 0.002); a.z -= _o.nz * (_o.depth + 0.002);
          let c = null;
          for (const k of field.contacts) if (k.rival === a) c = k;
          if (!c) { c = { rival: a, nx: _o.nx, nz: _o.nz, impulse: 0, depth: 0 }; field.contacts.push(c); }
          c.depth += _o.depth;
          if (iter === 0) {
            const va = worldVel(a, _va);
            const ps = Math.sin(pl.heading), pc = Math.cos(pl.heading);
            const vbx = ps * pl.speed + (pl.vx || 0), vbz = pc * pl.speed + (pl.vz || 0);
            const closing = (va[0] - vbx) * _o.nx + (va[1] - vbz) * _o.nz;
            if (closing > 0) {
              const j2 = (1.2 * closing) / (1 / a.mass + 1 / pl.mass);
              setVel(a, va[0] - _o.nx * j2 / a.mass, va[1] - _o.nz * j2 / a.mass);
              spin(a, pl.x, pl.z, -_o.nx, -_o.nz, j2 / a.mass);
              c.impulse += j2 / pl.mass;
              a.hit = Math.max(a.hit, closing);
              a.hitX = (a.x + pl.x) / 2; a.hitZ = (a.z + pl.z) / 2;
            }
          }
          c.nx = _o.nx; c.nz = _o.nz;
        }
      }
    }
    if (!any) break;
    moved = true;
  }
  if (moved) for (const r of rs) { locate(field.line, r.x, r.z, r.U, _loc, true); r.U = _loc.U; r.e = _loc.e; }
}
// a knock off-centre turns the car a little (toward or away from where it was struck)
function spin(c, ox, oz, nx, nz, dv) {
  const s = Math.sin(c.heading), co = Math.cos(c.heading);
  const arm = (ox - c.x) * s + (oz - c.z) * co; // where along the car it was struck (+ the nose)
  const side = nx * co - nz * s; // the push's leftward part
  c.yawRate += clamp(-arm * side * dv * 0.06, -0.8, 0.8);
}

// --- the order ---------------------------------------------------------------------------------------------------------------
// The race order: those over the line first by their times, then the rest by how far round they are. `playerS` the
// player's progress round the lap (m; null with no player), `playerTime` their time if they've finished. Gives
// [{ id, name, you, s, finished, time, pos, rival }] (each rival's `pos` set too)
export function standings(field, playerS = null, playerTime = null) {
  const list = field.rivals.map((r) => ({ id: r.id, name: r.name, you: false, s: r.s, finished: r.finished, time: r.time, rival: r, pos: 0 }));
  if (playerS !== null && playerS !== undefined) {
    const done = Number.isFinite(playerTime);
    list.push({ id: 'you', name: 'You', you: true, s: playerS, finished: done, time: done ? playerTime : null, rival: null, pos: 0 });
  }
  list.sort((a, b) => (a.finished !== b.finished ? (a.finished ? -1 : 1) : a.finished ? a.time - b.time : b.s - a.s));
  list.forEach((e, k) => { e.pos = k + 1; if (e.rival) e.rival.pos = k + 1; });
  return list;
}
