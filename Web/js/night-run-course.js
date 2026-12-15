// Kerrytown Night Run: the courses and the race's rules, with no three.js and no page in them, so they can be checked
// on their own (Assets/Tests/night-run*.test.mjs). night-run.js draws the event, holds the car on the grid, shows the
// clock and plays the sounds; this file decides what each step of the car means.
//
// Two courses from the same grid on E Kingsley St by Kerrytown (world metres: x east, z south, from Main & Liberty; a
// heading is controllers.js's, atan2(dx, dz): 0 south, π/2 east, π north, -π/2 west; every gate's centre and heading
// on GEO.roads's centre lines, checked by the tests):
// - KERRYTOWN NIGHT RUN (`full`, the event): Market (Kingsley, then N Fifth past Kerrytown and the Farmers Market),
//   Downtown (Fifth to E Huron, Huron's boulevard west), the Main Line (N Main north 855 m to the river, a fast kink at
//   Felch: the nitrous straight), the Depot (a hard right onto Depot St at the bottom of it: the hardest corner), the
//   Fourth Ward climb (N Fourth's twisting brick back up the hill) and over the line on Kingsley. 2.1 km.
// - KERRYTOWN SPRINT (`sprint`, the original block): Kingsley, Fifth, Catherine, Fourth; 565 m.

const lengths = (pts) => { const a = [0]; for (let i = 2; i < pts.length; i += 2) a.push(a[a.length - 1] + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1])); return a; };
function makeCourse(def) {
  const lapAt = lengths(def.lap);
  return { ...def, lapAt, lapLength: lapAt[lapAt.length - 1], maxSamples: Math.ceil(def.maxTime / SAMPLE) + 1 };
}
export const SAMPLE = 0.1; // s between the poses kept for a ghost: 10 a second, 1.8 m apart at 40 mph
// The replay kept with a best lap (save course.key): { v: course.v, course: course.id, f: REPLAY_F, dt: SAMPLE, t,
// splits, car, track, at }; `track` is [x, y, z, heading] flat for each SAMPLE of the race clock from GO (0, 0.1, ...)
// to the finish, in cm and mrad. Raised when that layout changes: a replay in another is never drawn (parseBest)
export const REPLAY_F = 1;

const GRID = { x: 120, z: -576.1, heading: 1.532 };
const FINISH = { name: 'Finish', street: 'E Kingsley St', x: 130, z: -578.2, heading: 1.532, half: 7 };

// The original block (Slice 1): its records keep their key and version, so a best set on it stays with it
export const SPRINT = makeCourse({
  id: 'sprint', name: 'Kerrytown Sprint', v: 1, key: 'nightRunBest', recordFile: 'data/night-run-ghost.json', maxTime: 180,
  grid: GRID, finish: FINISH,
  gates: [
    { name: 'Kerrytown', street: 'N Fifth Ave', x: 208.3, z: -550, heading: -0.029, half: 8.5 },
    { name: 'Farmers Market', street: 'N Fifth Ave', x: 202.5, z: -430, heading: -0.041, half: 8.5 },
    { name: 'Catherine St', street: 'Catherine St', x: 170, z: -394.4, heading: -1.615, half: 7 },
    { name: 'N Fourth Ave', street: 'N Fourth Ave', x: 104.6, z: -490, heading: 3.103, half: 7 }
  ],
  // the lap's centre line, corner to corner (closed): how far off it the car is
  line: [108, -579, 209, -575, 208, -541, 206, -500, 204, -455, 201, -393, 101, -397, 108, -579],
  // laid out open, from just behind the grid round to just past the line, so the two ends of Kingsley are far apart
  lap: [112, -578.7, 209, -575, 208, -541, 206, -500, 204, -455, 201, -393, 101, -397, 108, -579, 140, -578.1],
  sections: [{ name: 'Market', at: 0, icon: 'market' }, { name: 'Catherine', at: 290, icon: 'downtown' }, { name: 'Fourth', at: 390, icon: 'fourthward' }],
  // (the owner's own best on it, by hand: 25.23)
  medals: { gold: 26, silver: 30, bronze: 36 }
});

