// Kerrytown Night Run's people (Web/js/night-run-crowd-plan.js): the crowd's places along the course, their cheering, and
// the starter's performance on the line, her dodge and where she stands: node --test Assets/Tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CROWD_MAX, ROAD_CLEAR, SPACING, LANE, DODGE, STATION, planSpectators, StarterBrain, spectatorPose, makePose,
  cheerTarget, stepCheer, dodgeDecision, courseFrame, alongOf, latOf, inGridLane, ACT
} from '../../Web/js/night-run-crowd-plan.js';
import { NIGHT_RUN as C, lapPoint, distToLine } from '../../Web/js/night-run-course.js';
import { GEO } from '../../Web/js/city-geodata.js';
import { blockAt } from '../../Web/js/city-config.js';

const onSidewalk = (x, z) => { const b = blockAt(x, z); return !!b && !(b.park > 0.6 && !b.median); };
const PLAN = planSpectators(C, { roads: GEO.roads, onSidewalk });
const DT = 1 / 60;
const F = courseFrame(C);

// How far (x, z) is inside the nearest street's edge, of every street in town (> 0: on the road)
function onRoadBy(x, z) {
  let best = -Infinity;
  for (const r of GEO.roads) {
    const L = r[5], half = r[1] / 2;
    for (let i = 2; i < L.length; i += 2) {
      const ax = L[i - 2], az = L[i - 1], dx = L[i] - ax, dz = L[i + 1] - az, len2 = dx * dx + dz * dz;
      if (Math.min(ax, L[i]) > x + 40 || Math.max(ax, L[i]) < x - 40 || Math.min(az, L[i + 1]) > z + 40 || Math.max(az, L[i + 1]) < z - 40) continue;
      const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
      best = Math.max(best, half - Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
  }
  return best;
}

test('the crowd: 90 to the cap, on the sidewalks, at least 7 m off the lap and 0.7 m apart', () => {
  const { people, flares, groups } = PLAN;
  assert.ok(people.length >= 90 && people.length <= CROWD_MAX, `${people.length} spectators`);
  for (const p of people) {
    const d = distToLine(C.lap, p.x, p.z);
    assert.ok(d >= ROAD_CLEAR, `${p.zone} spectator at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} is ${d.toFixed(2)} m off the lap`);
    const r = onRoadBy(p.x, p.z);
    assert.ok(r < 0, `${p.zone} spectator at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} is ${r.toFixed(2)} m into a street`);
    assert.ok(onSidewalk(p.x, p.z), `${p.zone} spectator at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} isn't on a sidewalk`);
    assert.ok(Number.isFinite(p.face));
  }
  let closest = Infinity;
  for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) closest = Math.min(closest, Math.hypot(people[i].x - people[j].x, people[i].z - people[j].z));
  assert.ok(closest >= SPACING, `two spectators ${closest.toFixed(2)} m apart`);
  // the flares on the ground at the crowd's edges, off the road too
  assert.ok(flares.length >= 4 && flares.length <= 12, `${flares.length} flares`);
  for (const f of flares) {
    assert.ok(distToLine(C.lap, f.x, f.z) >= ROAD_CLEAR && onRoadBy(f.x, f.z) < 0, `a flare in the road at ${f.x.toFixed(1)}, ${f.z.toFixed(1)}`);
  }
  // every group's people are in it
  assert.equal(groups.reduce((n, g) => n + g.members.length, 0), people.length);
});

test('the crowd stands where the race is: Kingsley by the line (dense), N Fifth by the market, the Depot\'s outside', () => {
  const by = {};
  for (const p of PLAN.people) (by[p.zone] ||= []).push(p);
  assert.ok(by.Start.length >= 40, `${by.Start.length} by the start`);
  assert.ok(by.Market.length >= 25, `${by.Market.length} by the market`);
  assert.ok((by.Depot?.length ?? 0) + (by['Depot Main']?.length ?? 0) >= 12, 'at the Depot');
  const f = C.finish;
  for (const p of by.Start) assert.ok(Math.abs(p.x - f.x) < 45 && Math.abs(p.z - f.z) < 12, `start spectator at ${p.x}, ${p.z}`);
  for (const p of by.Market) assert.ok(p.x > 190 && p.x < 226 && p.z > -568 && p.z < -438, `market spectator at ${p.x}, ${p.z}`);
  for (const p of [...by.Depot, ...by['Depot Main']]) assert.ok(p.x > 94 && p.x < 132 && p.z > -1080 && p.z < -1030, `depot spectator at ${p.x}, ${p.z}`);
  // both sidewalks of Kingsley and of Fifth
  assert.ok(by.Start.some((p) => latOf(F, p.x, p.z) > 0) && by.Start.some((p) => latOf(F, p.x, p.z) < 0));
  assert.ok(by.Market.some((p) => p.x < 205) && by.Market.some((p) => p.x > 210));
  // a varied crowd: both sexes, heights, builds, clothes, phones up, every kind of cheer
  const ps = PLAN.people;
  assert.ok(ps.some((p) => p.female) && ps.some((p) => !p.female));
  assert.ok(new Set(ps.map((p) => p.seed)).size === ps.length, 'everyone looks different');
  assert.ok(ps.filter((p) => p.phone >= 0).length >= 10, 'phones up');
  assert.ok(new Set(ps.flatMap((p) => p.acts)).size === Object.keys(ACT).length);
});

test('the crowd keeps out of the roads with no map data too, and takes the caller\'s spots', () => {
  const spots = [{ x: 150, z: -592, count: 4 }, { x: 130, z: -578, count: 4 }]; // (the second in the middle of Kingsley)
  const plan = planSpectators(C, { spots });
  assert.ok(plan.people.length <= CROWD_MAX);
  for (const p of plan.people) assert.ok(distToLine(C.lap, p.x, p.z) >= ROAD_CLEAR);
  assert.ok(plan.people.some((p) => p.zone === 'Spot' && Math.hypot(p.x - 150, p.z + 592) < 3));
  assert.ok(!plan.people.some((p) => Math.hypot(p.x - 130, p.z + 578) < 3), 'nobody in the road');
});

test('the same seed, the same crowd; another seed, another', () => {
  const a = planSpectators(C, { roads: GEO.roads, onSidewalk, seed: 11 });
  const b = planSpectators(C, { roads: GEO.roads, onSidewalk, seed: 11 });
  const c = planSpectators(C, { roads: GEO.roads, onSidewalk, seed: 12 });
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.people.map((p) => [p.x, p.z]), c.people.map((p) => [p.x, p.z]));
  // and their poses
  const pa = makePose(), pb = makePose();
  for (let t = 0; t < 5; t += 0.37) {
    spectatorPose(a.people[3], t, 0.7, 0.2, pa); spectatorPose(b.people[3], t, 0.7, 0.2, pb);
    assert.deepEqual(pa, pb);
  }
});

