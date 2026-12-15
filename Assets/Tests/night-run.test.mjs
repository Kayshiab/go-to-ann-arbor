// Kerrytown Night Run's rules (Web/js/night-run-course.js), checked without a browser: node --test Assets/Tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COURSE, COURSE_V, COUNTDOWN, MAX_TIME, OFF_COURSE, crossGate, distToLine, lineLength, createRun, stepRun,
  keptBest, bestAfter, formatTime
} from '../../Web/js/night-run-course.js';
import { GEO } from '../../Web/js/city-geodata.js';

const DT = 1 / 60;
const allGates = [...COURSE.gates, COURSE.finish];

// a path through points at a steady speed, as the car's pose after each step of dt
function* drive(points, speed, dt = DT) {
  let [x, z] = points[0];
  for (let i = 1; i < points.length; i++) {
    const [tx, tz] = points[i];
    for (;;) {
      const d = Math.hypot(tx - x, tz - z), step = speed * dt;
      if (d <= step) { x = tx; z = tz; break; }
      x += (tx - x) / d * step; z += (tz - z) / d * step;
      yield { x, z };
    }
  }
  yield { x, z };
}
const pose = (p, extra = {}) => ({ dt: DT, x: p.x, z: p.z, y: 0, heading: 0, inCar: true, wrecked: false, ...extra });
// the countdown run out on the grid: the run ready to race
function started() {
  const run = createRun(), g = COURSE.grid, ev = [];
  for (let i = 0; i < Math.ceil(COUNTDOWN / DT) + 2 && run.phase === 'countdown'; i++) ev.push(...stepRun(run, pose(g)));
  return { run, ev };
}
function race(run, points, speed = 15, extra = () => ({})) {
  const ev = [];
  for (const p of drive(points, speed)) {
    ev.push(...stepRun(run, pose(p, extra(p))));
    if (run.phase !== 'running') break;
  }
  return ev;
}
const G = COURSE.grid;
// the lap as driven: grid, the four corners, back over the line
const LAP = [[G.x, G.z], [209, -575.5], [207.5, -541], [205, -500], [203.5, -455], [201, -394], [101.5, -397.5], [107.5, -578.5], [140, -577.5]];

// --- the course against the map ----------------------------------------------------------------------------------
function nearestOnStreet(name, x, z) {
  let best = { d: Infinity };
  for (const [n, , dir, , , L] of GEO.roads) {
    if (n !== name) continue;
    for (let i = 2; i < L.length; i += 2) {
      const ax = L[i - 2], az = L[i - 1], dx = L[i] - ax, dz = L[i + 1] - az, len2 = dx * dx + dz * dz;
      const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
      const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d < best.d) best = { d, dir, heading: Math.atan2(dx, dz) };
    }
  }
  return best;
}
const angleOff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

test('every gate and the grid sit on their street, across it', () => {
  for (const g of [...allGates, { ...COURSE.grid, street: 'E Kingsley St', name: 'grid' }]) {
    const n = nearestOnStreet(g.street, g.x, g.z);
    assert.ok(n.d < 3, `${g.name} is ${n.d.toFixed(1)} m from ${g.street}`);
    // the gate faces along the street, one way or the other
    assert.ok(Math.min(angleOff(g.heading, n.heading), angleOff(g.heading, n.heading + Math.PI)) < 0.12, `${g.name} isn't across ${g.street}`);
  }
});

test('N Fifth is driven the one way it goes', () => {
  for (const g of COURSE.gates.filter((g) => g.street === 'N Fifth Ave')) {
    const n = nearestOnStreet(g.street, g.x, g.z);
    assert.equal(n.dir, 1);
    assert.ok(angleOff(g.heading, n.heading) < 0.12, `${g.name} runs against Fifth's one way`);
  }
});

test('the Catherine gate is east of Detroit St, so a cut down Detroit misses it', () => {
  assert.ok(COURSE.gates[2].x - COURSE.gates[2].half > 133 + 10);
});

