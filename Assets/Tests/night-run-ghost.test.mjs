// Kerrytown Night Run, Slice 2: the best lap's replay, the ghost drawn from it and the gaps against it
// (Web/js/night-run-course.js), checked without a browser: node --test Assets/Tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COURSE, COURSE_V, COUNTDOWN, MAX_TIME, SAMPLE, REPLAY_F, MAX_SAMPLES, LAP_LENGTH, GHOST_FADE,
  createRun, stepRun, bestAfter, parseBest, ghostAt, ghostView, progressAt, trackProgress, timeAtProgress, liveGap,
  splitGap, formatGap, lerpAngle, ghostNearFade
} from '../../Web/js/night-run-course.js';

const G = COURSE.grid;
const LAP = [[G.x, G.z], [209, -575.5], [207.5, -541], [205, -500], [203.5, -455], [201, -394], [101.5, -397.5], [107.5, -578.5], [140, -577.5]];
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} ${a} vs ${b}`);

// a run driven through points at a steady speed with the given steps (a function of the step's number), to its end
function drive(points, speed, dtOf = () => 1 / 60) {
  const run = createRun();
  let n = 0;
  while (run.phase === 'countdown') stepRun(run, { dt: dtOf(n++), x: G.x, z: G.z, y: 21.8, heading: G.heading, inCar: true });
  let [x, z] = points[0];
  for (let i = 1; i < points.length && run.phase === 'running'; i++) {
    const [tx, tz] = points[i];
    for (;;) {
      const dt = dtOf(n++), d = Math.hypot(tx - x, tz - z), step = speed * dt;
      const h = Math.atan2(tx - x, tz - z);
      if (d <= step) { x = tx; z = tz; } else { x += (tx - x) / d * step; z += (tz - z) / d * step; }
      stepRun(run, { dt, x, z, y: 21.8, heading: h, inCar: true });
      if (d <= step || run.phase !== 'running') break;
    }
  }
  return run;
}
const lap = (speed, dtOf) => drive(LAP, speed, dtOf);

// --- recording ----------------------------------------------------------------------------------------------------------
test('samples fall exactly on the cadence, whatever the frames: where the car was at 0, 0.1, 0.2 s', () => {
  // ragged steps, 8 to 50 ms, straight east along Kingsley at 12 m/s
  const run = drive([[G.x, G.z], [200, G.z]], 12, (n) => [0.008, 0.05, 0.021, 0.033, 0.017][n % 5]);
  const tr = run.track;
  assert.ok(tr.length >= 4 * 50);
  for (let k = 0; k < 50; k++) near(tr[k * 4], G.x + 12 * k * SAMPLE, 0.011, `sample ${k}`);
});

test('the first sample is the grid at GO; the last is the last cadence time before the finish', () => {
  const run = lap(14);
  assert.equal(run.phase, 'finished');
  near(run.track[0], G.x, 1e-9); near(run.track[2], G.z, 1e-9);
  const n = run.track.length / 4;
  assert.equal(n - 1, Math.floor(run.time / SAMPLE + 1e-9));
});

// --- playing it back ------------------------------------------------------------------------------------------------------
const TR = [0, 0, 0, 3.1, 10, 1, 0, -3.1, 20, 2, 10, -3.1];
test('ghostAt: on a sample, between two, before the first and after the last', () => {
  const o = {};
  assert.deepEqual(ghostAt(TR, 0.1, o), { x: 10, y: 1, z: 0, h: -3.1 });
  ghostAt(TR, 0.05, o); near(o.x, 5, 1e-9); near(o.y, 0.5, 1e-9);
  ghostAt(TR, 0.15, o); near(o.x, 15, 1e-9); near(o.z, 5, 1e-9);
  ghostAt(TR, -3, o); assert.equal(o.x, 0);
  ghostAt(TR, 99, o); assert.equal(o.x, 20); assert.equal(o.z, 10);
  ghostAt(TR, NaN, o); assert.equal(o.x, 0);
});
test('ghostAt turns the short way across ±π', () => {
  const o = ghostAt(TR, 0.05, {});
  assert.ok(Math.abs(Math.abs(o.h) - Math.PI) < 0.01, `heading ${o.h} should be near ±π, not 0`);
  near(Math.abs(lerpAngle(-3.1, 3.1, 0.5)), Math.PI, 0.05, '±π is one heading');
  near(Math.abs(lerpAngle(0.2, -0.2, 0.5)), 0, 1e-9);
});
test('ghostAt: one sample holds it; none is no ghost', () => {
  assert.deepEqual(ghostAt([1, 2, 3, 0.5], 7, {}), { x: 1, y: 2, z: 3, h: 0.5 });
  assert.equal(ghostAt([], 1), null);
  assert.equal(ghostAt(null, 1), null);
});
test('ghostView: on the grid through the countdown, solid through its lap, gone a second after its finish', () => {
  const best = { t: 0.2, track: TR };
  assert.equal(ghostView(best, 0).show, true);
  assert.equal(ghostView(best, 0).opacity, 1);
  const fading = ghostView(best, 0.2 + GHOST_FADE / 2);
  assert.equal(fading.show, true); near(fading.opacity, 0.5, 1e-9); assert.equal(fading.x, 20);
  assert.equal(ghostView(best, 0.2 + GHOST_FADE + 0.01).show, false);
  assert.equal(ghostView({ t: 5, track: null }, 1).show, false, 'a best with no track has no ghost');
  assert.equal(ghostView(null, 1).show, false);
});

test('the ghost is not drawn over the player\'s car: none overlapping, in by 5.5 m apart', () => {
  assert.equal(ghostNearFade(0), 0);
  assert.equal(ghostNearFade(2.5), 0);
  near(ghostNearFade(4), 0.5, 1e-9);
  assert.equal(ghostNearFade(5.5), 1);
  assert.equal(ghostNearFade(80), 1);
});

// --- round the lap -------------------------------------------------------------------------------------------------------
test('progress: the grid is at the start, the line at the end, though they are on the same street', () => {
  near(progressAt(G.x, G.z, 0), 8, 0.5);
  const end = progressAt(COURSE.finish.x, COURSE.finish.z, LAP_LENGTH - 40);
  near(end, LAP_LENGTH - 10, 0.5);
  assert.ok(progressAt(COURSE.finish.x, COURSE.finish.z, 0) < 30, 'from the start, the line is just ahead');
});
test('a lap\'s progress only goes forward, and the time it got anywhere is found again from it', () => {
  const run = lap(15);
  const prog = trackProgress(run.track);
  for (let i = 1; i < prog.length; i++) assert.ok(prog[i] >= prog[i - 1]);
  assert.ok(prog[prog.length - 1] > LAP_LENGTH - 25);
  assert.ok(prog.length > 300);
  for (const k of [10, 100, 250, prog.length - 2]) near(timeAtProgress(prog, prog[k]), k * SAMPLE, SAMPLE * 0.6, `sample ${k}`);
  assert.equal(timeAtProgress(prog, LAP_LENGTH + 5), null);
  assert.equal(timeAtProgress(prog, 0), 0);
});
test('the live gap: level with an identical lap, ahead of a slower one and growing', () => {
  const slow = lap(12), prog = trackProgress(slow.track);
  const same = createRun();
  // the same lap again, the gap read every second of it
  const fast = { gaps: [] }, again = { gaps: [] };
  for (const [speed, into] of [[12, again], [15, fast]]) {
    const run = createRun();
    while (run.phase === 'countdown') stepRun(run, { dt: 1 / 60, x: G.x, z: G.z, y: 0, heading: G.heading, inCar: true });
    let [x, z] = LAP[0], next = 1;
    for (let n = 0; run.phase === 'running' && next < LAP.length; n++) {
      const [tx, tz] = LAP[next], d = Math.hypot(tx - x, tz - z), step = speed / 60;
      if (d <= step) { x = tx; z = tz; next++; } else { x += (tx - x) / d * step; z += (tz - z) / d * step; }
      stepRun(run, { dt: 1 / 60, x, z, y: 0, heading: 0, inCar: true });
      if (n % 60 === 59) into.gaps.push(liveGap(run, prog));
    }
  }
  assert.ok(again.gaps.slice(0, 30).every((g) => g !== null && Math.abs(g) < 0.15), `same lap: ${again.gaps.slice(0, 30)}`);
  const f = fast.gaps.filter((g) => g !== null);
  assert.ok(f.length > 10 && f.every((g) => g <= 0.05), `faster lap: ${f}`);
  assert.ok(f[f.length - 1] < f[2] - 3, 'the lead grows');
  assert.equal(liveGap(same, prog), null, 'no gap before GO');
  assert.equal(liveGap(slow, null), null, 'no gap with no ghost');
});

// --- the splits -----------------------------------------------------------------------------------------------------------
test('split gaps: against the best\'s split at each gate and its time at the finish; < 0 ahead', () => {
  const best = { t: 40, splits: [10, 20, 25, 33] };
  near(splitGap(best, 0, 9.5), -0.5, 1e-9);
  near(splitGap(best, 2, 25.25), 0.25, 1e-9);
  near(splitGap(best, 4, 41.5), 1.5, 1e-9);
  assert.equal(splitGap(null, 0, 3), null);
  assert.equal(splitGap({ t: 40, splits: [] }, 0, 3), 3 - 40, 'no splits: against the time');
});
test('formatGap: sign first, a real minus for ahead, hundredths at a gate, tenths live', () => {
  assert.equal(formatGap(-0.184), '−0.18');
  assert.equal(formatGap(0.425), '+0.43');
  assert.equal(formatGap(0.004), '0.00');
  assert.equal(formatGap(-1.26, 1), '−1.3');
  assert.equal(formatGap(75.5), '+1:15.50');
});

// --- keeping the best -------------------------------------------------------------------------------------------------------
const car = { kind: 'sports', hex: 0xffcb05 };
test('a clean faster lap replaces the best with its replay; slower, void, quit or unfinished leaves it', () => {
  const first = bestAfter(null, lap(12), car);
  assert.equal(first.f, REPLAY_F); assert.equal(first.dt, SAMPLE); assert.equal(first.v, COURSE_V);
  assert.ok(parseBest(first).track, 'a fresh best has its ghost');
  const faster = bestAfter(first, lap(15), car);
  assert.ok(faster && faster.t < first.t);
  assert.equal(bestAfter(first, lap(10), car), null, 'slower');
  const unfinished = drive(LAP.slice(0, 4), 15);
  assert.equal(unfinished.phase, 'running');
  assert.equal(bestAfter(first, unfinished, car), null, 'unfinished');
  const off = drive([[G.x, G.z], [G.x + 150, G.z + 60]], 15);
  assert.equal(off.phase, 'void');
  assert.equal(bestAfter(first, off, car), null, 'void');
  const quit = createRun(); stepRun(quit, { dt: 0.016, x: G.x, z: G.z, inCar: false });
  assert.equal(bestAfter(first, quit, car), null, 'quit');
});

test('parseBest: absent, corrupt or another layout\'s is no best; a good time with a bad track keeps the time', () => {
  const good = bestAfter(null, lap(14), car);
  for (const bad of [null, undefined, 'x', 7, [], {}, { ...good, v: COURSE_V + 1 }, { ...good, t: 'x' }, { ...good, t: -1 },
    { ...good, t: MAX_TIME + 1 }, { ...good, splits: [1, 2] }, { ...good, splits: [5, 4, 6, 7] }, { ...good, splits: [1, 2, 3, good.t + 1] }])
    assert.equal(parseBest(bad), null, JSON.stringify(bad)?.slice(0, 80));
  for (const track of [good.track.slice(0, -1), [1, 2, 3, 4], new Array(MAX_SAMPLES * 4 + 4).fill(0), good.track.map((v, i) => (i === 9 ? null : v)), 'xyz'])
    assert.equal(parseBest({ ...good, track }).track, null);
  assert.equal(parseBest({ ...good, f: REPLAY_F + 1 }).track, null, 'another replay format: no ghost');
  assert.equal(parseBest({ ...good, dt: 0.05 }).track, null, 'another cadence: no ghost');
  assert.equal(parseBest({ ...good, track: undefined }).t, good.t, 'the time still stands');
  // what storage gives back
  const back = parseBest(JSON.parse(JSON.stringify(good)));
  assert.equal(back.t, good.t); assert.deepEqual(back.splits, good.splits); assert.deepEqual(back.track, good.track);
});

test('a replay is bounded: a whole 180 s lap is under 64 KB, and recording stops there', () => {
  const run = createRun();
  while (run.phase === 'countdown') stepRun(run, { dt: 0.05, x: G.x, z: G.z, inCar: true });
  // round and round the grid's few metres of Kingsley, never finishing, until out of time
  let i = 0;
  while (run.phase === 'running') stepRun(run, { dt: 0.05, x: G.x + 5 + 4 * Math.sin(i / 20), z: G.z + (i++ % 2) * 0.01, y: 21.83, heading: -2.718, inCar: true });
  assert.equal(run.reason, 'out of time');
  assert.ok(run.track.length / 4 <= MAX_SAMPLES);
  const bytes = JSON.stringify({ v: COURSE_V, f: REPLAY_F, dt: SAMPLE, t: MAX_TIME, splits: [1, 2, 3, 4], car, track: run.track, at: Date.now() }).length;
  assert.ok(bytes < 64 * 1024, `${bytes} bytes`);
});
