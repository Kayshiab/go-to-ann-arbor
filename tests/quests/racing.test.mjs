// Racing quests (docs/quests/racing.md): the North Campus race set out over the real streets, starting it (and not
// while wanted), the countdown and the police held off only from GO, the gates and the HUD, a medal win, and the
// ways it's lost.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeWorld } from './harness.mjs';
import { QUEST_TYPES } from '../../Web/js/quests.js';
import { GEO } from '../../Web/js/city-geodata.js';

const ID = 'north-campus-race';
const text = (el) => el?.textContent ?? '';
const near = (a, b, m) => Math.hypot(a.x - b.x, a.z - b.z) < m;

// the race followed and set out, the player at its start box, on foot or in a car
function atStart(opts = {}) {
  const w = makeWorld({ ...opts });
  w.qs.start(ID);
  const q = w.quest(ID);
  w.moveTo(q.start.x, q.start.z);
  w.step();
  const r = w.qs.race;
  w.moveTo(r.grid.x, r.grid.z);
  w.step();
  return { w, q, r };
}
// started and through the countdown to GO
function racing(opts) {
  const s = atStart(opts);
  assert.equal(s.w.qs.interact(), true);
  s.w.step(1 / 30, 3 * 30 + 2);
  assert.equal(s.r.state, 'race');
  return s;
}
// the car at `s` metres along the route, `off` metres off its line, a short step later
function driveTo(w, r, s, off = 0, dt = 0.1) {
  const p = r.at(s), car = w.cm.entities.car;
  car.position.set(p.x - Math.cos(p.h) * off, 0, p.z + Math.sin(p.h) * off);
  car.heading = p.h;
  w.step(dt);
}
// along the whole way at `mps`, a step every 10 m
function driveAll(w, r, mps = 40) {
  for (let s = 0; s <= r.length + 10 && r.state === 'race'; s += 10) driveTo(w, r, Math.min(s, r.length), 0, 10 / mps);
}

test('set out only near the start: a route of about 3.4 km over the real streets, 12 gates, the start box and map line', () => {
  const w = makeWorld();
  w.qs.start(ID);
  const q = w.quest(ID), r = w.qs.race;
  w.step();
  assert.equal(r.state, null, 'nothing set out from across town');
  assert.equal(w.map.questLine, null);
  w.moveTo(q.start.x + 150, q.start.z);
  w.step();
  assert.equal(r.state, 'idle');
  // from Murfin Ave by Pierpont to State St at the Union, every 5 m
  assert.ok(r.length > 3200 && r.length < 3600, `${Math.round(r.length)} m`);
  assert.ok(near(r.route[0], q.start, 1) && near(r.route.at(-1), q.finish, 1));
  for (let i = 1; i < r.route.length - 1; i++) assert.ok(Math.abs(r.route[i].s - r.route[i - 1].s - 5) < 1e-6);
  // on the streets: every 10th sample within 25 m of a road the city has
  // (the city's roads as points every 5 m along them)
  const roads = [];
  for (const [, , , , , pts] of GEO.roads) {
    for (let k = 0; k + 3 < pts.length; k += 2) {
      const ax = pts[k], az = pts[k + 1], bx = pts[k + 2], bz = pts[k + 3], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 5));
      for (let j = 0; j <= n; j++) roads.push({ x: ax + ((bx - ax) * j) / n, z: az + ((bz - az) * j) / n });
    }
  }
  const cell = new Map();
  for (const p of roads) { const k = `${Math.floor(p.x / 25)},${Math.floor(p.z / 25)}`; (cell.get(k) ?? cell.set(k, []).get(k)).push(p); }
  const onRoad = (p) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of cell.get(`${Math.floor(p.x / 25) + i},${Math.floor(p.z / 25) + j}`) ?? []) if (near(o, p, 25)) return true; return false; };
  for (let i = 0; i < r.route.length; i += 10) assert.ok(onRoad(r.route[i]), `sample ${i} on a street`);
  // the gates: one every 280 m, the last the finish
  assert.equal(r.gates.length, 12);
  r.gates.slice(0, -1).forEach((g, k) => assert.equal(g.s, 280 * (k + 1)));
  assert.equal(r.gates.at(-1).s, r.length);
  assert.equal(r.gates.at(-1).finish, true);
  assert.ok(r.gates.every((g) => g.g.visible === false && g.g.parent === w.scene), 'in the scene, hidden till the race');
  // the start box 2 m to the right of the line, facing along it; the marker moved onto it
  const p0 = r.at(0);
  assert.ok(Math.abs(Math.hypot(r.grid.x - p0.x, r.grid.z - p0.z) - 2) < 1e-6);
  assert.ok((r.grid.x - p0.x) * Math.cos(p0.h) - (r.grid.z - p0.z) * Math.sin(p0.h) < 0, 'on the right');
  assert.equal(r.slot.visible, true);
  assert.deepEqual([q.target.x, q.target.z], [r.grid.x, r.grid.z]);
  assert.deepEqual([w.map.questMark.x, w.map.questMark.z], [r.grid.x, r.grid.z]);
  assert.equal(w.map.questLine.color, QUEST_TYPES.race.color);
  assert.ok(near(w.map.questLine.pts.at(-1), q.finish, 1));
});