// The event: 2.1 km. N Main north is the nitrous straight; the Depot corner at its foot the hardest turn
const FULL_LAP = [112, -578.7, 209, -575,
  208, -541, 206, -500, 204, -455, 201, -393, 197, -293, 194, -189,                 // N Fifth south to Huron
  145, -191, 93, -193, 38, -195, -10, -197,                                         // E Huron west to Main
  -8, -249, -7, -301, -4, -351, -2, -402, -1, -439, 4, -553, 5, -583, 8, -646, 12, -752, 16, -773,
  79, -974, 81, -981, 95, -1040,                                                    // N Main north to Depot
  143, -1021, 218, -983,                                                            // Depot St east to Fourth
  193, -928, 189, -919, 116, -754, 111, -641, 108, -579,                            // N Fourth south, uphill
  140, -578.1];
export const NIGHT_RUN = makeCourse({
  id: 'full', name: 'Kerrytown Night Run', v: 1, key: 'nightRunBest.full', recordFile: 'data/night-run-ghost-full.json', maxTime: 300,
  // (N Main and E Huron are 18-23 m wide: their curbs' cars stand 10-12 m off the middle)
  parkedClear: 13,
  grid: GRID, finish: FINISH,
  gates: [
    { name: 'Kerrytown', street: 'N Fifth Ave', x: 208.3, z: -550, heading: -0.029, half: 8.5 },
    { name: 'Farmers Market', street: 'N Fifth Ave', x: 202.5, z: -430, heading: -0.041, half: 8.5 },
    { name: 'Downtown', street: 'N Fifth Ave', x: 195.5, z: -241, heading: -0.029, half: 9 },
    { name: 'Huron St', street: 'E Huron St', x: 60, z: -194.2, heading: -1.607, half: 11 },
    { name: 'Main St', street: 'N Main St', x: 1.8, z: -501.7, heading: 3.098, half: 11 },
    { name: 'Main Line', street: 'N Main St', x: 50.7, z: -883.5, heading: 2.838, half: 10 },
    { name: 'The Depot', street: 'Depot St', x: 123.8, z: -1028.6, heading: 1.194, half: 10.5 },
    { name: 'Fourth Ward', street: 'N Fourth Ave', x: 152.5, z: -836.5, heading: -0.417, half: 7.5 }
  ],
  line: FULL_LAP.slice(0, -2),
  lap: FULL_LAP,
  // where each section begins, m along the lap (shown as the car comes into it)
  sections: [{ name: 'Market', at: 0, icon: 'market' }, { name: 'Downtown', at: 395, icon: 'downtown' }, { name: 'Main Line', at: 688, icon: 'mainline' },
    { name: 'The Depot', at: 1500, icon: 'depot' }, { name: 'Fourth Ward Climb', at: 1679, icon: 'fourthward' }],
  // the brake for the Depot: boards 200, 150, 100 and 50 m before the corner, m along the lap
  brakeFor: 1543,
  // the straight where nitrous pays (m along the lap): from the Huron corner to the Depot's boards
  straight: { from: 700, to: 1340 },
  // (a careful line, corners at ~22 mph and nitrous on the Main Line, is about 65 s: bronze; gold wants the corners
  // taken properly and the Depot braked late)
  medals: { gold: 56, silver: 62, bronze: 70 }
});
export const COURSES = { full: NIGHT_RUN, sprint: SPRINT };

// (Slice 1 and 2's names, for the block)
export const COURSE = SPRINT;
export const COURSE_V = SPRINT.v;
export const LAP = SPRINT.lap;
export const LAP_LENGTH = SPRINT.lapLength;

export const COUNTDOWN = 3; // s of 3, 2, 1 before GO
export const MAX_TIME = SPRINT.maxTime; // s: a sprint not done by then is void (course.maxTime for each)
export const OFF_COURSE = 30; // m off the lap's line: void at once (the Detroit St cut is ~35 m out at its middle)
export const CLOSE_AFTER = 60; // m off the line once the lap is over: the run closes by itself
export const JUMP = 25; // m in one step: a teleport, whatever made it
export const WRECK_FOR = 1.5; // s thrown about (car-tumble.js) before it's a wreck: a hop off a curb is not
export const MAX_SAMPLES = SPRINT.maxSamples; // a whole sprint's worth at most (course.maxSamples for each)
const MAX_STEP = 0.25; // s: a step longer than this counts as this long (the game's own are at most 0.05)

