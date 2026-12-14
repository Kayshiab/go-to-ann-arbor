// Combat quests (docs/quests/combat.md): the Diag fight set out and started, punches, parries and the red warning,
// the waves to a win, and the ways it's lost.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeWorld, rumbles } from './harness.mjs';

const ID = 'diag-fight';
const text = (el) => el?.textContent ?? '';
const segs = () => document.querySelectorAll('.qf-seg');
const lost = () => document.querySelectorAll('.qf-seg.lost').length;

// the fight followed, the player walked up to it and stepped in
function fightOn() {
  const w = makeWorld();
  w.qs.start(ID);
  const q = w.quest(ID);
  w.moveTo(q.at.x, q.at.z + 3);
  w.step();
  assert.equal(w.qs.interact(), true);
  w.step();
  return { w, q, f: w.qs.fight };
}
// nobody swings for a while (or only `who`)
function holdOff(f, who = null) { for (const p of f.people) p.cooldown = p === who ? 0 : 999; }
// `p` brought to the middle of the fight and the player squared up to it, `d` metres off and facing it; everyone
// else still up stood off out of reach
function squareUp(w, p, d = 1.2) {
  const at = w.quest(ID).at, pp = w.cm.entities.person;
  p.x = at.x; p.z = at.z;
  for (const o of w.qs.fight.people) if (o !== p && !o.down) { o.x = at.x + 9; o.z = at.z + (o.i - 3) * 1.5; }
  pp.position.set(p.x, 0, p.z - d);
  pp.heading = 0; // (facing +z, at it)
}
// steps until `done`, at most `secs`
function stepUntil(w, done, secs = 5) {
  for (let t = 0; t < secs && !done(); t += 1 / 60) w.step(1 / 60);
  return done();
}

test('the fight is set out only near, waits to be stepped into, then turns on the player', () => {
  const w = makeWorld();
  w.qs.start(ID);
  const q = w.quest(ID), f = w.qs.fight;
  w.moveTo(q.at.x + 500, q.at.z);
  w.step();
  assert.equal(f.state, null, 'nothing set out 500 m away');
  w.moveTo(q.at.x + 30, q.at.z);
  w.step();
  assert.equal(f.state, 'idle');
  assert.deepEqual(f.people.map((p) => p.role), ['brawler', 'brawler', 'onlooker', 'onlooker', 'onlooker', 'onlooker', 'onlooker']);
  assert.equal(f.ring.visible, true, 'the cyan ring round the two');
  assert.equal(f.people.some((p) => p.hostile), false);
  // the prompt only within the quest's radius, on foot
  const prompt = document.getElementById('quest-prompt');
  assert.equal(prompt.hidden, true);
  w.moveTo(q.at.x, q.at.z + 3);
  w.step();
  assert.equal(prompt.hidden, false);
  assert.match(text(prompt), /Break it up/);
  assert.equal(w.qs.hintWords(), 'Break it up');
  // stepped in: the two turn on them, fists up, the health bar shown full, the touch buttons up
  w.qs.interact();
  w.step(1);
  assert.equal(f.state, 'fight');
  assert.equal(w.qs.fighting, true);
  assert.deepEqual(f.people.filter((p) => p.hostile).map((p) => [p.role, p.health]), [['brawler', 3], ['brawler', 3]]);
  assert.equal(w.cm.entities.person.rig.fist, f.playerFist);
  assert.ok(f.playerFist.guard > 0.9);
  assert.equal(w.cm.fightShake, true);
  assert.equal(f.overlay.hidden, false);
  assert.equal(segs().length, q.playerHealth);
  assert.equal(lost(), 0);
  assert.equal(document.getElementById('quest-fight-pad').hidden, false);
  assert.equal(w.qs.hintWords(), 'Punch');
  assert.equal(prompt.hidden, true, 'no prompt once it\'s on');
  assert.ok(w.log().includes('They turned on you'));
  assert.match(text(document.getElementById('hud-quest')), /Wave 1 of 3 · 2 left/);
});

test('a punch lands as the fist gets there: damage, health bar, smoke, sound, shake; misses and mashing do nothing', () => {
  const { w, f } = fightOn();
  holdOff(f);
  const [a] = f.people;
  squareUp(w, a);
  w.step();
  const oscillators = w.audio.count('osc');
  f.attack();
  assert.equal(a.health, 3, 'not yet: the fist is still going out');
  w.step(0.07);
  assert.equal(a.health, 2);
  assert.equal(a.fist.flinch > 0.5, true, 'snapped back by it');
  assert.ok(f.puffs.some((p) => p.m.visible), 'a puff of smoke');
  assert.ok(w.audio.count('osc') > oscillators, 'the thump');
  assert.ok(w.cm.jolt >= 0.7, 'the camera shaken');
  assert.ok(rumbles.length > 0);
  w.step();
  assert.equal(a.barFill.style.width, '67%', 'their health bar');
  // a second punch inside the recovery is ignored
  f.attack();
  w.step(0.1);
  assert.equal(a.health, 2);
  // facing away from them: a whoosh at nothing
  w.step(0.4);
  squareUp(w, a);
  w.cm.entities.person.heading = Math.PI;
  const noise = w.audio.count('noise');
  f.attack();
  w.step(0.1);
  assert.equal(a.health, 2);
  assert.ok(w.audio.count('noise') > noise, 'a whoosh');
  // out of reach: nothing
  w.step(0.4);
  squareUp(w, a, 2.6);
  f.attack();
  w.step(0.1);
  assert.equal(a.health, 2);
});