// --- the cheering ---------------------------------------------------------------------------------------------------
test('cheering rises with a fast car close by and dies away after it', () => {
  const x = 140, z = -586;
  const fast = (d) => [{ x: x + d, z, speed: 30, heading: Math.PI / 2 }];
  assert.ok(cheerTarget(x, z, fast(6)) > 0.9);
  assert.ok(cheerTarget(x, z, fast(6)) > cheerTarget(x, z, [{ x: x + 6, z, speed: 4, heading: 0 }]));
  assert.ok(cheerTarget(x, z, [{ x: x + 6, z, speed: 4, heading: 0 }]) > cheerTarget(x, z, [{ x: x + 6, z, speed: 0, heading: 0 }]));
  assert.ok(cheerTarget(x, z, fast(15)) < cheerTarget(x, z, fast(6)));
  assert.equal(cheerTarget(x, z, fast(45)), 0);
  assert.equal(cheerTarget(x, z, []), 0);
  // a car going by at 30 m/s: up quick, then down slow
  let e = 0, peak = 0, peakAt = 0;
  const trace = [];
  for (let t = 0; t < 12; t += DT) {
    const cx = x - 60 + 30 * t;
    e = stepCheer(e, cheerTarget(x, z, [{ x: cx, z: z + 8, speed: 30, heading: Math.PI / 2 }]), DT);
    if (e > peak) { peak = e; peakAt = t; }
    trace.push(e);
  }
  assert.ok(peak > 0.75, `peak ${peak}`);
  assert.ok(peakAt > 1.6 && peakAt < 2.6, `peaks as it passes (${peakAt.toFixed(2)} s)`);
  const after = trace.slice(Math.ceil((peakAt + 1.2) / DT));
  for (let i = 1; i < after.length; i++) assert.ok(after[i] <= after[i - 1] + 1e-12, 'dies away steadily');
  assert.ok(trace[trace.length - 1] < 0.15, `still ${trace[trace.length - 1]} long after`);
});