test('the lap is about 565 m and every gate is on its line', () => {
  const len = lineLength(COURSE.line);
  assert.ok(len > 540 && len < 590, `lap ${len.toFixed(0)} m`);
  for (const g of allGates) assert.ok(distToLine(COURSE.line, g.x, g.z) < 3, g.name);
});

// --- a gate's line ---------------------------------------------------------------------------------------------------
test('crossGate: forwards counts at the right share of the move', () => {
  const g = { x: 0, z: 0, heading: 0, half: 5 }; // facing south (+z)
  assert.equal(crossGate(g, 0, -3, 0, 1), 0.75);
  assert.equal(crossGate(g, 2, -1, 2, 1), 0.5);
});
test('crossGate: backwards, outside the posts, short of it or already past: nothing', () => {
  const g = { x: 0, z: 0, heading: 0, half: 5 };
  assert.equal(crossGate(g, 0, 1, 0, -3), null);
  assert.equal(crossGate(g, 6, -1, 6, 1), null);
  assert.equal(crossGate(g, 0, -3, 0, -0.01), null);
  assert.equal(crossGate(g, 0, 0, 0, 2), null); // stopped on the line last step: counted then, not again
  assert.equal(crossGate(g, 0, -2, 0, 0), 1); // stopping exactly on it counts
});
test('crossGate: a fast car passing it between two frames is caught', () => {
  const g = COURSE.gates[0];
  // 60 m in one step, about 2700 mph at 50 ms: still crossed, once
  assert.ok(crossGate(g, 208.5, -580, 208, -520) !== null);
});

// --- the run ---------------------------------------------------------------------------------------------------------
test('countdown: 3, 2, 1 then GO after 3 s, the clock still at 0', () => {
  const run = createRun(), ev = [];
  let steps = 0;
  while (run.phase === 'countdown') { ev.push(...stepRun(run, pose(G))); steps++; }
  assert.deepEqual(ev.map((e) => e.n ?? e.type), [3, 2, 1, 'go']);
  assert.ok(Math.abs(steps * DT - COUNTDOWN) <= DT + 1e-9);
  assert.equal(run.t, 0);
  assert.equal(run.phase, 'running');
});

test('a clean lap finishes in its length over its speed, splits rising, each gate once', () => {
  const { run } = started();
  const ev = race(run, LAP, 15);
  assert.equal(run.phase, 'finished');
  assert.deepEqual(ev.filter((e) => e.type === 'gate').map((e) => e.i), [0, 1, 2, 3]);
  assert.equal(ev.filter((e) => e.type === 'finish').length, 1);
  assert.equal(ev.filter((e) => e.type === 'early').length, 0, 'the launch over the line is not an early finish');
  for (let i = 1; i < run.splits.length; i++) assert.ok(run.splits[i] > run.splits[i - 1]);
  // the path's length from the grid to the finish line, at 15 m/s, to within a frame
  let d = 0;
  for (let i = 1; i < LAP.length - 1; i++) d += Math.hypot(LAP[i][0] - LAP[i - 1][0], LAP[i][1] - LAP[i - 1][1]);
  const lastLeg = LAP[LAP.length - 2];
  d += Math.hypot(COURSE.finish.x - lastLeg[0], COURSE.finish.z - lastLeg[1]);
  assert.ok(Math.abs(run.time - d / 15) < DT * 2, `time ${run.time.toFixed(3)} for ${(d / 15).toFixed(3)}`);
});

test('the clock only goes forward, by the steps given it', () => {
  const { run } = started();
  let was = run.t;
  for (const p of drive(LAP.slice(0, 3), 20)) {
    stepRun(run, pose(p, { dt: DT * (0.5 + Math.random()) }));
    assert.ok(run.t >= was);
    was = run.t;
  }
  // a stall (a hidden tab) counts as a quarter second at most
  const t = run.t;
  stepRun(run, pose({ x: 207.5, z: -541 }, { dt: 9 }));
  assert.ok(run.t - t <= 0.25 + 1e-9);
});