// Where a move from a to b crosses the gate's line forwards (its heading's way), between its ends: the share of the move
// done by then (0 to 1), or null. Behind the line is < 0 and on or past it >= 0, so a car that stops on the line is
// counted once, and one going back over it isn't.
export function crossGate(g, ax, az, bx, bz) {
  const fx = Math.sin(g.heading), fz = Math.cos(g.heading);
  const da = (ax - g.x) * fx + (az - g.z) * fz, db = (bx - g.x) * fx + (bz - g.z) * fz;
  if (!(da < 0 && db >= 0)) return null;
  const f = da / (da - db);
  const px = ax + (bx - ax) * f, pz = az + (bz - az) * f;
  const side = (px - g.x) * fz - (pz - g.z) * fx;
  return Math.abs(side) <= g.half ? f : null;
}

// The nearest distance from (x, z) to a polyline [x0, z0, x1, z1, ...]
export function distToLine(line, x, z) {
  let best = Infinity;
  for (let i = 2; i < line.length; i += 2) {
    const ax = line[i - 2], az = line[i - 1], dx = line[i] - ax, dz = line[i + 1] - az;
    const len2 = dx * dx + dz * dz;
    const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

// The lap's length along its line, m
export function lineLength(line) {
  let s = 0;
  for (let i = 2; i < line.length; i += 2) s += Math.hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]);
  return s;
}

// A new run on `course`, on the grid at the start of its countdown. Its phase goes countdown → running → finished or
// void, or to quit from any of them; `t` is the race clock (s from GO), which only ever goes forward by the steps given.
export function createRun(course = SPRINT) {
  return { course: course.id, phase: 'countdown', cd: COUNTDOWN, count: 0, t: 0, next: 0, splits: [], time: null, reason: null,
    last: null, launched: false, track: [], sampleAt: 0, pose: null, s: 0, tumbling: 0, section: -1, maxSamples: course.maxSamples };
}

const quit = (run, reason) => { run.phase = 'quit'; run.reason = reason; return [{ type: 'quit', reason }]; };
const voidRun = (run, reason, ev) => { run.phase = 'void'; run.reason = reason; ev.push({ type: 'void', reason }); return ev; };
const r2 = (v) => Math.round(v * 100) / 100;