test('a spectator\'s pose moves smoothly through their cheers and as the excitement comes and goes', () => {
  const pose = makePose(), was = [[0, 0, 0], [0, 0, 0]];
  for (const p of PLAN.people.slice(0, 30)) {
    let first = true, maxStep = 0;
    for (let t = 0; t < 20; t += DT) {
      const e = 0.5 + 0.5 * Math.sin(t * 0.9);
      spectatorPose(p, t, e, 0.8 * Math.sin(t * 0.5), pose);
      for (let i = 0; i < 2; i++) {
        for (const v of pose.hands[i]) assert.ok(Number.isFinite(v));
        if (!first) maxStep = Math.max(maxStep, Math.hypot(pose.hands[i][0] - was[i][0], pose.hands[i][1] - was[i][1], pose.hands[i][2] - was[i][2]));
        was[i][0] = pose.hands[i][0]; was[i][1] = pose.hands[i][1]; was[i][2] = pose.hands[i][2];
      }
      assert.ok(pose.hop >= 0 && pose.hop < 0.2);
      first = false;
    }
    assert.ok(maxStep < 0.12, `a hand jumps ${maxStep.toFixed(3)} m in a frame`);
  }
});

// --- the starter ----------------------------------------------------------------------------------------------------
const G = C.grid;
// the field: the player in the south lane, a rival in the north, from the grid at `accel` m/s² to 40 m/s along the lap
function field(n = 2, accel = 9) {
  const cars = [], s = [];
  for (let k = 0; k < n; k++) {
    const lat = k % 2 ? LANE.offset : -LANE.offset;
    cars.push({ x: 0, z: 0, speed: 0, heading: G.heading, lat, a: accel * (1 - 0.04 * k), back: Math.floor(k / 2) * 7 });
    s.push(alongOf(F, G.x, G.z) - Math.floor(k / 2) * 7);
  }
  const place = () => cars.forEach((c, k) => {
    const p = lapPoint(s[k], C);
    c.x = p.x + Math.cos(p.heading) * c.lat; c.z = p.z - Math.sin(p.heading) * c.lat; c.heading = p.heading;
  });
  place();
  return { cars, go: (dt) => { cars.forEach((c, k) => { c.speed = Math.min(40, c.speed + c.a * dt); s[k] += c.speed * dt; }); place(); }, s };
}
// a whole start for the starter: the reveal, 3 2 1, GO and the launch; `each(b, t)` every frame (t from GO)
function runStart(b, cars, each, { reveal = 2, race = 14, launch } = {}) {
  b.setPhase('reveal');
  for (let t = 0; t < reveal; t += DT) { b.step(DT, cars.cars); each?.(b, -10); }
  for (const n of [3, 2, 1]) { b.setPhase('countdown', { count: n }); for (let t = 0; t < 1; t += DT) { b.step(DT, cars.cars); each?.(b, -1); } }
  b.setPhase('go');
  let t = 0;
  for (; t < race; t += DT) {
    if (t > 0.1) b.setPhase('running');
    (launch || cars.go)(DT);
    b.step(DT, cars.cars);
    each?.(b, t);
  }
  return t;
}
const handStep = (a, b) => Math.max(...[0, 1].map((i) => Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1], a[i][2] - b[i][2])));
const copyHands = (h) => h.map((v) => v.slice());

test('the starter stands on the centre line a few metres past the finish, facing the grid', () => {
  const b = new StarterBrain(C);
  const f = C.finish;
  assert.ok(Math.abs(latOf(F, b.x, b.z)) < 0.01);
  const past = alongOf(F, b.x, b.z) - alongOf(F, f.x, f.z);
  assert.ok(past > 2 && past < 8, `${past} m past the line`);
  const toGrid = Math.atan2(G.x - b.x, G.z - b.z);
  assert.ok(Math.abs(Math.atan2(Math.sin(b.heading - toGrid), Math.cos(b.heading - toGrid))) < 0.2, 'facing the grid');
  // and her place on the curb is off the road and out of the lanes
  assert.ok(latOf(F, b.curb.x, b.curb.z) > 4.75 && !inGridLane(latOf(F, b.curb.x, b.curb.z)));
});