test('the time of a gate is between frames, not at the frame after it', () => {
  const { run } = started();
  // one 0.05 s step from 1 m short of G1 to 1 m past it: crossed half way through
  const g = COURSE.gates[0];
  run.next = 0;
  run.last = { x: g.x, z: g.z - 1 };
  const ev = stepRun(run, pose({ x: g.x, z: g.z + 1 }, { dt: 0.05 }));
  const gate = ev.find((e) => e.type === 'gate');
  assert.ok(gate && Math.abs(gate.t - 0.025) < 1e-6, JSON.stringify(ev));
});

test('gates only count in order: G3 before G2 does nothing', () => {
  const { run } = started();
  race(run, LAP.slice(0, 3), 15); // through G1 only
  assert.equal(run.next, 1);
  const g3 = COURSE.gates[2];
  run.last = { x: g3.x + 2, z: g3.z };
  const ev = stepRun(run, pose({ x: g3.x - 2, z: g3.z }));
  assert.equal(ev.filter((e) => e.type === 'gate').length, 0);
  assert.equal(run.next, 1);
});

test('a gate driven through backwards is not credited', () => {
  const { run } = started();
  race(run, LAP.slice(0, 2), 15); // to the Fifth & Kingsley corner, G1 not yet
  const g1 = COURSE.gates[0];
  run.last = { x: g1.x, z: g1.z + 3 };
  stepRun(run, pose({ x: g1.x, z: g1.z - 3 })); // north through it, against the lap
  assert.equal(run.next, 0);
});

test('over the finish with gates to go: an early notice, no finish', () => {
  const { run } = started();
  race(run, LAP.slice(0, 3), 15); // launch over the line, then G1
  const f = COURSE.finish;
  run.last = { x: f.x - 2, z: f.z };
  const ev = stepRun(run, pose({ x: f.x + 2, z: f.z }));
  assert.deepEqual(ev, [{ type: 'early', gate: 1 }]);
  assert.equal(run.phase, 'running');
});

test('the Detroit St cut (Fifth to Catherine at Fourth) is void: off the course', () => {
  const { run } = started();
  const cut = [...LAP.slice(0, 4), [203.5, -473], [189, -471], [139, -405], [133, -396], [101.5, -397.5]];
  const ev = race(run, cut, 15);
  assert.equal(run.phase, 'void');
  assert.equal(run.reason, 'off the course');
  assert.ok(!ev.some((e) => e.type === 'gate' && e.i === 2));
});

test('off the course: void the moment the car is past the limit, not before', () => {
  const { run } = started();
  race(run, LAP.slice(0, 2), 15);
  const at = { x: 209, z: -575.5 };
  // out across Kingsley's far side, east, a metre at a time
  for (let dx = 1; dx < OFF_COURSE + 5 && run.phase === 'running'; dx++) stepRun(run, pose({ x: at.x + dx, z: at.z }));
  assert.equal(run.phase, 'void');
  assert.ok(distToLine(COURSE.line, run.last.x, run.last.z) > OFF_COURSE);
});

test('a teleport (a jump of more than 25 m) quits the run, in any phase', () => {
  for (const phase of ['countdown', 'running', 'finished']) {
    const run = phase === 'countdown' ? createRun() : started().run;
    if (phase === 'finished') race(run, LAP, 20);
    if (phase === 'countdown') stepRun(run, pose(G));
    const from = run.last ?? G;
    const ev = stepRun(run, pose({ x: from.x + 26, z: from.z }));
    assert.deepEqual(ev, [{ type: 'quit', reason: 'teleported' }], phase);
    assert.equal(run.phase, 'quit');
  }
});

test('out of the car (on foot, another vehicle) quits the run', () => {
  const { run } = started();
  const ev = stepRun(run, pose(G, { inCar: false }));
  assert.deepEqual(ev, [{ type: 'quit', reason: 'left the car' }]);
  assert.deepEqual(stepRun(run, pose(G)), [], 'nothing after a quit');
});

