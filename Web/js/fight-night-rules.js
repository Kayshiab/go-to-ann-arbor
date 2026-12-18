// Fight Night layer 4: the rules of the player's bout, with no drawing in them, so a whole match can be played out in
// a test (tests/fight-night-rules.test.mjs). fight-night-play.js reads the keys into `input`, calls stepMatch each
// frame and draws what it finds; everything here is in the ring's own metres (x across the field, z along it, the
// middle of the canvas at 0, 0).

const ROPES = 2.65; // as far from the middle as a fighter's feet go: past it, they're into the ropes
const ROUND_SECONDS = 60;
const BLOCK_STAGGER = 0.35; // how long a strike that hits a guard leaves its thrower off balance
const ROUNDS = 3;
const REST_SECONDS = 5;
const INTRO_SECONDS = 2.5;

// Each move: how long it winds up, how long it can land, how long to recover, how far it reaches, what it does
// and what it costs in stamina. A throw (grapple) can't be blocked but is stuffed by a strike already landing.
const MOVES = {
  punch: { wind: 0.12, active: 0.08, recover: 0.22, reach: 1.05, damage: 6, cost: 7, stun: 0.3, push: 0.25 },
  kick: { wind: 0.26, active: 0.1, recover: 0.36, reach: 1.4, damage: 11, cost: 13, stun: 0.45, push: 0.4 },
  grapple: { wind: 0.14, active: 0.1, recover: 0.45, reach: 0.8, damage: 13, cost: 18, stun: 0, push: 0 }
};