// One step of the game: `s` is { dt, x, z, y, heading, inCar, wrecked }, the player's car where it is after the step
// (`inCar`: still driving the run's car; `wrecked`: thrown into a tumble). Gives what happened, in order, as events:
// count (n), go, gate (i, t), section (i, name), early (gate), finish (t), void (reason), quit (reason), close.
export function stepRun(run, s, course = SPRINT) {
  if (run.phase === 'quit') return [];
  const dt = Math.max(0, Math.min(MAX_STEP, Number(s.dt) || 0));
  if (!s.inCar) return quit(run, 'left the car');
  if (run.last && Math.hypot(s.x - run.last.x, s.z - run.last.z) > JUMP) return quit(run, 'teleported');
  const ev = [];
  if (run.phase === 'countdown') {
    run.cd -= dt;
    const n = Math.ceil(run.cd - 1e-9);
    if (n > 0 && n !== run.count) { run.count = n; ev.push({ type: 'count', n }); }
    if (run.cd <= 1e-9) {
      run.phase = 'running';
      run.t = 0;
      run.cd = 0;
      ev.push({ type: 'go' });
      run.pose = null;
      record(run, s, 0);
      run.s = progressAt(s.x, s.z, 0, 25, 80, course);
    }
    run.last = { x: s.x, z: s.z };
    return ev;
  }
  if (run.phase !== 'running') {
    // the lap over (finished or void): the result stays up until they drive well away
    run.last = { x: s.x, z: s.z };
    if (distToLine(course.line, s.x, s.z) > CLOSE_AFTER) { run.phase = 'quit'; run.reason = 'drove off'; ev.push({ type: 'close' }); }
    return ev;
  }
  const t0 = run.t;
  run.t += dt;
  // the gates the step went through: only the one expected next counts, then the one after it from where it was
  // crossed, so a fast car passes any number between two frames, each once and in order
  const gates = course.gates;
  let ax = run.last.x, az = run.last.z, from = 0;
  for (;;) {
    const g = run.next < gates.length ? gates[run.next] : course.finish;
    const f = crossGate(g, ax, az, s.x, s.z);
    if (f === null) break;
    const at = from + (1 - from) * f, t = t0 + at * dt;
    ax = run.last.x + (s.x - run.last.x) * at; az = run.last.z + (s.z - run.last.z) * at;
    from = at;
    if (run.next < gates.length) {
      run.splits.push(t);
      ev.push({ type: 'gate', i: run.next, t });
      run.next++;
      continue;
    }
    run.phase = 'finished';
    run.time = t;
    run.t = t;
    ev.push({ type: 'finish', t });
    record(run, s, t0 + dt, t);
    run.last = { x: s.x, z: s.z };
    return ev;
  }
  // over the finish line with gates still to go: the launch the first time (straight off the grid), early after
  if (run.next < gates.length && crossGate(course.finish, run.last.x, run.last.z, s.x, s.z) !== null) {
    if (!run.launched && run.next === 0) run.launched = true;
    else ev.push({ type: 'early', gate: run.next });
  }
  run.last = { x: s.x, z: s.z };
  record(run, s, run.t);
  run.s = progressAt(s.x, s.z, run.s, 25, 80, course);
  // the section the car has come into (once each, in order)
  const sec = sectionAt(course, run.s);
  if (sec > run.section) { run.section = sec; if (sec > 0) ev.push({ type: 'section', i: sec, name: course.sections[sec].name }); }
  run.tumbling = s.wrecked ? run.tumbling + dt : 0;
  if (run.tumbling >= WRECK_FOR) return voidRun(run, 'wrecked', ev);
  if (distToLine(course.line, s.x, s.z) > OFF_COURSE) return voidRun(run, 'off the course', ev);
  if (run.t >= course.maxTime) return voidRun(run, 'out of time', ev);
  return ev;
}

// The section a distance along the lap is in (index into course.sections)
export function sectionAt(course, s) {
  let i = 0;
  for (let k = 0; k < (course.sections?.length ?? 0); k++) if (s >= course.sections[k].at) i = k;
  return i;
}

// The car's pose at every SAMPLE of the race clock up to `until`, [x, y, z, heading] flat, to the cm and mrad: each
// worked out between the pose of the step before (`run.pose`, at its time) and this one (at `at`), so the samples are
// where the car was at those exact times, whatever the frames' own times were
function record(run, s, at, until = at) {
  const b = { x: s.x, y: s.y ?? 0, z: s.z, h: s.heading ?? 0, t: at }, a = run.pose ?? b;
  const cap = (run.maxSamples ?? MAX_SAMPLES) * 4;
  while (run.sampleAt <= until + 1e-9 && run.track.length < cap) {
    const k = b.t > a.t ? Math.max(0, Math.min(1, (run.sampleAt - a.t) / (b.t - a.t))) : 1;
    run.track.push(r2(a.x + (b.x - a.x) * k), r2(a.y + (b.y - a.y) * k), r2(a.z + (b.z - a.z) * k),
      Math.round(lerpAngle(a.h, b.h, k) * 1000) / 1000);
    run.sampleAt = Math.round((run.sampleAt + SAMPLE) * 1e6) / 1e6;
  }
  run.pose = b;
}

// --- angles ----------------------------------------------------------------------------------------------------------
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// from a toward b by k, the short way round (3.1 to -3.1 goes through π, not through 0)
export const lerpAngle = (a, b, k) => wrapAngle(a + wrapAngle(b - a) * k);

