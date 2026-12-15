// Kerrytown Night Run's full course (Web/js/night-run-course.js NIGHT_RUN): its gates on the real streets, a lap round
// it, the corners and the sections, the records kept apart from the sprint's: node --test Assets/Tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  NIGHT_RUN as C, SPRINT, createRun, stepRun, corners, lapPoint, sectionAt, onCourseRoad, nearCourse, parseBest, bestAfter,
  medalFor, trackProgress, distToLine, OFF_COURSE
} from '../../Web/js/night-run-course.js';
import { GEO } from '../../Web/js/city-geodata.js';

const G = C.grid;
const pose = (x, z, extra = {}) => ({ dt: 1 / 60, x, z, y: 0, heading: 0, inCar: true, wrecked: false, ...extra });
// the lap as a car drives it: the lap's own points from the grid, at a steady speed
function drive(points, speed, course = C) {
  const run = createRun(course), ev = [];
  while (run.phase === 'countdown') ev.push(...stepRun(run, pose(G.x, G.z), course));
  let [x, z] = points[0];
  for (let i = 1; i < points.length && run.phase === 'running'; i++) {
    const [tx, tz] = points[i];
    for (;;) {
      const d = Math.hypot(tx - x, tz - z), step = speed / 60;
      if (d <= step) { x = tx; z = tz; } else { x += (tx - x) / d * step; z += (tz - z) / d * step; }
      ev.push(...stepRun(run, pose(x, z), course));
      if (d <= step || run.phase !== 'running') break;
    }
  }
  return { run, ev };
}
const LAP_PTS = [[G.x, G.z]];
for (let i = 2; i < C.lap.length; i += 2) LAP_PTS.push([C.lap[i], C.lap[i + 1]]);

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
const off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

test('every gate sits across its street, and runs N Fifth its one way', () => {
  for (const g of [...C.gates, C.finish]) {
    const n = nearestOnStreet(g.street, g.x, g.z);
    assert.ok(n.d < 3, `${g.name} is ${n.d.toFixed(1)} m from ${g.street}`);
    assert.ok(Math.min(off(g.heading, n.heading), off(g.heading, n.heading + Math.PI)) < 0.12, `${g.name} isn't across ${g.street}`);
    if (g.street === 'N Fifth Ave' && n.dir === 1) assert.ok(off(g.heading, n.heading) < 0.12, `${g.name} against Fifth's one way`);
    assert.ok(distToLine(C.line, g.x, g.z) < 3, `${g.name} off the lap's line`);
  }
});

test('the lap is about 2.1 km, its sections in order along it, the Depot corner where the brake boards count to', () => {
  assert.ok(C.lapLength > 2050 && C.lapLength < 2200, `${C.lapLength}`);
  for (let i = 1; i < C.sections.length; i++) assert.ok(C.sections[i].at > C.sections[i - 1].at);
  const depot = corners(C).find((c) => Math.abs(c.s - C.brakeFor) < 5);
  assert.ok(depot, 'a corner at brakeFor');
  assert.ok(Math.abs(depot.turn) > 1.2, `the Depot turns ${depot.turn.toFixed(2)} rad`);
  // the straight before it is the longest run on the lap with no corner
  const cs = corners(C).map((c) => c.s);
  const runs = cs.map((s, i) => s - (i ? cs[i - 1] : 0));
  assert.equal(Math.max(...runs), runs[cs.indexOf(depot.s)]);
  assert.ok(runs[cs.indexOf(depot.s)] > 800, 'the Main Line is over 800 m');
});

test('its six real turns are found, the hardest the Depot', () => {
  const cs = corners(C);
  assert.equal(cs.length, 6, cs.map((c) => `${c.s.toFixed(0)}:${c.turn.toFixed(2)}`).join(' '));
  const hardest = cs.reduce((a, b) => (Math.abs(b.turn) > Math.abs(a.turn) ? b : a));
  assert.ok(Math.abs(hardest.s - C.brakeFor) < 5 || Math.abs(hardest.turn) < Math.abs(cs.find((c) => Math.abs(c.s - C.brakeFor) < 5).turn) + 0.3);
});