test('started from the box on foot or in a car, not while wanted; the countdown holds the car, and the police only go at GO', () => {
  // 10 m off the box: nothing; in it while wanted: told to lose the police, and no start
  const { w, q, r } = atStart({ stars: 2 });
  w.moveTo(r.grid.x + 10, r.grid.z);
  w.step();
  assert.equal(r.canStart(), false);
  assert.equal(document.getElementById('quest-prompt').hidden, true);
  w.moveTo(r.grid.x, r.grid.z);
  w.step();
  assert.equal(r.canStart(), false);
  assert.match(text(document.getElementById('hud-quest')), /Lose the police to start/);
  assert.equal(document.getElementById('quest-prompt').hidden, true);
  assert.equal(w.qs.interact(), false);
  // the stars gone: the prompt, and the start
  w.stars = 0;
  w.step();
  assert.match(text(document.getElementById('quest-prompt')), /Start race/);
  assert.equal(w.qs.hintWords(), 'Start race');
  assert.equal(w.qs.interact(), true);
  // into an orange sports car in the box, the old look kept to give back
  assert.equal(w.calls.takeCar.length, 1);
  assert.deepEqual(w.calls.takeCar[0].look, { kind: 'sports', hex: 0xff7a1a, style: 1, nos: false });
  assert.deepEqual([w.calls.takeCar[0].x, w.calls.takeCar[0].z, w.calls.takeCar[0].heading], [r.grid.x, r.grid.z, r.grid.h]);
  assert.equal(w.cm.activeMode, 'car');
  assert.equal(r.slot.visible, false);
  // 3, 2, 1, GO: a beep each, the car held where it stands, the police untouched till GO
  const seen = [];
  const beeps = w.audio.count('osc');
  for (let k = 0; k < 4 * 30; k++) {
    w.cm.entities.car.position.x += 1; // (pushing the throttle)
    w.step(1 / 30);
    const c = document.querySelector('.race-count');
    if (!c.hidden && seen.at(-1) !== c.textContent) seen.push(c.textContent);
    if (r.state === 'count') {
      assert.ok(Math.abs(w.cm.entities.car.position.x - r.grid.x) < 1.01, 'held in the box');
      assert.deepEqual(w.calls.police, [], 'police as they were through the countdown');
    }
  }
  assert.deepEqual(seen, ['3', '2', '1', 'GO']);
  assert.equal(w.audio.count('osc') - beeps, 4);
  assert.ok(document.querySelector('.race-count').classList.contains('go'));
  assert.equal(r.state, 'race');
  assert.deepEqual(w.calls.police, [true], 'held off from GO');
  assert.ok(w.log().includes('One go, no retries'));
  // and from a car: the box works the same
  const c = atStart({ mode: 'car' });
  assert.equal(c.r.canStart(), true);
  assert.equal(c.w.qs.interact(), true);
  assert.equal(q.id, ID);
});

test('the gates come up one after another and the HUD keeps the time, the gate and the best medal in reach', () => {
  const { w, r, q } = racing();
  const look = (g) => g.parts.solid[0].material;
  // the next gate bright, the one after dim, the rest hidden; the marker on the next
  assert.deepEqual(r.gates.map((g) => g.g.visible).slice(0, 4), [true, true, false, false]);
  assert.equal(look(r.gates[0]), r.looks.next.solid);
  assert.equal(look(r.gates[1]), r.looks.later.solid);
  assert.equal(look(r.gates.at(-1)), r.looks.finish.solid);
  assert.equal(r.gates[0].parts.beam.length, 2, 'a beam of light up from each post');
  const g0 = r.at(r.gates[0].s);
  assert.deepEqual([w.map.questMark.x, w.map.questMark.z], [g0.x, g0.z]);
  // through the first: the second comes up, the first goes, a beep
  driveTo(w, r, 200);
  assert.equal(r.gateIndex, 0);
  const beeps = w.audio.count('osc');
  driveTo(w, r, 282);
  assert.equal(r.gateIndex, 1);
  assert.equal(r.gates[0].g.visible, false);
  assert.deepEqual(r.gates.map((g) => g.g.visible).slice(1, 4), [true, true, false]);
  assert.equal(look(r.gates[1]), r.looks.next.solid);
  assert.equal(w.audio.count('osc') - beeps, 1);
  // the HUD: the time, the gate, and the best medal still in reach
  const hud = document.querySelector('.race-hud');
  assert.equal(hud.hidden, false);
  assert.match(text(document.querySelector('.race-hud-time')), /^0:\d\d\.\d$/);
  assert.equal(text(document.querySelector('.race-hud-gate')), 'Gate 2 / 12');
  assert.match(text(document.querySelector('.race-hud-medal')), /^Gold in 1:5\d$/);
  assert.equal(document.querySelector('.race-hud-medal').dataset.medal, 'gold');
  // past the gold time it's silver's turn, then bronze's
  r.clock = q.medals.gold + 1;
  driveTo(w, r, 300);
  assert.match(text(document.querySelector('.race-hud-medal')), /^Silver in 0:1\d$/);
  assert.equal(document.querySelector('.race-hud-medal').dataset.medal, 'silver');
  r.clock = q.medals.silver + 1;
  driveTo(w, r, 310);
  assert.equal(document.querySelector('.race-hud-medal').dataset.medal, 'bronze');
  // off the line more than 25 m: the warning; back on: gone
  driveTo(w, r, 320, 30);
  assert.equal(document.querySelector('.race-warn').hidden, false);
  driveTo(w, r, 330, 2);
  assert.equal(document.querySelector('.race-warn').hidden, true);
});