test('the red warning shows as a punch winds up; parried it staggers them for a double hit, missed it costs health', () => {
  const { w, f } = fightOn();
  const [a, b] = f.people;
  holdOff(f, a);
  squareUp(w, a);
  assert.ok(stepUntil(w, () => a.state === 'telegraph'), 'they wind up');
  w.step();
  assert.equal(a.warn.hidden, false, 'the warning over their head');
  assert.match(text(a.warn), /!/);
  // parried while it shows: blocked, no health lost, they reel, and the next punch does double
  f.parry();
  assert.equal(a.parried, true);
  assert.ok(stepUntil(w, () => a.state === 'stagger'));
  assert.equal(f.health, 5);
  assert.equal(lost(), 0);
  assert.ok(a.staggered > 0);
  w.step(0.4);
  squareUp(w, a);
  f.attack();
  w.step(0.07);
  assert.equal(a.health, 1, 'double damage on one reeling');
  // the other one's punch, not parried: a segment of health gone, the screen's edges flashed
  holdOff(f, b);
  squareUp(w, b);
  assert.ok(stepUntil(w, () => f.health < 5), 'their punch lands');
  assert.equal(f.health, 4);
  assert.equal(lost(), 1);
  assert.equal(f.flash.classList.contains('on'), true);
  // a parry with nothing coming leaves the player open: no punch for half a second
  holdOff(f);
  w.step(1);
  f.parry();
  assert.equal(f.busy, 0.5);
  f.attack();
  assert.equal(f.pending ?? null, null, 'open, so no punch');
});

test('three waves, the onlookers joining in, to a win with a celebration; the beaten get up and walk off', () => {
  const { w, q, f } = fightOn();
  // each one still up knocked out by the player's own punches
  const beat = () => {
    for (const p of f.people.filter((o) => o.hostile && !o.down)) {
      holdOff(f);
      p.health = 1;
      squareUp(w, p);
      w.step(0.5);
      squareUp(w, p);
      f.attack();
      w.step(0.07);
      assert.equal(p.down, true, `#${p.i} down`);
    }
    w.step();
  };
  beat();
  assert.equal(f.wave, 1);
  const two = f.people.filter((p) => p.hostile && !p.down);
  assert.deepEqual(two.map((p) => [p.role, p.health, p.telegraph]), [['onlooker', 3, 0.45], ['onlooker', 3, 0.45]]);
  w.step(1);
  assert.ok(w.log().includes('Their friends jumped in'));
  beat();
  assert.equal(f.wave, 2);
  const last = f.people.filter((p) => p.hostile && !p.down);
  assert.deepEqual(last.map((p) => [p.health, p.telegraph]), [[q.waves[2].health, q.waves[2].telegraph]]);
  w.step(1);
  assert.ok(w.log().includes('One more steps up'));
  beat();
  // won: saved, celebrated, the player's fists down and the shake off
  assert.equal(w.qs.status[ID], 'won');
  assert.equal(w.saved().status[ID], 'won');
  assert.match(text(document.querySelector('.quest-celebrate')), /Quest complete.*Break up a fight on the Diag.*Combat/);
  w.qs.celebration.end();
  w.step(1);
  assert.ok(w.log().includes('Fight broken up'));
  assert.equal(w.cm.entities.person.rig.fist, null);
  assert.equal(w.cm.fightShake, false);
  assert.equal(f.overlay.hidden, true);
  assert.equal(f.state, 'over', 'left to wind down');
  // the beaten get back up and leave, the onlookers with them
  w.step(1 / 30, 30 * 8);
  assert.equal(f.people.filter((p) => p.down).length, 0);
  assert.ok(f.people.every((p) => p.leaving));
});

test('lost by being knocked out, walking off or getting in a car; retried after; keys and caps', () => {
  // five punches taken: knocked down, lost, and it can be tried again
  {
    const { w, f } = fightOn();
    holdOff(f);
    for (let k = 0; k < 5; k++) f.hurt(f.people[0]);
    assert.equal(w.calls.knockDown.length, 1);
    assert.equal(w.qs.status[ID], 'lost');
    w.step(1);
    assert.ok(w.log().some((l) => /You got knocked out · Quest failed/.test(l)));
    assert.equal(w.cm.entities.person.rig.fist, null);
    assert.equal(w.qs.canStart(w.quest(ID)), true);
    w.qs.start(ID);
    w.step();
    assert.equal(f.state, 'idle', 'set out afresh for the retry');
    assert.equal(f.people.some((p) => p.hostile), false);
  }
  // walked more than 40 m off
  {
    const { w, q } = fightOn();
    w.moveTo(q.at.x + 45, q.at.z);
    w.step();
    assert.equal(w.qs.status[ID], 'lost');
    w.step(1);
    assert.ok(w.log().some((l) => /walked away/.test(l)));
  }
  // got in a car
  {
    const { w } = fightOn();
    w.cm.activeMode = 'car';
    w.step();
    assert.equal(w.qs.status[ID], 'lost');
    w.step(1);
    assert.ok(w.log().some((l) => /You left the fight/.test(l)));
  }
  // J punches and K parries; the controller's B parries only in a fight; no more than three attack at once
  {
    const { w, f } = fightOn();
    holdOff(f);
    const key = (code) => window.dispatchEvent(Object.assign(new Event('keydown'), { code }));
    key('KeyJ');
    assert.ok(f.busy > 0, 'J punched');
    w.step(0.5);
    key('KeyK');
    assert.ok(f.blockShow > 0, 'K parried');
    assert.equal(w.qs.parry(), true);
    f.rouse(f.people, { health: 3, telegraph: 0.5 });
    w.step();
    assert.equal(f.people.filter((p) => p.engaged).length, 3);
    w.qs.stop();
    assert.equal(w.qs.parry(), false, 'B is the horn again');
  }
});