test('her performance is continuous: no jump in her hands between frames, through every change of phase', () => {
  const b = new StarterBrain(C), cars = field();
  let last = null, lastKey = b.key, maxStep = 0, maxSwitch = 0, worstAt = '';
  const keys = new Set();
  const each = (br, t) => {
    const h = br.pose.hands;
    for (const v of h.flat()) assert.ok(Number.isFinite(v));
    if (last) {
      const d = handStep(last, h);
      if (d > maxStep) { maxStep = d; worstAt = `${br.key} at ${t.toFixed(2)}`; }
      if (br.key !== lastKey) maxSwitch = Math.max(maxSwitch, d);
    }
    keys.add(br.key);
    last = copyHands(h); lastKey = br.key;
  };
  runStart(b, cars, each, { race: 22 });
  // the winner coming in to the line, the finish, then a retry from the grid
  const c = cars.cars[0];
  Object.assign(c, { x: 60, z: -580.2, heading: 1.55, speed: 30 });
  cars.cars[1].x = 400; cars.cars[1].speed = 0;
  b.tGo = 40;
  for (let t = 0; t < 2.2; t += DT) { c.x += c.speed * DT; b.step(DT, cars.cars); each(b, 40 + t); }
  b.setPhase('finished');
  for (let t = 0; t < 8; t += DT) { c.speed = Math.max(0, c.speed - 12 * DT); c.x += c.speed * DT; b.step(DT, cars.cars); each(b, 50 + t); }
  const again = field();
  runStart(b, again, each, { race: 3 });
  for (const k of ['idle', 'count3', 'count2', 'count1', 'go', 'walk', 'watch', 'wavein', 'finish']) assert.ok(keys.has(k), `never played ${k}`);
  assert.ok(maxStep < 0.17, `a hand jumps ${maxStep.toFixed(3)} m in a frame (${worstAt})`);
  assert.ok(maxSwitch < 0.06, `a change of pose jumps ${maxSwitch.toFixed(3)} m`);
});

test('from GO + 0.5 s she is off both grid lanes while the field goes by, and crosses to the curb only behind it', () => {
  for (const [n, accel] of [[2, 9], [2, 5], [4, 8], [6, 7]]) {
    const b = new StarterBrain(C), cars = field(n, accel);
    let crossed = false;
    runStart(b, cars, (br, t) => {
      if (t < 0.5) return;
      const lat = latOf(F, br.x, br.z), a = alongOf(F, br.x, br.z);
      const coming = cars.cars.filter((c) => alongOf(F, c.x, c.z) < a + 4);
      if (coming.length) assert.ok(!inGridLane(lat), `${n} cars: in a lane (lat ${lat.toFixed(2)}) at GO + ${t.toFixed(2)} s with a car still to pass`);
      if (inGridLane(lat)) crossed = true;
    }, { race: 16 });
    assert.ok(crossed, 'she went over to the curb');
    assert.equal(b.dives, 0, 'no car in its lane sent her diving');
    assert.equal(b.station, 'curb');
    assert.ok(Math.hypot(b.x - b.curb.x, b.z - b.curb.z) < 0.1, 'at her place on the curb');
  }
});

test('she dodges a car aimed at her within 3 m, not one passing 3.5 m away', () => {
  const o = {};
  const at = (x, z) => ({ x, z });
  const s = at(134.5, -577.8), h = F.heading, fx = Math.sin(h), fz = Math.cos(h), lx = Math.cos(h), lz = -Math.sin(h);
  // aimed at her, 2.5 m off at a crawl and 12 m off at speed
  for (const [d, v] of [[2.5, 4], [2.9, 1.5], [12, 25], [20, 30]]) {
    assert.ok(dodgeDecision(s.x, s.z, [{ x: s.x - fx * d, z: s.z - fz * d, speed: v, heading: h }], o).dodge, `${d} m at ${v} m/s`);
    // across the car's way
    const across = Math.abs(Math.sin(o.heading - h));
    assert.ok(across > 0.99, 'dives across its path');
  }
  // a little off her, still aimed at her body
  assert.ok(dodgeDecision(s.x, s.z, [{ x: s.x - fx * 2.6 + lx * 0.8, z: s.z - fz * 2.6 + lz * 0.8, speed: 6, heading: h }], o).dodge);
  // passing 3.5 m away, at any point of its pass, fast or slow; or 2.3 m (a grid lane), or stood still 2 m off; or gone by
  for (const off of [3.5, -3.5, LANE.offset, -LANE.offset]) for (const v of [3, 15, 40]) for (let a = -40; a <= 6; a += 0.5) {
    const c = { x: s.x + fx * a + lx * off, z: s.z + fz * a + lz * off, speed: v, heading: h };
    assert.ok(!dodgeDecision(s.x, s.z, [c], o).dodge, `dodged a car ${off} m off at ${a} m, ${v} m/s`);
  }
  assert.ok(!dodgeDecision(s.x, s.z, [{ x: s.x - fx * 2, z: s.z - fz * 2, speed: 0, heading: h }], o).dodge, 'a car stood still');
  assert.ok(!dodgeDecision(s.x, s.z, [{ x: s.x + fx * 2, z: s.z + fz * 2, speed: 10, heading: h }], o).dodge, 'a car gone by');
  // aimed at her but far off yet (more than the horizon away)
  assert.ok(!dodgeDecision(s.x, s.z, [{ x: s.x - fx * 30, z: s.z - fz * 30, speed: 20, heading: h }], o).dodge);
});

