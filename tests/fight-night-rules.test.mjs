import assert from 'node:assert/strict';
import test from 'node:test';
import { LEVELS, ROUNDS, ROUND_SECONDS, newMatch, stepMatch, makeRandom } from '../Web/js/fight-night-rules.js';

const DT = 1 / 60;
const idle = () => ({ mx: 0, mz: 0, punch: false, kick: false, grapple: false, block: false, left: false, right: false });

// a simple player: closes in, punches (a kick now and then), blocks the opponent's swings, mashes up from the canvas
function bot(m, frame) {
  const inp = idle(), [me, cpu] = m.f, d = Math.hypot(cpu.x - me.x, cpu.z - me.z);
  if (m.phase === 'count') { inp.punch = frame % 6 === 0; return inp; }
  if (cpu.act && cpu.act.t < 0.1) { inp.block = true; return inp; }
  if (d > 1.0) inp.mz = 1;
  else if (frame % 20 === 0) inp[frame % 100 === 0 ? 'kick' : 'punch'] = true;
  return inp;
}

function play(level, player, seed) {
  const m = newMatch(level, makeRandom(seed));
  stepMatch(m, DT, { ...idle(), punch: true }); // the level picked: to the bell
  const kinds = new Set();
  for (let frame = 0; m.phase !== 'over' && frame < 60 * 60 * 6; frame++) {
    stepMatch(m, DT, player(m, frame));
    for (const e of m.events) kinds.add(e.kind);
    for (const f of m.f) {
      assert.ok(Number.isFinite(f.x) && Number.isFinite(f.z) && Number.isFinite(f.hp) && Number.isFinite(f.st));
      assert.ok(Math.abs(f.x) <= 2.66 && Math.abs(f.z) <= 2.66, 'inside the ropes');
    }
  }
  return { m, kinds };
}

test('picking a level wraps around and Space starts the bout', () => {
  const m = newMatch(0, makeRandom(1));
  stepMatch(m, DT, { ...idle(), left: true });
  assert.equal(m.level, LEVELS.length - 1);
  stepMatch(m, DT, { ...idle(), right: true });
  assert.equal(m.level, 0);
  stepMatch(m, DT, { ...idle(), punch: true });
  assert.equal(m.phase, 'intro');
});

test('the player can win: the simple player beats Easy', () => {
  let wins = 0;
  for (let seed = 1; seed <= 10; seed++) if (play(0, bot, seed).m.winner === 0) wins++;
  assert.ok(wins >= 7, `won ${wins} of 10`);
});

test('the player can lose: standing still loses at every level, by knockout', () => {
  for (let level = 0; level < LEVELS.length; level++) {
    const { m, kinds } = play(level, () => idle(), 7 + level);
    assert.equal(m.phase, 'over');
    assert.equal(m.winner, 1);
    assert.equal(m.method, 'KO');
    assert.ok(kinds.has('knockdown') && kinds.has('count'));
  }
});

test('harder levels are harder for the same player', () => {
  const rate = (level) => { let w = 0; for (let s = 1; s <= 12; s++) if (play(level, bot, 100 + s).m.winner === 0) w++; return w; };
  const easy = rate(0), hard = rate(2);
  assert.ok(easy > hard, `easy ${easy} vs hard ${hard}`);
});

// punching as fast as the keys allow: in close, a press every 5 frames, and mashing up from the canvas
function spam(m, frame) {
  const inp = idle(), [me, cpu] = m.f, d = Math.hypot(cpu.x - me.x, cpu.z - me.z);
  if (m.phase === 'count') { inp.punch = frame % 5 === 0; return inp; }
  if (d > 0.95) inp.mz = 1;
  if (frame % 5 === 0 && d <= 1.1) inp.punch = true;
  return inp;
}

test('punching as fast as possible does not beat Hard', () => {
  let wins = 0;
  for (let seed = 1; seed <= 12; seed++) if (play(2, spam, 200 + seed).m.winner === 0) wins++;
  assert.ok(wins <= 3, `spam won ${wins} of 12 against Hard`);
});

test('a strike into a guard leaves its thrower off balance', () => {
  const m = newMatch(2, makeRandom(9));
  stepMatch(m, DT, { ...idle(), punch: true });
  while (m.phase !== 'fight') stepMatch(m, DT, idle());
  m.f[0].x = -0.45; m.f[1].x = 0.45;
  m.ai.blockT = 99;
  stepMatch(m, DT, { ...idle(), punch: true });
  let blocked = false;
  for (let i = 0; i < 30 && !blocked; i++) { stepMatch(m, DT, idle()); blocked = m.events.some((e) => e.kind === 'block' && e.who === 0); }
  assert.ok(blocked);
  assert.ok(m.f[0].stun > 0.2 && !m.f[0].act);
});

test('a bout with nobody knocked out goes the three rounds to a decision', () => {
  // both sides kept apart: the player backs away and blocks, so the clock runs out
  const shy = (m) => ({ ...idle(), mz: -1, block: true });
  const m = newMatch(0, makeRandom(3));
  m.level = 0;
  stepMatch(m, DT, { ...idle(), punch: true });
  let rounds = new Set();
  for (let frame = 0; m.phase !== 'over' && frame < 60 * 60 * 6; frame++) {
    stepMatch(m, DT, shy(m));
    rounds.add(m.round);
    // keep the opponent from landing anything, to reach the final bell
    m.f[0].hp = 100;
  }
  assert.equal(m.phase, 'over');
  assert.equal(m.method, 'decision');
  assert.equal(rounds.size, ROUNDS);
  assert.ok(m.t >= 0 && ROUND_SECONDS > 0);
});

test('running into the ropes bounces the fighter back with a boosted next blow', () => {
  const m = newMatch(0, makeRandom(5));
  stepMatch(m, DT, { ...idle(), punch: true });
  while (m.phase !== 'fight') stepMatch(m, DT, idle());
  m.ai.blockT = 99; // the opponent stays put, guarding
  let roped = false;
  for (let i = 0; i < 120 && !roped; i++) {
    stepMatch(m, DT, { ...idle(), mz: -1 });
    roped = m.events.some((e) => e.kind === 'rope' && e.who === 0);
  }
  assert.ok(roped);
  assert.ok(m.f[0].boost > 0 && m.f[0].bounce);
});