// --- the replay --------------------------------------------------------------------------------------------------------
// The pose a replay's track gives at race time t, into `out` ({ x, y, z, h }), between the samples either side of it;
// before the first sample the first, after the last the last; null for a track with nothing in it
export function ghostAt(track, t, out = {}, dt = SAMPLE) {
  const n = track ? Math.floor(track.length / 4) : 0;
  if (!n) return null;
  const f = Math.max(0, Math.min(n - 1, (Number.isFinite(t) ? t : 0) / dt));
  const i = Math.min(n - 2, Math.floor(f)), k = n === 1 ? 0 : f - Math.max(0, i);
  const a = Math.max(0, i) * 4, b = n === 1 ? a : a + 4;
  out.x = track[a] + (track[b] - track[a]) * k;
  out.y = track[a + 1] + (track[b + 1] - track[a + 1]) * k;
  out.z = track[a + 2] + (track[b + 2] - track[a + 2]) * k;
  out.h = lerpAngle(track[a + 3], track[b + 3], k);
  return out;
}

// Where the ghost is drawn at the clock it's kept to, and how solid (1, fading to 0 over the second after it finished)
export const GHOST_FADE = 1;
export function ghostView(best, t, out = {}) {
  out.show = false;
  if (!best?.track || !Number.isFinite(t) || t > best.t + GHOST_FADE) return out;
  ghostAt(best.track, Math.min(t, best.t), out);
  out.opacity = t <= best.t ? 1 : 1 - (t - best.t) / GHOST_FADE;
  out.show = out.opacity > 0;
  return out;
}
// How much of the ghost to draw with the player's car `d` m from it: none while they overlap (the grid, side by side
// through a corner), coming in over the next few metres, whole from 5.5 m apart
export const ghostNearFade = (d) => Math.max(0, Math.min(1, (d - 2.5) / 3));

// --- along the lap ---------------------------------------------------------------------------------------------------
// The point `s` m along the lap, with the way it runs there ({ x, z, heading })
export function lapPoint(s, course = SPRINT) {
  const L = course.lap, A = course.lapAt;
  s = Math.max(0, Math.min(course.lapLength, s));
  let i = 1;
  while (i < A.length - 1 && A[i] < s) i++;
  const ax = L[i * 2 - 2], az = L[i * 2 - 1], bx = L[i * 2], bz = L[i * 2 + 1], len = A[i] - A[i - 1] || 1, k = (s - A[i - 1]) / len;
  return { x: ax + (bx - ax) * k, z: az + (bz - az) * k, heading: Math.atan2(bx - ax, bz - az) };
}
// The lap's corners: where it turns by more than `min` radians, each { s (m along), x, z, turn (+ left, − right: from
// the heading before to after), heading (after), before }, for the chevrons on their outside and the boards before
// them. Bends close together (within `join` m, the same way) count as one: N Main's kink at Felch is two of 0.15 and
// 0.12 rad 21 m apart, one 0.27 rad kink at 60 m/s.
export function corners(course = SPRINT, min = 0.6, join = 30) {
  const L = course.lap, A = course.lapAt, bends = [];
  for (let i = 1; i < A.length - 1; i++) {
    const h0 = Math.atan2(L[i * 2] - L[i * 2 - 2], L[i * 2 + 1] - L[i * 2 - 1]);
    const h1 = Math.atan2(L[i * 2 + 2] - L[i * 2], L[i * 2 + 3] - L[i * 2 + 1]);
    bends.push({ s: A[i], x: L[i * 2], z: L[i * 2 + 1], turn: wrapAngle(h1 - h0), heading: h1, before: h0 });
  }
  const out = [];
  for (const b of bends) {
    const last = out[out.length - 1];
    if (last && b.s - last.end <= join && Math.sign(b.turn) === Math.sign(last.turn) && Math.abs(b.turn) < 0.6 && Math.abs(last.turn) < 0.6) {
      // (one bend: where the most of it is, from the first's heading in to the last's out)
      if (Math.abs(b.turn) > Math.abs(last.part)) Object.assign(last, { s: b.s, x: b.x, z: b.z, part: b.turn });
      last.turn += b.turn; last.heading = b.heading; last.end = b.s;
    } else out.push({ ...b, end: b.s, part: b.turn });
  }
  return out.filter((c) => Math.abs(c.turn) >= min).map(({ end, part, ...c }) => c);
}