// The opponent at each level: how long it takes to see an attack coming, how often it attacks and blocks, how
// hard it hits, how often it rethinks, and how likely it is to stay down on the count (more each knockdown)
const LEVELS = [
  { name: 'Easy', react: 0.7, aggro: 0.35, block: 0.12, power: 0.7, think: 0.8, stayDown: 0.5, counter: 0 },
  { name: 'Medium', react: 0.42, aggro: 0.6, block: 0.3, power: 1.0, think: 0.45, stayDown: 0.3, counter: 0.45 },
  { name: 'Hard', react: 0.16, aggro: 0.9, block: 0.55, power: 1.5, think: 0.22, stayDown: 0.1, counter: 1 }
];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// A small seeded random (mulberry32), so a test can replay the same bout
function makeRandom(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fighter(x) {
  return { x, z: 0, face: 0, hp: 100, st: 100, act: null, stun: 0, block: false, thrown: 0, boost: 0,
    bounce: null, knockdowns: 0, points: 0, moving: 0, getUp: 0, combo: 0, comboT: 0 };
}

function newMatch(level = 0, random = Math.random) {
  return { phase: 'select', level, round: 1, clock: ROUND_SECONDS, t: 0, random,
    f: [fighter(-1.4), fighter(1.4)], down: -1, count: 0, winner: -1, method: '', events: [],
    ai: { t: 0, intent: 'approach', strafe: 1, blockT: 0, seen: null, reactT: -1, wantMove: null } };
}

// back to the two corners for a new round or after a knockdown
function separate(m) {
  const [a, b] = m.f;
  a.x = -1.4; a.z = 0; b.x = 1.4; b.z = 0;
  for (const f of m.f) { f.act = null; f.stun = 0; f.thrown = 0; f.bounce = null; f.block = false; }
}

function emit(m, kind, who, extra) { m.events.push({ kind, who, ...extra }); }

// One frame. input = { mx, mz (-1..1: strafe, toward the opponent), punch, kick, grapple (pressed this frame), block
// (held), left, right (pressed this frame, for picking the level) }. Events this frame are left in m.events.
function stepMatch(m, dt, input) {
  m.events.length = 0;
  m.t += dt;
  if (m.phase === 'select') {
    if (input.left) m.level = (m.level + LEVELS.length - 1) % LEVELS.length;
    if (input.right) m.level = (m.level + 1) % LEVELS.length;
    if (input.punch) { m.phase = 'intro'; m.t = 0; emit(m, 'bell', -1); }
    return m;
  }
  if (m.phase === 'intro') {
    if (m.t >= INTRO_SECONDS) { m.phase = 'fight'; m.t = 0; emit(m, 'fight', -1); }
    return m;
  }
  if (m.phase === 'rest') {
    if (m.t >= REST_SECONDS) {
      m.round++; m.clock = ROUND_SECONDS; m.phase = 'intro'; m.t = 0; emit(m, 'bell', -1);
    }
    return m;
  }
  if (m.phase === 'count') return countStep(m, dt, input);
  if (m.phase !== 'fight') return m;

  m.clock -= dt;
  const cpu = aiInput(m, dt);
  fighterStep(m, 0, dt, input);
  fighterStep(m, 1, dt, cpu);
  keepApart(m);
  for (let i = 0; i < 2; i++) {
    const f = m.f[i];
    if (f.hp <= 0 && m.phase === 'fight') {
      f.hp = 0; f.knockdowns++; m.f[1 - i].points += 15;
      m.phase = 'count'; m.down = i; m.count = 0; m.t = 0; f.getUp = 0; f.act = null; f.block = false;
      // the opponent decides now whether (and on which count) it will get up
      if (i === 1) {
        const L = LEVELS[m.level], stay = f.knockdowns >= 3 || m.random() < L.stayDown + 0.2 * (f.knockdowns - 1);
        m.ai.upAt = stay ? 99 : 3 + Math.floor(m.random() * 6);
      }
      emit(m, 'knockdown', i);
      return m;
    }
  }
  if (m.clock <= 0) {
    m.clock = 0;
    emit(m, 'bell', -1);
    if (m.round < ROUNDS) {
      m.phase = 'rest'; m.t = 0; separate(m);
      for (const f of m.f) { f.hp = Math.min(100, f.hp + 15); f.st = 100; }
      emit(m, 'roundEnd', -1);
    } else {
      const [a, b] = m.f;
      m.phase = 'over'; m.t = 0; m.method = 'decision';
      m.winner = a.points > b.points ? 0 : b.points > a.points ? 1 : -1;
      emit(m, 'over', m.winner);
    }
  }
  return m;
}

// the referee's count: one a second to ten. The player gets up by pressing punch over and over, faster than the
// meter drains (harder each time they've been down; not at all a third time); the opponent gets up on the count it chose when it went down, or stays down
function countStep(m, dt, input) {
  const i = m.down, f = m.f[i];
  const before = m.count;
  m.count = Math.min(10, Math.floor(m.t) + 1);
  if (m.count !== before) emit(m, 'count', i, { n: m.count });
  let up = false;
  if (i === 0) {
    f.getUp = Math.max(0, f.getUp - dt * 0.2);
    if (input.punch && f.knockdowns < 3) f.getUp += 0.11 / Math.sqrt(f.knockdowns);
    up = f.getUp >= 1;
  } else up = m.count >= m.ai.upAt;
  if (up && m.count < 10) {
    f.hp = Math.max(15, 40 - 10 * (f.knockdowns - 1));
    f.st = Math.max(f.st, 60);
    m.phase = 'fight'; m.down = -1; m.t = 0; separate(m);
    emit(m, 'up', i);
  } else if (m.t >= 10) {
    m.phase = 'over'; m.t = 0; m.winner = 1 - i; m.method = 'KO';
    emit(m, 'over', m.winner);
  }
  return m;
}

function fighterStep(m, i, dt, inp) {
  const f = m.f[i], o = m.f[1 - i];
  f.stun = Math.max(0, f.stun - dt);
  if ((f.comboT -= dt) <= 0) f.combo = 0;
  f.boost = Math.max(0, f.boost - dt);
  // thrown: on the canvas for a moment, then back up
  if (f.thrown > 0) { f.thrown = Math.max(0, f.thrown - dt); f.block = false; f.moving = 0; return; }

  // a move under way: through its wind-up to where it can land (checked once), then the recovery
  if (f.act) {
    const mv = MOVES[f.act.move], was = f.act.t;
    f.act.t += dt;
    if (was < mv.wind && f.act.t >= mv.wind) land(m, i);
    if (f.act && f.act.t >= mv.wind + mv.active + mv.recover) f.act = null;
  }
  const busy = !!f.act || f.stun > 0;
  f.block = !busy && !!inp.block && f.st > 0;
  f.st = clamp(f.st + dt * (f.block ? 3 : f.act ? 0 : 14) - (f.block ? dt * 4 : 0), 0, 100);

  if (!busy) {
    const want = inp.grapple ? 'grapple' : inp.kick ? 'kick' : inp.punch ? 'punch' : null;
    if (want) {
      const mv = MOVES[want];
      if (f.st >= mv.cost) {
        f.st -= mv.cost; f.alt = f.alt ? 0 : 1; f.act = { move: want, t: 0, alt: f.alt, landed: false };
        f.block = false;
        emit(m, 'swing', i, { move: want });
      } else emit(m, 'tired', i);
    }
  }

  // moving: toward or away from the opponent and round them (slower blocking or tired), plus any bounce off the ropes
  const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
  const speed = f.act || f.stun > 0 ? 0 : (f.block ? 0.7 : 1.7) * (f.st < 20 ? 0.7 : 1);
  const mz = clamp(inp.mz || 0, -1, 1), mx = clamp(inp.mx || 0, -1, 1);
  let vx = (ux * mz - uz * mx) * speed, vz = (uz * mz + ux * mx) * speed;
  f.moving = Math.hypot(vx, vz);
  if (f.bounce) {
    vx += f.bounce.vx * f.bounce.t / 0.45; vz += f.bounce.vz * f.bounce.t / 0.45;
    if ((f.bounce.t -= dt) <= 0) f.bounce = null;
  }
  f.x += vx * dt; f.z += vz * dt;
  // into the ropes moving out: thrown back toward the middle, and the next blow lands harder
  for (const axis of ['x', 'z']) {
    const v = axis === 'x' ? vx : vz;
    if (Math.abs(f[axis]) > ROPES) {
      const out = Math.sign(f[axis]);
      f[axis] = out * ROPES;
      if (v * out > 0.8 && !f.bounce) {
        f.bounce = { vx: axis === 'x' ? -out * 4.5 : 0, vz: axis === 'z' ? -out * 4.5 : 0, t: 0.45 };
        f.boost = 1.2;
        emit(m, 'rope', i);
      }
    }
  }
  f.face = Math.atan2(o.x - f.x, o.z - f.z);
}

// a move reaching where it can land: in reach, a strike hurts unless blocked; a throw lands unless the other is
// already landing a strike of their own
function land(m, i) {
  const f = m.f[i], o = m.f[1 - i], mv = MOVES[f.act.move];
  const d = Math.hypot(o.x - f.x, o.z - f.z);
  if (d > mv.reach || o.thrown > 0) { emit(m, 'miss', i, { move: f.act.move }); return; }
  const power = (i === 1 ? LEVELS[m.level].power : 1) * (f.boost > 0 ? 1.5 : 1) * (f.st < 20 ? 0.7 : 1);
  if (f.act.move === 'grapple') {
    const om = o.act && MOVES[o.act.move];
    if (om && o.act.move !== 'grapple' && o.act.t >= om.wind * 0.5) { emit(m, 'stuffed', i); return; }
    const dmg = mv.damage * power;
    o.hp -= dmg; f.points += dmg; o.thrown = 1.2; o.act = null; o.block = false;
    f.act.landed = true; f.boost = 0;
    emit(m, 'throw', i, { damage: dmg });
    return;
  }
  if (o.block) {
    // a strike into a guard: a little gets through, and the attacker is knocked off balance for a moment (a gap a
    // good opponent hits; fight-night-play.js shows them rocked back)
    const dmg = mv.damage * power * 0.1;
    o.hp -= dmg; o.st = Math.max(0, o.st - 6); f.points += dmg;
    pushBack(o, f, mv.push * 0.5);
    const move = f.act.move;
    f.act = null; f.stun = BLOCK_STAGGER;
    if (i === 0) m.ai.punish = true;
    emit(m, 'block', i, { damage: dmg, move });
    return;
  }
  const dmg = mv.damage * power;
  // hit after hit in quick succession stuns less each time, so a flurry can't keep anyone helpless
  o.stun = mv.stun * 0.5 ** o.combo; o.combo++; o.comboT = 0.9;
  o.hp -= dmg; f.points += dmg; o.act = null;
  pushBack(o, f, mv.push);
  f.act.landed = true; f.boost = 0;
  emit(m, 'hit', i, { damage: dmg, move: f.act.move, boosted: power > 1.2 });
}

function pushBack(o, f, by) {
  const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz) || 1;
  o.x = clamp(o.x + dx / d * by, -ROPES, ROPES); o.z = clamp(o.z + dz / d * by, -ROPES, ROPES);
}