test('the fast kinks are marked too: N Main at Felch (two small bends as one) and the Fourth Ward climb', () => {
  const ks = corners(C, 0.25).filter((c) => Math.abs(c.turn) < 0.6);
  const felch = ks.find((c) => Math.hypot(c.x - 12, c.z + 752) < 30);
  assert.ok(felch && felch.turn < -0.25, `Felch: ${JSON.stringify(felch)}`);
  assert.ok(ks.some((c) => Math.hypot(c.x - 116, c.z + 754) < 5 && c.turn > 0.3), 'Fourth Ward');
  assert.equal(corners(C).length, 6, 'and still six corners');
});

test('a clean lap round it: every gate once in order, sections announced in order, a finish', () => {
  const { run, ev } = drive(LAP_PTS, 25);
  assert.equal(run.phase, 'finished', `${run.phase} ${run.reason}`);
  assert.deepEqual(ev.filter((e) => e.type === 'gate').map((e) => e.i), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(ev.filter((e) => e.type === 'section').map((e) => e.name), C.sections.slice(1).map((s) => s.name));
  assert.equal(ev.filter((e) => e.type === 'early').length, 0);
  near(run.time, C.lapLength / 25, 2);
});
const near = (a, b, eps) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);

test('cutting from Main up Beakes to Fourth skips the Main Line and the Depot: off the course', () => {
  const cut = [...LAP_PTS.slice(0, 18), [8, -600], [35, -595], [111, -641], [116, -754]];
  const { run } = drive(cut, 25);
  assert.equal(run.phase, 'void');
  assert.equal(run.reason, 'off the course');
});

test('lapPoint walks the lap; sectionAt names where it is', () => {
  const p = lapPoint(C.brakeFor, C);
  near(p.x, 95, 0.5); near(p.z, -1040, 0.5);
  assert.equal(C.sections[sectionAt(C, 1000)].name, 'Main Line');
  assert.equal(C.sections[sectionAt(C, 2000)].name, 'Fourth Ward Climb');
});

test('the closed course: only the lap\'s streets are shut, each along its leg, and their curbs cleared', () => {
  const { nodes, links, names } = GEO.roadGraph;
  const shut = new Map();
  for (const [a, b, name, , , , mid] of links) {
    const pts = [nodes[a * 2], nodes[a * 2 + 1], ...(mid || []), nodes[b * 2], nodes[b * 2 + 1]];
    for (let i = 2; i < pts.length; i += 2) {
      if (!onCourseRoad(pts[i - 2], pts[i - 1], pts[i], pts[i + 1], C)) continue;
      shut.set(names[name], (shut.get(names[name]) ?? 0) + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]));
    }
  }
  const legs = { 'E Kingsley St': 95, 'N Fifth Ave': 360, 'E Huron St': 180, 'N Main St': 780, 'Depot St': 110, 'N Fourth Ave': 380 };
  for (const s of shut.keys()) assert.ok(s in legs, `${s} shut`);
  for (const [s, len] of Object.entries(legs)) assert.ok((shut.get(s) ?? 0) >= len * 0.8, `${s}: ${(shut.get(s) ?? 0).toFixed(0)} of ${len}`);
  assert.ok(nearCourse(-1, -700 + 300, C) && nearCourse(-12, -450, C), 'Main\'s curbs');
  assert.ok(!nearCourse(60, -610, C), 'Beakes, off the lap');
});

test('records stay with their course: the sprint\'s never race on the full course, nor the other way', () => {
  const { run } = drive(LAP_PTS, 25);
  const full = bestAfter(null, run, null, C);
  assert.equal(full.course, 'full');
  assert.ok(parseBest(full, C)?.track, 'its own ghost');
  assert.equal(parseBest(full, SPRINT), null, 'not the sprint\'s');
  const sprintOld = { v: 1, t: 30, splits: [5, 10, 15, 20], track: null };
  assert.ok(parseBest(sprintOld, SPRINT), 'a sprint record from before (no course id) is still the sprint\'s');
  assert.equal(parseBest(sprintOld, C), null);
  assert.notEqual(C.key, SPRINT.key);
  assert.notEqual(C.recordFile, SPRINT.recordFile);
  assert.ok(trackProgress(full.track, C).at(-1) > C.lapLength - 40);
});

test('medals by time', () => {
  assert.equal(medalFor(C, C.medals.gold - 1), 'gold');
  assert.equal(medalFor(C, C.medals.silver), 'silver');
  assert.equal(medalFor(C, C.medals.bronze + 0.01), null);
  assert.ok(OFF_COURSE > 0);
});