// --- the closed course ------------------------------------------------------------------------------------------------
// While a run is on, the lap's streets are shut to traffic and the cars parked along them taken away (traffic.js
// closeCourse, parked-cars.js keepClear; put back as they were when it ends). A stretch of road is the course's if it
// runs along the lap the whole way, its middle within COURSE_ROAD of the lap's line at every point and running its way
// (either way: both sides of a two-way street): a cross street meeting it at a corner isn't
export const COURSE_ROAD = 7, PARKED_CLEAR = 11; // m from the lap's line
function lapSegmentNear(x, z, course = SPRINT) {
  const L = course.lap;
  let best = { d: Infinity, ux: 0, uz: 0 };
  for (let i = 2; i < L.length; i += 2) {
    const ax = L[i - 2], az = L[i - 1], dx = L[i] - ax, dz = L[i + 1] - az, len = Math.hypot(dx, dz);
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (len * len)));
    const d = Math.hypot(x - ax - dx * k, z - az - dz * k);
    if (d < best.d) best = { d, ux: dx / len, uz: dz / len };
  }
  return best;
}
export function onCourseRoad(ax, az, bx, bz, course = SPRINT) {
  const len = Math.hypot(bx - ax, bz - az);
  if (!(len > 1)) return false;
  const ux = (bx - ax) / len, uz = (bz - az) / len;
  for (const k of [0.1, 0.3, 0.5, 0.7, 0.9]) {
    const n = lapSegmentNear(ax + (bx - ax) * k, az + (bz - az) * k, course);
    if (n.d > COURSE_ROAD || Math.abs(ux * n.ux + uz * n.uz) < 0.94) return false;
  }
  return true;
}
// a parked car's spot along the course (the curbs of the lap's streets)
export const nearCourse = (x, z, course = SPRINT) => lapSegmentNear(x, z, course).d <= (course.parkedClear ?? PARKED_CLEAR);
// (the tests for a course, bound to it, for the systems that take a test of their own)
export const courseTests = (course) => ({ road: (ax, az, bx, bz) => onCourseRoad(ax, az, bx, bz, course), near: (x, z) => nearCourse(x, z, course) });

// --- how far round the lap ----------------------------------------------------------------------------------------------
// How far along the lap (m) the nearest point to (x, z) is, among those from a little behind `hint` to a good way past
// it (so a car on Kingsley at the start is at the start, and at the end at the end)
export function progressAt(x, z, hint = 0, back = 25, ahead = 80, course = SPRINT) {
  const L = course.lap, A = course.lapAt;
  let best = hint, bd = Infinity;
  for (let i = 1; i < A.length; i++) {
    const s0 = A[i - 1], s1 = A[i];
    if (s1 < hint - back || s0 > hint + ahead) continue;
    const ax = L[i * 2 - 2], az = L[i * 2 - 1], dx = L[i * 2] - ax, dz = L[i * 2 + 1] - az, len = s1 - s0;
    let k = ((x - ax) * dx + (z - az) * dz) / (len * len);
    k = Math.max((hint - back - s0) / len, Math.min((hint + ahead - s0) / len, Math.max(0, Math.min(1, k))));
    const d = Math.hypot(x - ax - dx * k, z - az - dz * k);
    if (d < bd) { bd = d; best = s0 + len * k; }
  }
  return best;
}
// Each sample's distance along the lap, never going back (a ghost that stopped or reversed holds where it got to)
export function trackProgress(track, course = SPRINT) {
  const n = Math.floor((track?.length ?? 0) / 4), out = new Float32Array(n);
  let s = 0;
  for (let i = 0; i < n; i++) { s = Math.max(s, progressAt(track[i * 4], track[i * 4 + 2], s, 25, 80, course)); out[i] = s; }
  return out;
}
// When the ghost first got as far round as `s`, from its progress per sample; null past where it ever got
export function timeAtProgress(prog, s, dt = SAMPLE) {
  const n = prog?.length ?? 0;
  if (!n || !(s <= prog[n - 1])) return null;
  if (s <= prog[0]) return 0;
  let lo = 0, hi = n - 1; // prog[lo] < s <= prog[hi]
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (prog[m] < s) lo = m; else hi = m; }
  return (lo + (s - prog[lo]) / (prog[hi] - prog[lo])) * dt;
}
// The live gap: the race clock against when the ghost was where the car is now (< 0 ahead of it), or null
export function liveGap(run, prog) {
  if (run.phase !== 'running' || !prog) return null;
  const at = timeAtProgress(prog, run.s);
  return at === null ? null : run.t - at;
}