function keepApart(m) {
  const [a, b] = m.f, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
  if (d >= 0.6) return;
  const push = (0.6 - d) / 2, ux = d ? dx / d : 1, uz = d ? dz / d : 0;
  a.x -= ux * push; a.z -= uz * push; b.x += ux * push; b.z += uz * push;
  for (const f of m.f) { f.x = clamp(f.x, -ROPES, ROPES); f.z = clamp(f.z, -ROPES, ROPES); }
}

// The opponent's hands on the controls: it rethinks every so often (sooner the harder it is), closes in, picks a
// move when in reach, backs off to get its breath, and blocks when it sees an attack coming in time
function aiInput(m, dt) {
  const L = LEVELS[m.level], ai = m.ai, me = m.f[1], you = m.f[0], r = m.random;
  const d = Math.hypot(you.x - me.x, you.z - me.z);
  const out = { mx: 0, mz: 0, punch: false, kick: false, grapple: false, block: false };
  // seeing the player's attack start, and reacting after its reaction time (if it still matters)
  if (you.act && ai.seen !== you.act) { ai.seen = you.act; ai.reactT = L.react; ai.willBlock = r() < L.block * 2; }
  if (ai.reactT >= 0 && (ai.reactT -= dt) < 0 && ai.willBlock && you.act) ai.blockT = 0.5;
  // the player's strike bounced off its guard and left them off balance: drop the guard and make them pay
  if (ai.punish) {
    ai.punish = false;
    if (r() < L.counter && me.st >= MOVES.punch.cost) {
      ai.blockT = 0; ai.intent = d <= MOVES.punch.reach ? 'punch' : 'kick'; ai.t = L.think;
    }
  }
  if (ai.blockT > 0) { ai.blockT -= dt; out.block = true; return out; }
  // the player's move missed or was blocked and they're still recovering: a stronger opponent makes them pay
  const rec = you.act && you.act.t > MOVES[you.act.move].wind + MOVES[you.act.move].active && !you.act.landed;
  if (rec && you.act !== ai.punished) {
    ai.punished = you.act;
    if (r() < L.counter && !me.act && me.st >= MOVES.punch.cost) {
      ai.intent = d <= MOVES.punch.reach ? 'punch' : 'kick'; ai.t = L.think;
    }
  }

  if ((ai.t -= dt) <= 0) {
    ai.t = L.think * (0.6 + r() * 0.8);
    ai.strafe = r() < 0.5 ? -1 : 1;
    if (me.st < 22) ai.intent = 'breathe';
    else if (d > 1.15) ai.intent = 'approach';
    else if (r() < L.aggro) {
      const roll = r(), grabby = you.block ? 0.5 : 0.12;
      ai.intent = roll < grabby ? 'grapple' : roll < grabby + 0.3 ? 'kick' : 'punch';
    } else ai.intent = r() < L.block ? 'guard' : 'circle';
  }
  switch (ai.intent) {
    case 'approach': out.mz = 1; out.mx = ai.strafe * 0.3; break;
    case 'breathe': out.mz = -1; out.mx = ai.strafe * 0.5; if (d < 1.2) out.block = true; break;
    case 'circle': out.mx = ai.strafe; out.mz = d > 1.1 ? 0.4 : -0.2; break;
    case 'guard': out.block = true; break;
    default: {
      const reach = MOVES[ai.intent].reach;
      if (d > reach * 0.95) out.mz = 1;
      else { out[ai.intent] = true; ai.intent = 'circle'; ai.t = Math.min(ai.t, 0.2 + L.think * 0.6); }
    }
  }
  return out;
}

export { MOVES, LEVELS, ROPES, ROUNDS, ROUND_SECONDS, REST_SECONDS, INTRO_SECONDS, newMatch, stepMatch, makeRandom };
