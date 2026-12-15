// Kerrytown Night Run's rival racers (Web/js/night-run-ai.js): the racing line on the real streets, one rival's lap
// against the race's own rules (night-run-course.js stepRun), the whole field racing without a car ever inside another,
// the order, the tow, the same race from the same seed, and the cost of it: node --test Assets/Tests/night-run-ai.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NIGHT_RUN as C, createRun, stepRun, distToLine, OFF_COURSE } from '../../Web/js/night-run-course.js';
import { GEO } from '../../Web/js/city-geodata.js';
import {
  buildLine, createField, stepField, go, standings, boxOverlap, gridSlots, placeRival, lineAt, DRIVERS, KINDS, carDrive
} from '../../Web/js/night-run-ai.js';

const DT = 1 / 60;
const CAR_HALF_W = 0.95; // m: half a street racer's width (cars.js: 0.87 to 1.02)

// how far (x, z) is inside the nearest street's curb, from GEO.roads' own centre lines and widths (not the AI's code)
const SEGS = [];
for (const [, w, , , freeway, L] of GEO.roads) {
  if (freeway) continue;
  for (let i = 2; i < L.length; i += 2) {
    const ax = L[i - 2], az = L[i - 1], bx = L[i], bz = L[i + 1];
    if (Math.max(ax, bx) < -150 || Math.min(ax, bx) > 350 || Math.max(az, bz) < -1150 || Math.min(az, bz) > -100) continue;
    SEGS.push([ax, az, bx, bz, w / 2]);
  }
}
function inside(x, z) {
  let best = -Infinity;
  for (const [ax, az, bx, bz, hw] of SEGS) {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    best = Math.max(best, hw - Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

test('the racing line keeps a car on the street, half a metre in from the curb, everywhere round the lap', (t) => {
  const line = buildLine(C);
  assert.ok(Math.abs(line.loopLen - (C.lapLength - 28)) < 1, `the loop is ${line.loopLen.toFixed(1)} m`);
  let worst = Infinity, at = 0;
  for (let i = 0; i < line.n; i++) {
    const j = (i + 1) % line.n;
    for (const k of [0, 0.5]) {
      const x = line.rx[i] + (line.rx[j] - line.rx[i]) * k, z = line.rz[i] + (line.rz[j] - line.rz[i]) * k;
      const m = inside(x, z) - CAR_HALF_W;
      if (m < worst) { worst = m; at = (i + k) * line.ds; }
    }
    assert.ok(line.lo[i] <= line.off[i] + 1e-9 && line.off[i] <= line.hi[i] + 1e-9, `the line leaves its band at ${i * line.ds} m`);
  }
  t.diagnostic(`a car on the line is at least ${worst.toFixed(2)} m in from the curb (closest ${at.toFixed(0)} m round)`);
  assert.ok(worst >= 0.5, `${worst.toFixed(2)} m from the curb at ${at.toFixed(0)} m round`);
  // a real racing line: the corners taken wide (no street corner tighter than ~12 m on the line), and a band to pass in
  let minR = Infinity;
  for (let i = 0; i < line.n; i++) minR = Math.min(minR, 1 / Math.max(1e-6, Math.abs(line.k[i])));
  t.diagnostic(`its tightest radius ${minR.toFixed(1)} m`);
  assert.ok(minR > 12, `tightest radius ${minR.toFixed(1)} m`);
  let narrow = Infinity;
  for (let i = 0; i < line.n; i++) narrow = Math.min(narrow, line.hi[i] - line.lo[i]);
  assert.ok(narrow > 2.5, `the band is ${narrow.toFixed(2)} m wide at its narrowest (two cars side by side need ~2.3)`);
});

test('the grid: six places in two lanes on Kingsley, the player\'s course.grid, none on another', () => {
  const slots = gridSlots(C, 2);
  assert.equal(slots.length, 6);
  assert.ok(Math.hypot(slots[2].x - C.grid.x, slots[2].z - C.grid.z) < 1e-9);
  for (let i = 0; i < 6; i++) {
    assert.ok(inside(slots[i].x, slots[i].z) - CAR_HALF_W >= 0.5, `slot ${i} is off the street`);
    for (let j = i + 1; j < 6; j++) {
      const o = boxOverlap({ ...slots[i], halfW: 1, halfL: 2.5 }, { ...slots[j], halfW: 1, halfL: 2.5 });
      assert.ok(o.depth < 0, `slots ${i} and ${j} overlap`);
    }
  }
  // the front row behind the finish line
  const fx = Math.sin(C.finish.heading), fz = Math.cos(C.finish.heading);
  for (const s of slots) assert.ok((s.x - C.finish.x) * fx + (s.z - C.finish.z) * fz < -2, 'a car on the grid over the line');
});

// One rival round the lap alone, its every step through the race's own rules, as the player's are
function soloLap(driver) {
  const field = createField(C, { seed: 7, drivers: [driver], grid: [gridSlots(C, 2)[2]], mistakes: 0 });
  const r = field.rivals[0], run = createRun(C);
  const out = { lapRule: null, lap: null, vMain: 0, vMin: Infinity, off: 0, scrape: 0, events: [] };
  let t = 0;
  while (t < 120) {
    stepField(field, DT, null);
    t += DT;
    const ev = stepRun(run, { dt: DT, x: r.x, z: r.z, y: 0, heading: r.heading, inCar: true, wrecked: false }, C);
    for (const e of ev) { out.events.push(e.type); if (e.type === 'go') go(field); }
    if (run.phase === 'running') {
      if (r.s > 688 && r.s < 1543) out.vMain = Math.max(out.vMain, r.speed);
      if (r.s > 60 && !r.finished) out.vMin = Math.min(out.vMin, r.speed);
      out.off = Math.max(out.off, distToLine(C.line, r.x, r.z));
      out.scrape = Math.max(out.scrape, r.scrape);
    }
    if (run.phase === 'finished' || run.phase === 'void') break;
  }
  out.lapRule = run.phase === 'finished' ? run.time : null;
  out.reason = run.reason;
  out.lap = r.finished ? r.time : null;
  out.splits = run.splits;
  return out;
}

test('one rival alone laps the Night Run cleanly: every gate in order, 55-75 s, flat out down the Main Line, the corners at a corner\'s pace', (t) => {
  const gt = DRIVERS.find((d) => d.kind === 'gt');
  const o = soloLap(gt);
  t.diagnostic(`${gt.name} (${gt.kind}): ${o.lapRule?.toFixed(2)} s by the race's rules (${o.lap?.toFixed(2)} s its own), Main Line top ${o.vMain.toFixed(1)} m/s (${(o.vMain * 2.237).toFixed(0)} mph), slowest ${o.vMin.toFixed(1)} m/s, at most ${o.off.toFixed(1)} m off the lap's line`);
  assert.ok(o.lapRule !== null, `not finished: ${o.reason}`);
  assert.equal(o.events.filter((e) => e === 'gate').length, C.gates.length);
  assert.ok(!o.events.includes('early') && !o.events.includes('void'));
  assert.ok(o.lapRule >= 55 && o.lapRule <= 75, `${o.lapRule.toFixed(2)} s`);
  assert.ok(Math.abs(o.lap - o.lapRule) < 0.05, `its own clock ${o.lap} against the race's ${o.lapRule}`);
  assert.ok(o.vMain >= 50 && o.vMain <= 70, `Main Line top ${o.vMain.toFixed(1)}`);
  assert.ok(o.vMin >= 10 && o.vMin <= 20, `slowest corner ${o.vMin.toFixed(1)}`);
  assert.ok(o.off < OFF_COURSE, `${o.off.toFixed(1)} m off`);
  assert.equal(o.scrape, 0, 'it touched a curb');
});

test('every rival in the field laps alone in 55-75 s, under 70 m/s', (t) => {
  for (const d of DRIVERS) {
    assert.ok(KINDS[d.kind] && carDrive(d.kind).kind === d.kind, `${d.kind} is one of controllers.js's kinds`);
    const o = soloLap(d);
    t.diagnostic(`${d.name.padEnd(15)} ${d.kind.padEnd(8)} ${o.lapRule?.toFixed(2)} s, Main Line ${o.vMain.toFixed(1)} m/s, slowest ${o.vMin.toFixed(1)} m/s`);
    assert.ok(o.lapRule >= 55 && o.lapRule <= 75, `${d.name}: ${o.lapRule}`);
    assert.ok(o.vMain >= 50 && o.vMain <= 70, `${d.name}: ${o.vMain}`);
    assert.ok(o.vMin >= 10 && o.vMin <= 20, `${d.name}: ${o.vMin}`);
  }
});

// The whole field from the grid (the player's place empty), to the end
function race(seed, steps = 100 * 60, player = null) {
  const field = createField(C, { seed });
  go(field);
  let worst = -Infinity, off = 0, t = 0, orderOk = true, contacts = 0;
  const o = {};
  for (let k = 0; k < steps && !field.rivals.every((r) => r.finished); k++) {
    contacts += stepField(field, DT, player ? player(t) : null).length;
    t += DT;
    const rs = field.rivals;
    for (let i = 0; i < rs.length; i++) {
      off = Math.max(off, distToLine(C.line, rs[i].x, rs[i].z));
      for (let j = i + 1; j < rs.length; j++) worst = Math.max(worst, boxOverlap(rs[i], rs[j], o).depth);
    }
    // the order, now and then: over the line first by time, then by how far round
    if (k % 30 === 0) {
      const st = standings(field, 600, null);
      for (let i = 1; i < st.length; i++) {
        const a = st[i - 1], b = st[i];
        if (a.finished && b.finished) orderOk &&= a.time <= b.time;
        else if (!a.finished && !b.finished) orderOk &&= a.s >= b.s;
        else orderOk &&= a.finished;
      }
      orderOk &&= st.map((e) => e.pos).join() === st.map((_, i) => i + 1).join();
      for (const e of st) if (e.rival) orderOk &&= e.rival.pos === e.pos;
    }
  }
  return { field, worst, off, t, orderOk, contacts };
}

test('the full field races a lap: never a car inside another, all of them home, in order', (t) => {
  for (const seed of [1, 2, 3]) {
    const { field, worst, off, orderOk } = race(seed);
    const st = standings(field);
    t.diagnostic(`seed ${seed}: ${st.map((e) => `${e.pos}. ${e.name} ${e.finished ? e.time.toFixed(2) : 'DNF'}`).join(', ')}; deepest overlap ${Math.max(0, worst).toFixed(4)} m, ${off.toFixed(1)} m off the line at most`);
    assert.ok(worst <= 1e-3, `two cars ${worst.toFixed(3)} m into each other`);
    assert.ok(field.rivals.every((r) => r.finished), 'a rival did not finish');
    assert.ok(off < OFF_COURSE, `${off.toFixed(1)} m off the line`);
    assert.ok(orderOk, 'the order was not the progress');
    for (const r of field.rivals) assert.ok(r.time > 50 && r.time < 85, `${r.name} ${r.time}`);
  }
});

test('the order: those home by their times, then the rest by how far round, the player in it', () => {
  const field = createField(C, { seed: 4 });
  const [a, b, c, d, e] = field.rivals;
  a.finished = true; a.time = 61.2; b.finished = true; b.time = 60.4;
  c.s = 1800; d.s = 1900; e.s = 100;
  const st = standings(field, 1850, null);
  assert.deepEqual(st.map((x) => x.id), [b.id, a.id, d.id, 'you', c.id, e.id]);
  assert.deepEqual(st.map((x) => x.pos), [1, 2, 3, 4, 5, 6]);
  assert.equal(b.pos, 1);
  // the player home first of all
  assert.equal(standings(field, C.lapLength, 59.9)[0].id, 'you');
});

test('a tow: in line close behind a quicker car down the Main Line, a car loses less ground to it', (t) => {
  const gt = { ...DRIVERS.find((d) => d.kind === 'gt'), nos: false, mistakes: 0 };
  // (the one in front a good deal quicker, so the one behind is never held back by it: only the air differs)
  const lead = { ...gt, id: 'lead', tune: { ...gt.tune, power: gt.tune.power * 1.6 } }, tail = { ...gt, id: 'tail' };
  const run = (slip) => {
    const field = createField(C, { seed: 3, drivers: [lead, tail], mistakes: 0, slipstream: slip, rubber: 0 });
    const [a, b] = field.rivals;
    for (const r of field.rivals) r.react = 0;
    go(field);
    placeRival(field, a, 800, lineAt(field.line, 800).off, 40);
    placeRival(field, b, 780, lineAt(field.line, 780).off, 40);
    const u0 = b.U;
    let tow = 0, capped = false;
    for (let k = 0; k < 3 * 60; k++) { stepField(field, DT, null); tow = Math.max(tow, b.tow); capped ||= b.cap < b.speed + 0.5; }
    return { gained: b.U - u0, v: b.speed, lead: a.U - 800, gap: a.U - b.U, tow, capped };
  };
  const with_ = run(true), without = run(false);
  t.diagnostic(`3 s from 40 m/s, 20 m behind a quicker car: ${with_.v.toFixed(2)} m/s, ${with_.gap.toFixed(1)} m behind at the end in its tow (drag down to ${((1 - with_.tow) * 100).toFixed(0)}% at best), ${without.v.toFixed(2)} m/s and ${without.gap.toFixed(1)} m behind out of it`);
  assert.ok(Math.abs(with_.lead - without.lead) < 1e-6, 'the leader drives the same either way');
  assert.ok(!with_.capped && !without.capped, 'the one behind was held back by the one in front');
  assert.equal(without.tow, 0);
  assert.ok(with_.tow > 0.2, 'never in a tow');
  assert.ok(with_.v > without.v + 0.2, 'no faster in the tow');
  assert.ok(with_.gained > without.gained + 0.3, 'no further in the tow');
});

test('the player\'s car: rivals go round it, never end a step inside it, and push it back as they meet', (t) => {
  // the player stopped dead on the racing line on N Fifth, a little way past the first corner
  const line = buildLine(C), at = lineAt(line, 200);
  const car = { x: at.x + at.nx * at.off, z: at.z + at.nz * at.off, heading: line.hd[100], speed: 0, halfW: 0.968, halfL: 2.225, s: 200 };
  let worst = -Infinity, pushes = 0;
  const { field } = race(5, 120 * 60, () => car);
  // and again, step by step, looking at every contact
  const f2 = createField(C, { seed: 5 });
  go(f2);
  const o = {};
  for (let k = 0; k < 90 * 60 && !f2.rivals.every((r) => r.finished); k++) {
    for (const c of stepField(f2, DT, car)) {
      pushes++;
      assert.ok(Math.abs(Math.hypot(c.nx, c.nz) - 1) < 1e-6 && c.impulse >= 0 && f2.rivals.includes(c.rival));
    }
    for (const r of f2.rivals) worst = Math.max(worst, boxOverlap(r, car, o).depth);
  }
  t.diagnostic(`${pushes} steps in contact; deepest a rival ended a step in the player's car: ${Math.max(0, worst).toFixed(4)} m; all home: ${field.rivals.every((r) => r.finished)}`);
  assert.ok(worst <= 1e-3);
  assert.ok(f2.rivals.every((r) => r.finished), 'a rival stuck behind the player\'s car');
});

test('the same seed races the same race; another seed another', () => {
  const a = race(11).field, b = race(11).field, c = race(12).field;
  const sig = (f) => f.rivals.map((r) => `${r.time.toFixed(6)}:${r.x.toFixed(6)}:${r.z.toFixed(6)}`).join('|');
  assert.equal(sig(a), sig(b));
  assert.notEqual(sig(a), sig(c));
});

test('the cost: five rivals for 70 s of play at 60 Hz in well under 150 ms', (t) => {
  buildLine(C);
  // (the engine's first look at the code: a second of another race, as a game's first frames would be)
  const warm = createField(C, { seed: 21 });
  go(warm);
  for (let k = 0; k < 60; k++) stepField(warm, DT, null);
  const field = createField(C, { seed: 22 });
  go(field);
  const car = { x: 0, z: 0, heading: 0, speed: 0, halfW: 0.968, halfL: 2.225 };
  const p0 = gridSlots(C, 2)[2];
  const t0 = performance.now();
  for (let k = 0; k < 70 * 60; k++) {
    // (with the player's car in it, still on the grid)
    car.x = p0.x; car.z = p0.z; car.heading = p0.heading;
    stepField(field, DT, car);
  }
  const ms = performance.now() - t0;
  t.diagnostic(`${ms.toFixed(1)} ms for 4200 steps (${(ms / 4200 * 1000).toFixed(1)} µs a step for the field)`);
  assert.ok(ms < 150, `${ms.toFixed(1)} ms`);
});

// The race's difficulty as the event sets it (pace 1.1, the chase): a gold-pace player leading from the start still has
// the best rival within a few seconds at the line, and the whole field gets home
test('the chase keeps a gold-pace leader in a fight', async () => {
  const { lapPoint } = await import('../../Web/js/night-run-course.js');
  const L = C.lapLength, lap = 56;
  for (const seed of [1, 2]) {
    const f = createField(C, { seed, pace: 1.1, chase: 1 });
    go(f);
    let t = 0;
    while (t < 100 && !f.rivals.every((r) => r.finished)) {
      const s = Math.min(L, t < 4 ? (L / lap) * t * t / 8 : (L / lap) * (t - 2));
      const p = lapPoint(s, C);
      stepField(f, 1 / 60, s < L ? { x: p.x, z: p.z, heading: p.heading ?? 0, speed: L / lap, halfW: 0.95, halfL: 2.2, s } : null);
      t += 1 / 60;
    }
    assert.ok(f.rivals.every((r) => r.finished), `seed ${seed}: everyone finishes`);
    const best = Math.min(...f.rivals.map((r) => r.time));
    assert.ok(best > lap - 2 && best < lap + 4.5, `seed ${seed}: the best rival ${best.toFixed(2)} s against a ${lap} s lap`);
  }
});