// The gap at a gate against the best lap's split there (or the finish against its time): < 0 is ahead
export function splitGap(best, i, t) {
  const at = i >= (best?.splits?.length ?? 0) ? best?.t : best.splits[i];
  return Number.isFinite(at) && Number.isFinite(t) ? t - at : null;
}
// -0.184 → '−0.18' (ahead), 0.425 → '+0.43' (behind); to the tenth for the live gap; '0.00' level
export function formatGap(d, digits = 2) {
  const m = 10 ** digits, r = Math.round(Math.abs(d) * m) / m;
  const body = r >= 60 ? formatTime(r) : r.toFixed(digits);
  return r === 0 ? (0).toFixed(digits) : `${d < 0 ? '−' : '+'}${body}`;
}
// The medal a time earns on a course: 'gold', 'silver', 'bronze' or null
export function medalFor(course, t) {
  const m = course?.medals;
  if (!m || !Number.isFinite(t)) return null;
  return t <= m.gold ? 'gold' : t <= m.silver ? 'silver' : t <= m.bronze ? 'bronze' : null;
}

// The best kept (save course.key), checked whole, as anything read back from storage must be: null if it isn't one of
// this course's (missing, another course's or layout's, or not what a save writes), else { t, splits, car, track, at }.
// A best whose time and splits are good but whose track isn't (an older format, cut short, a number gone wrong) keeps
// its time to beat with no ghost (`track: null`). (The sprint's records from before there were two courses carry no
// course id: they're the sprint's.)
export function parseBest(stored, course = SPRINT) {
  if (!stored || typeof stored !== 'object' || stored.v !== course.v) return null;
  if ((stored.course ?? 'sprint') !== course.id) return null;
  const { t, splits } = stored;
  if (!(Number.isFinite(t) && t > 0 && t <= course.maxTime)) return null;
  if (!Array.isArray(splits) || splits.length !== course.gates.length) return null;
  for (let i = 0; i < splits.length; i++) if (!(Number.isFinite(splits[i]) && splits[i] > (i ? splits[i - 1] : 0) && splits[i] < t)) return null;
  const tr = stored.track;
  const n = Array.isArray(tr) && tr.length % 4 === 0 ? tr.length / 4 : 0;
  const fits = (stored.f ?? REPLAY_F) === REPLAY_F && (stored.dt ?? SAMPLE) === SAMPLE && n >= 2 && n <= course.maxSamples
    && Math.abs((n - 1) * SAMPLE - t) <= SAMPLE + 1e-6 && tr.every(Number.isFinite);
  const car = stored.car && typeof stored.car.kind === 'string' ? { kind: stored.car.kind, hex: Number(stored.car.hex) || 0 } : null;
  return { t, splits: splits.slice(), car, track: fits ? tr : null, at: Number(stored.at) || 0 };
}
// (the time to beat only, for what doesn't need the replay)
export const keptBest = (stored, course = SPRINT) => parseBest(stored, course);

// What to keep after a run: a finished lap faster than the best (or the first), else null. Only a finished lap gets
// here clean: anything void or quit never does, and a slower one leaves the best as it was.
export function bestAfter(stored, run, car = null, course = SPRINT) {
  if (run.phase !== 'finished' || !Number.isFinite(run.time)) return null;
  const was = parseBest(stored, course);
  if (was && was.t <= run.time) return null;
  return { v: course.v, course: course.id, f: REPLAY_F, dt: SAMPLE, t: run.time, splits: run.splits.slice(), car,
    track: run.track.slice(0, course.maxSamples * 4), at: Date.now() };
}

// 43.217 s → '43.21', 63.5 → '1:03.50' (hundredths cut, not rounded, as a race clock shows them)
export function formatTime(t) {
  const cs = Math.max(0, Math.floor(t * 100 + 1e-6));
  const m = Math.floor(cs / 6000), s = Math.floor(cs / 100) % 60, c = cs % 100;
  const sc = `${m ? String(s).padStart(2, '0') : s}.${String(c).padStart(2, '0')}`;
  return m ? `${m}:${sc}` : sc;
}