test('a wreck (thrown about 1.5 s) voids the lap; a hop off a curb does not; so does running out of time', () => {
  let { run } = started();
  // a 0.3 s hop, twice, with driving between: still racing
  for (const n of [18, 18]) {
    for (let i = 0; i < n; i++) stepRun(run, pose({ x: G.x + 1, z: G.z }, { wrecked: true }));
    stepRun(run, pose({ x: G.x + 1.2, z: G.z }));
  }
  assert.equal(run.phase, 'running');
  for (let i = 0; i < 95 && run.phase === 'running'; i++) stepRun(run, pose({ x: G.x + 1, z: G.z }, { wrecked: true }));
  assert.equal(run.reason, 'wrecked');
  ({ run } = started());
  ({ run } = started());
  let n = 0;
  while (run.phase === 'running' && n++ < 1e6) stepRun(run, pose({ x: G.x + 2, z: G.z }, { dt: 0.05 }));
  assert.equal(run.reason, 'out of time');
  assert.ok(run.t >= MAX_TIME && run.t < MAX_TIME + 0.06);
});

test('after the lap the result stays up until the car is well off the course', () => {
  const { run } = started();
  race(run, LAP, 15);
  assert.equal(run.phase, 'finished');
  // on along Kingsley and up past Fourth: still on the course, the result stays
  let ev = [];
  for (let x = run.last.x; x < 200; x += 5) ev.push(...stepRun(run, pose({ x, z: -577 })));
  assert.deepEqual(ev, []);
  // then north, away from the block, five metres a step
  for (let z = -577; z > -700 && !ev.length; z -= 5) ev = stepRun(run, pose({ x: 195, z }));
  assert.deepEqual(ev, [{ type: 'close' }]);
  assert.ok(distToLine(COURSE.line, run.last.x, run.last.z) > 60);
});

test('retry is a fresh run: no gates, no clock, back to the countdown', () => {
  const { run } = started();
  race(run, LAP.slice(0, 5), 15);
  const again = createRun();
  assert.equal(again.phase, 'countdown');
  assert.equal(again.next, 0);
  assert.equal(again.t, 0);
  assert.deepEqual(again.splits, []);
  assert.notEqual(again.track, run.track);
});

test('the ghost track: a pose every 0.1 s of the clock, small enough to keep', () => {
  const { run } = started();
  race(run, LAP, 15);
  const samples = run.track.length / 4;
  assert.ok(Math.abs(samples - (Math.floor(run.time / 0.1) + 1)) <= 1, `${samples} for ${run.time}`);
  const best = bestAfter(null, run, { kind: 'sports', hex: 0xffcb05 });
  assert.ok(JSON.stringify(best).length < 20000);
});

// --- the best --------------------------------------------------------------------------------------------------------
test('only a finished lap faster than the best is kept; another layout\'s best is dropped', () => {
  const { run } = started();
  race(run, LAP, 15);
  const first = bestAfter(null, run);
  assert.equal(first.v, COURSE_V);
  assert.equal(bestAfter({ ...first, t: run.time - 1 }, run), null, 'slower');
  assert.ok(bestAfter({ ...first, t: run.time + 1 }, run), 'faster');
  assert.ok(bestAfter({ ...first, v: COURSE_V + 1, t: 1 }, run), 'old layout');
  assert.equal(keptBest({ v: COURSE_V + 1, t: 10 }), null);
  const v = started().run;
  stepRun(v, pose({ x: 400, z: -578 }));
  assert.equal(v.phase, 'quit');
  const off = started().run;
  race(off, [[G.x, G.z], [G.x, G.z - 40]], 15);
  assert.equal(off.phase, 'void');
  assert.equal(bestAfter(null, off), null, 'a void lap is never a best');
});

test('formatTime cuts to hundredths', () => {
  assert.equal(formatTime(43.217), '43.21');
  assert.equal(formatTime(9.999), '9.99');
  assert.equal(formatTime(63.5), '1:03.50');
  assert.equal(formatTime(0), '0.00');
  assert.equal(formatTime(0.29), '0.29');
});