test('across the line inside a medal time: won with that medal, celebrated, saved, the car and police given back, and done for good', () => {
  const { w, r, q } = racing();
  driveAll(w, r, 40); // (about 85 s at 40 m/s: gold)
  assert.equal(r.state, 'over');
  assert.equal(w.qs.status[ID], 'won');
  assert.equal(w.qs.medals[ID].medal, 'gold');
  assert.ok(w.qs.medals[ID].time < q.medals.gold);
  assert.deepEqual(w.saved().medals[ID].medal, 'gold');
  const party = document.querySelector('.quest-celebrate');
  assert.match(text(party), /Quest complete.*North Campus race.*Racing.*Gold · \d:\d\d\.\d/);
  assert.ok(party.querySelector('.medal-gold'));
  w.qs.celebration.end();
  w.step(1);
  assert.ok(w.log().some((l) => /^Gold · \d:\d\d\.\d$/.test(l)), w.log().join(' | '));
  assert.deepEqual(w.calls.police, [true, false]);
  assert.deepEqual(w.calls.giveCar, [{ kind: 'sports', hex: 0xffcb05, style: 0 }], 'their own car back');
  assert.equal(document.querySelector('.race-hud').hidden, true);
  assert.equal(w.map.questLine, null);
  // done for good: greyed in the panel with its medal, and it won't start again
  const row = document.querySelectorAll('.quest-item').find((b) => /North Campus race/.test(text(b)));
  assert.equal(row.disabled, true);
  assert.match(text(row), /Won · Gold \d:\d\d\.\d/);
  w.qs.start(ID);
  assert.equal(w.qs.active, null);
  // the gates go a few seconds after
  w.step(1, 5);
  assert.equal(r.state, null);
  assert.ok(r.gates.length === 0);

  // slower, inside silver's time: won with silver
  const s = racing();
  s.r.clock = q.medals.gold + 2;
  driveAll(s.w, s.r, 1000); // (about 3.4 s more: 1:58 or so)
  assert.equal(s.w.qs.medals[ID].medal, 'silver');
});

test('lost by straying off the route, getting out, running out of time or stopping mid-race; one go, and the police come back', () => {
  const lostWith = (w, words) => {
    assert.equal(w.qs.status[ID], 'lost');
    assert.deepEqual(w.calls.police.at(-1), false, 'police back');
    w.step(1);
    assert.ok(w.log().some((l) => l.includes(words) && /Quest failed/.test(l)), w.log().join(' | '));
    assert.equal(w.qs.canStart(w.quest(ID)), false, 'no retries');
  };
  // a moment off the line is let go; more than 2 s more than 40 m off loses it
  {
    const { w, r } = racing();
    driveTo(w, r, 100, 45, 1.5);
    driveTo(w, r, 110, 0);
    assert.equal(r.state, 'race', '1.5 s off is let go');
    for (let k = 0; k < 25; k++) driveTo(w, r, 120, 45, 0.1);
    lostWith(w, 'You left the route');
  }
  // out of the car
  {
    const { w } = racing();
    w.cm.activeMode = 'person';
    w.step();
    lostWith(w, 'You got out of the car');
  }
  // the bronze time run out on the way
  {
    const { w, r, q } = racing();
    r.clock = q.medals.bronze - 0.05;
    driveTo(w, r, 50);
    driveTo(w, r, 60);
    lostWith(w, 'Out of time for a medal');
  }
  // the quest stopped, or another picked, mid-race
  {
    const { w } = racing();
    w.qs.stop();
    lostWith(w, 'You left the race');
    assert.deepEqual(w.calls.police, [true, false]);
    const v = racing().w;
    v.qs.start('comet-coffee');
    lostWith(v, 'You left the race');
    assert.equal(v.qs.active?.id, 'comet-coffee', 'the other quest followed');
  }
});