test('dodging, she dives clear of the car\'s path (away from the other car), then gets up and goes back', () => {
  const b = new StarterBrain(C);
  b.setPhase('reveal');
  const h = F.heading, fx = Math.sin(h), fz = Math.cos(h);
  const x0 = b.x, z0 = b.z;
  // a car straight at her down the centre line, another in the north lane beside it
  const car = { x: b.x - fx * 15, z: b.z - fz * 15, speed: 20, heading: h };
  const lx = Math.cos(h), lz = -Math.sin(h);
  const other = { x: car.x + lx * 2.3 - fx * 3, z: car.z + lz * 2.3 - fz * 3, speed: 20, heading: h };
  let dived = -1, minClear = Infinity, maxStep = 0, px = b.x, pz = b.z;
  for (let t = 0; t < 6; t += DT) {
    for (const c of [car, other]) { c.x += fx * c.speed * DT; c.z += fz * c.speed * DT; }
    b.step(DT, [car, other]);
    if (b.diveTime >= 0 && dived < 0) dived = t;
    maxStep = Math.max(maxStep, Math.hypot(b.x - px, b.z - pz)); px = b.x; pz = b.z;
    // when the car's body goes past her, how far off its line she is
    const a = (b.x - car.x) * fx + (b.z - car.z) * fz;
    if (Math.abs(a) < 2.5) minClear = Math.min(minClear, Math.abs((b.x - car.x) * lx + (b.z - car.z) * lz));
  }
  assert.ok(dived >= 0 && dived < 0.4, `dived at ${dived}`);
  assert.ok(minClear > 1.4, `only ${minClear.toFixed(2)} m off the car's line as it passed`);
  assert.ok(latOf(F, b.x, b.z) < 0 || Math.hypot(b.x - x0, b.z - z0) < 0.2, 'went the side away from the other car (south), or is back');
  assert.ok(maxStep <= DODGE.speed * DT + 1e-9, 'no teleport');
  assert.equal(b.diveTime, -1, 'back on her feet');
  assert.ok(Math.hypot(b.x - x0, b.z - z0) < 0.2, 'and back on her mark');
  assert.equal(b.dives, 1);
  // her arms are the dive's while she's down, hers again after
  assert.equal(b.armWeight, 1);
});

test('the starter is the same every time for the same race', () => {
  const run = () => {
    const b = new StarterBrain(C), cars = field(3, 8), out = [];
    runStart(b, cars, (br) => out.push(br.x, br.z, br.heading, ...br.pose.hands.flat()), { race: 8 });
    return out;
  };
  assert.deepEqual(run(), run());
});

test('the pure parts cost little each frame (120 spectators, the starter, 6 cars)', () => {
  const b = new StarterBrain(C), cars = field(6, 8), pose = makePose(), people = PLAN.people;
  const e = new Float64Array(people.length);
  const frame = (t) => {
    cars.go(DT);
    b.step(DT, cars.cars);
    for (let i = 0; i < people.length; i++) {
      const p = people[i];
      e[i] = stepCheer(e[i], cheerTarget(p.x, p.z, cars.cars), DT);
      spectatorPose(p, t, e[i], 0.3, pose);
    }
  };
  b.setPhase('go');
  for (let k = 0; k < 600; k++) frame(k * DT); // warm
  const N = 1200, t0 = performance.now();
  for (let k = 0; k < N; k++) frame(k * DT);
  const us = ((performance.now() - t0) / N) * 1000;
  console.log(`[night-run-crowd] pure parts: ${us.toFixed(1)} µs a frame for ${people.length} spectators + the starter`);
  assert.ok(us < 1000, `${us} µs a frame`);
});

test('the stations and lanes', () => {
  assert.ok(STATION.curbLat - LANE.offset > DODGE.near, 'on the curb, a car in the north lane goes by more than 3 m off');
  assert.ok(!inGridLane(0) && inGridLane(LANE.offset) && inGridLane(-LANE.offset) && !inGridLane(STATION.curbLat));
});
