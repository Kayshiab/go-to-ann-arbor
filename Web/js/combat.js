import { RUN_SPEED, SPRINT_SPEED } from './sprint.js';
import { createTrialCombat } from './trial-combat.js';

const PLAYER_HP = 100;
const PLAYER_DAMAGE_MULTIPLIER = 1.95;
const PLAYER_REGEN_MULTIPLIER = 2;
const KILL_REGEN_SECONDS = 5;
const SWORD_DAMAGE_MULTIPLIER = 0.675;
const SWORD_COMBO_WINDOW = 0.9;
const SWORD_COMBO_BONUS = 0.2;
const BLOCK_DAMAGE = 12;
const ESCAPE_TIME = 30;
const MAX_OPPONENTS = 2;
const REGEN_IN_FIGHT = 2;
const REGEN_OUTSIDE = 10;
const NPC_KNOCKOUT = 5;
const PLAYER_KNOCKOUT = 2.3;
export const COMBAT_FALL_TIME = 1.25;
export const COMBAT_GET_UP_TIME = 1.05;
export const COMBAT_PUSH_DRAG = 4;
const BLOCK_STUN = 0.22;
const CHARGE_DELAY = 0.18;
const CHARGE_RAMP = 0.77;
const CHARGE_HIT_PENALTY = 0.15;
const MAX_HIT_POWER = 2.8;
const BOOM_SPEED = SPRINT_SPEED * 0.9;
const TRIAL_HEAL = 35;
const TACKLE_WINDUP = 0.52;
const TACKLE_SPEED = 14;
const TACKLE_DURATION = 1.05;
const TACKLE_COOLDOWN = 4.5;
const TACKLE_GET_UP_AFTER = 1.45;
const QUICK_FALL_TIME = 0.38;
const QUICK_RISE_TIME = 0.62;
const tackleMove = { damage: 14, reach: 1.12, minFacing: -1, height: 0.65, knockback: 0.62, forceDown: true };

const moves = {
  punch: { damage: 16, reach: 1.65, windup: 0.13, duration: 0.43 },
  kick: { damage: 22, reach: 2.05, windup: 0.24, duration: 0.68 }
};
const chargedMoves = {
  roundhouse: { ...moves.punch, reach: 1.9, windup: 0.14, duration: 0.62 },
  crane: { ...moves.kick, reach: 2.25, windup: 0.17, duration: 0.75 },
  flying: { ...moves.kick, reach: 2.55, windup: 0.13, duration: 0.7 }
};
const swordSlashTiming = { windup: 0.035, sweep: 0.105, duration: 0.28 };
const stickMoves = {
  swing: { damage: 33, reach: 2.8, windup: 0.18, duration: 0.60 },
  slam: { damage: 58, reach: 1.85, minFacing: -1, windup: 0, duration: 0.43,
    slam: true, knockback: 1.15, knockDown: true },
  sword: { damage: 30, reach: 2.38, ...swordSlashTiming },
  overhead: { damage: 56, reach: 2.5, height: 2.5, ...swordSlashTiming, slam: true, knockDown: true }
};
const ratings = ['MISSED!', 'GLANCING', 'WEAK', 'SOLID', 'HEAVY', 'CRUSHING', 'BOOOOM'];
const personalities = [
  { hp: 60, power: 0.64, skill: 0.12, chase: 0, speed: 3.2 },
  { hp: 75, power: 0.76, skill: 0.24, chase: 12, speed: 3.7 },
  { hp: 90, power: 0.86, skill: 0.43, chase: 6, speed: 4.2 },
  { hp: 105, power: 1.04, skill: 0.65, chase: 18, speed: 4.6 },
  { hp: 120, power: 1.22, skill: 0.85, chase: 28, speed: 5.2 }
];

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const forward = (heading, x, z) => Math.sin(heading) * x + Math.cos(heading) * z;
const angleTo = (x, z) => Math.atan2(x, z);
const chargeLevel = (heldFor) => clamp((heldFor - CHARGE_DELAY) / CHARGE_RAMP, 0, 1);
const stickSwingArc = (charge) => 0.72 + charge * 1.4;
const weaponArc = (mode, charge) => mode === 'swing' ? stickSwingArc(charge)
  : mode === 'sword' ? Math.PI * 0.49 : 0.53;
const sweepProgress = (time, move) => clamp((time - move.windup) / move.sweep, 0, 1);

function attackPose(attack, blocking) {
  if (!attack) return blocking ? { block: true } : null;
  const { kind, time, style, stickMode } = attack;
  if (stickMode) {
    const move = stickMoves[stickMode];
    const { windup, duration } = move;
    const pose = { stickMode, weapon: attack.weapon, arc: weaponArc(stickMode, attack.charge) };
    if (move.sweep) {
      const end = windup + move.sweep;
      const load = 0.68 + 0.32 * clamp(time / windup, 0, 1);
      return { ...pose, swing: sweepProgress(time, move), sweeping: time >= windup && time <= end,
        amount: load * (1 - clamp((time - end) / (duration - end), 0, 1)) };
    }
    if (move.slam) {
      if (!attack.landed) return { ...pose, swing: 0, amount: 1 };
      return { ...pose, swing: 1, amount: 1 - clamp((time - 0.07) / (duration - 0.07), 0, 1) };
    }
    const follow = clamp((time - windup) / 0.12, 0, 1);
    const swing = time < windup ? time / windup * 0.5 : 0.5 + follow * 0.5;
    const amount = time < windup ? 0.68 + time / windup * 0.32
      : 1 - clamp((time - windup - 0.12) / (duration - windup - 0.12), 0, 1);
    return { ...pose, swing, amount };
  }
  const { windup, duration } = chargedMoves[style] ?? moves[kind];
  const phase = time < windup ? time / windup : 1 - (time - windup) / (duration - windup);
  const amount = Math.sin(clamp(phase, 0, 1) * Math.PI / 2);
  if (!style) return { kind, amount: Math.max(0.12, amount) };
  const load = time < windup ? (0.3 + attack.charge * 0.7) * (1 - time / windup) : 0;
  return { kind, style, amount: Math.max(amount, load), swing: Math.min(1, time / (windup + 0.025)) };
}

function contact(a, b, move, charge = 0) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const distance = Math.max(0.001, Math.hypot(dx, dz));
  const alignment = distance < 0.12 ? 1 : clamp(forward(a.heading, dx, dz) / distance, -1, 1);
  const minFacing = move.minFacing ?? 0.48;
  if (distance > move.reach || alignment < minFacing || Math.abs(a.y - b.y) > (move.height ?? 1.25)) return null;
  const x = distance < 0.12 ? Math.sin(a.heading) : dx / distance;
  const z = distance < 0.12 ? Math.cos(a.heading) : dz / distance;
  const approach = Math.max(0, (a.vx || 0) * x + (a.vz || 0) * z);
  const running = clamp((approach - 2.4) / (RUN_SPEED - 2.4), 0, 1) * 0.64;
  const sprinting = clamp((approach - RUN_SPEED) / (SPRINT_SPEED - RUN_SPEED), 0, 1) * 0.38;
  const momentum = running + sprinting + (a.jumping ? 0.46 : 0);
  const clean = (minFacing === -1 ? 1 : (alignment - minFacing) / (1 - minFacing)) * 0.66
    + clamp((move.reach - distance) / 0.8, 0, 1) * 0.34;
  const power = Math.min(MAX_HIT_POWER, 0.4 + clean * 0.6 + charge * 0.5 + momentum * (1 + charge * 0.2));
  const guarded = b.blocking && forward(b.heading, -x, -z) > 0.45;
  const raw = move.damage * power * (a.power ?? 1);
  const damage = Math.max(0, raw - (guarded ? BLOCK_DAMAGE : 0)) * (a.damageMultiplier ?? 1);
  const impact = raw * (guarded ? 0.38 : 1);
  const knockDown = move.forceDown || (!guarded && (move.knockDown || (a.jumping && approach >= BOOM_SPEED)));
  const push = Math.min(21.5, 4 + raw * (17 / 36)) * (guarded ? 0.38 : (move.knockback ?? 1));
  const buckle = clamp(impact / 28, 0.12, 1);
  const side = Math.cos(b.heading) * x - Math.sin(b.heading) * z;
  let rating = 1;
  if (guarded) rating = 2;
  else if (knockDown) rating = 6;
  else if (power >= 1.63) rating = 5;
  else if (power >= 1.18 || raw >= 23.4) rating = 4;
  else if (power >= 0.78) rating = 3;
  else if (power >= 0.58) rating = 2;
  return { x, z, damage, push, lift: 1.6 + push * 0.09, buckle, side, guarded, knockDown, rating };
}

function startBuckle(hit, time, falling) {
  const duration = hit.guarded ? BLOCK_STUN : 0.09 + hit.buckle * 0.09;
  const strength = falling ? 1 : hit.guarded ? 0.32 : hit.buckle * 0.42;
  return { until: time + duration, duration, strength, side: hit.side };
}

function blockRecoil(time) {
  return { until: time + BLOCK_STUN, duration: BLOCK_STUN, strength: 0.3, side: 0 };
}

function bucklePose(reaction, time, blocking = false) {
  const amount = clamp((reaction.until - time) / reaction.duration, 0, 1);
  return { buckle: reaction.strength * Math.sin(amount * Math.PI / 2), side: reaction.side, block: blocking };
}

export function createCombat({ player, canFight, canBeHit, traffic, onHit, onEnemyDamage, onSlamImpact, onGroundPound, onPlayerDamage, onRating, onPlayerDown, onRespawn, onHud,
  onTackleWindup, trialEffects, random = Math.random }) {
  const opponents = new Set();
  const down = new Set();
  const returning = new Set();
  const pending = new Set();
  const person = player();
  const trial = createTrialCombat({ traffic, opponents, down, moveNpc, npcStrike, projectileStrike, onGroundPound, canBeHit,
    downPhase: () => person.fallen?.getUp ?? null,
    playerCharging: () => !!held && chargeLevel(held.time) > 0.25,
    effects: trialEffects });
  let time = 0, lastExchange = 0, hp = PLAYER_HP, knockoutUntil = 0;
  let trialRegenMultiplier = 1, regenBoostUntil = 0;
  let swordComboUntil = 0, swordComboStacks = 0;
  let attack = null, held = null, playerBuckle = null, blocking = false;
  let practicing = false;

  const stateFor = (npc) => {
    if (!npc.fighter) {
      const seed = Math.sin(npc.rig.seed * 41.719 + 9.24) * 43758.54;
      const type = personalities[Math.floor((seed - Math.floor(seed)) * personalities.length)];
      npc.fighter = { type, hp: type.hp, last: time };
    }
    const fighter = npc.fighter;
    fighter.hp = Math.min(fighter.type.hp, fighter.hp + Math.max(0, time - fighter.last) * REGEN_OUTSIDE);
    return fighter;
  };

  function ambientCount() {
    let total = pending.size;
    for (const npc of opponents) if (!npc.trial) total++;
    return total;
  }

  function engage(npc) {
    if (opponents.has(npc)) return true;
    const ambient = npc.trial ? 0 : ambientCount();
    if (ambient >= MAX_OPPONENTS || down.has(npc) || npc.ragdoll) return false;
    stateFor(npc);
    npc.combat = { heading: npc.rig.yaw, y: traffic.combatGround(npc, npc.x, npc.z), attack: null,
      blockUntil: 0, next: time + 0.45 + random() * 0.55, farSince: null, vx: 0, vz: 0, buckle: null, pushX: 0, pushZ: 0 };
    if (!returning.delete(npc)) traffic.beginCombatPed(npc);
    if (!npc.trial && !ambient) lastExchange = time;
    opponents.add(npc);
    return true;
  }

  function addTrialOpponent(spec, type) {
    const npc = traffic.addTrialFighter(spec);
    npc.fighter = { type, hp: type.hp, last: time };
    engage(npc);
    trialEffects?.addFighter(npc, spec.role);
    if (type.tackle) npc.combat.tackleAt = time + 0.75;
    return npc;
  }

  function removeTrialOpponent(npc) {
    opponents.delete(npc);
    down.delete(npc);
    trialEffects?.removeFighter(npc);
    traffic.removeTrialFighter(npc);
  }

  function release(npc) {
    npc.fighter.last = time;
    npc.rig.combatPose = null;
    if (npc.trial) {
      removeTrialOpponent(npc);
    } else if (npc.combatVehicle) {
      npc.combat.attack = null;
      npc.combat.returnUntil = time + 18;
      returning.add(npc);
    } else traffic.endCombatPed(npc);
  }

  function cancelFight(includeTrial = true) {
    for (const npc of opponents) {
      if (npc.trial && !includeTrial) continue;
      opponents.delete(npc);
      if (!down.has(npc)) release(npc);
    }
    for (const vehicle of pending) traffic.releaseCombatVehicle(vehicle);
    pending.clear();
  }

  function playerPosition() {
    const { x, y, z } = person.position;
    const sin = Math.sin(person.heading), cos = Math.cos(person.heading);
    const strafe = person.strafeSpeed || 0;
    return { x, y, z, heading: person.heading, jumping: person.jumping && person.manualJump,
      vx: sin * person.speed + cos * strafe, vz: cos * person.speed - sin * strafe,
      blocking: blocking && !attack, damageMultiplier: PLAYER_DAMAGE_MULTIPLIER };
  }

  function findPed(a, reach, strike) {
    let nearest = null, best = reach + (strike ? 0.35 : 1);
    const atLimit = ambientCount() >= MAX_OPPONENTS;
    for (const npc of traffic.combatPeds()) {
      if (!npc.placed || npc.ragdoll || down.has(npc) || (!strike && opponents.has(npc))
        || (!npc.trial && !opponents.has(npc) && atLimit)) continue;
      const dx = npc.x - a.x, dz = npc.z - a.z;
      const distance = Math.hypot(dx, dz);
      if (distance > reach) continue;
      const facing = distance < 0.12 ? 1 : forward(a.heading, dx, dz) / distance;
      if (facing < (strike ? 0.48 : -0.1)) continue;
      const score = distance + (1 - facing) * (strike ? 0.35 : 0.8);
      if (score >= best) continue;
      const y = npc.combat ? npc.combat.y + (npc.combat.air ?? 0) : traffic.combatGround(npc, npc.x, npc.z);
      if (Math.abs(y - a.y) > 1.25 || !traffic.combatLine(a.x, a.z, npc.x, npc.z, y)) continue;
      nearest = { npc, y, distance };
      best = score;
    }
    return nearest;
  }

  function instigate() {
    if (knockoutUntil || playerBuckle || !canFight() || ambientCount() >= MAX_OPPONENTS) return;
    const a = playerPosition();
    const vehicle = traffic.nearCombatVehicle(a);
    const ped = findPed(a, 3.1, false);
    if (ped && (!vehicle || ped.distance <= vehicle.distance + 0.35)) engage(ped.npc);
    else if (vehicle && traffic.challengeCombatVehicle(vehicle.vehicle)) {
      if (!ambientCount()) lastExchange = time;
      pending.add(vehicle.vehicle);
    }
  }

  function setTrialWeapon(weapon) {
    const previous = person.rig.trialWeapon ?? null;
    if (previous === weapon) return;
    person.rig.trialWeapon = weapon;
    if (previous && weapon) {
      // A held charge carries over to the new weapon. An already released attack finishes as it started.
      if (held?.weapon) held.weapon = weapon;
      return;
    }
    person.rig.combatPose = null;
    person.combatHop = false;
    attack = null;
    swordComboUntil = 0;
    cancelInput();
  }

  function setTrialRegenMultiplier(multiplier) {
    trialRegenMultiplier = multiplier;
  }

  function useTrialPotion(kind) {
    if (knockoutUntil) return false;
    if (kind !== 'health' || hp === PLAYER_HP) return false;
    hp = Math.min(PLAYER_HP, hp + TRIAL_HEAL);
    return true;
  }

  function pressAttack(kind) {
    if (kind === 'kick' && person.rig.trialWeapon) return;
    if (!knockoutUntil && (practicing || !playerBuckle) && canFight() && !attack && !held && !blocking) {
      held = { kind, time: 0, weapon: kind === 'punch' ? person.rig.trialWeapon : null };
    }
  }

  function stickMode(weapon, charge) {
    if (weapon === 'sword') return person.jumping || charge >= 0.35 ? 'overhead' : 'sword';
    return person.jumping ? 'slam' : 'swing';
  }

  function releaseAttack(kind) {
    if (held?.kind !== kind) return;
    const { time: heldFor, weapon } = held;
    held = null;
    if (knockoutUntil || !canFight() || attack || blocking) return;
    if (!practicing && (opponents.size || pending.size)) lastExchange = time;
    const charged = heldFor >= CHARGE_DELAY;
    const charge = chargeLevel(heldFor);
    if (weapon) {
      const mode = stickMode(weapon, charge);
      attack = { stickMode: mode, weapon, charged, charge, jumped: !!(person.jumping && person.manualJump), time: 0, landed: false };
      if (mode === 'slam') resolveBatSlam();
      return;
    }
    const flying = charged && kind === 'kick' && (person.jumping || person.jumpPrep > 0 || person.speed >= 4.5);
    const style = !charged ? null : kind === 'punch' ? 'roundhouse' : flying ? 'flying' : 'crane';
    attack = { kind, style, charged, charge, time: 0, landed: false };
  }

  function cancelInput() {
    held = null;
    blocking = false;
    if (attack?.stickMode === 'slam' && !attack.landed) attack = null;
  }

  function setPractice(enabled) {
    practicing = enabled;
    cancelInput();
    attack = null;
    person.combatBlocking = person.combatHop = false;
    person.rig.combatPose = null;
  }

  const weaponTarget = (npc) => npc.trial && npc.placed && !npc.ragdoll && !down.has(npc);

  function batSlamContact(a) {
    let closest = Infinity, contactY = null;
    for (const npc of opponents) {
      if (!weaponTarget(npc)) continue;
      const radius = 0.325 + (npc.fighter.type.radius ?? 0.325);
      const distance = Math.hypot(npc.x - a.x, npc.z - a.z);
      if (distance > radius || distance >= closest) continue;
      const y = npc.combat.y + (npc.combat.air ?? 0);
      if (a.y > y + 1.55 * (npc.rig.s ?? 1) || y > a.y + 1.55 * (person.rig.s ?? 1)) continue;
      if (!traffic.combatLine(a.x, a.z, npc.x, npc.z, y)) continue;
      closest = distance;
      contactY = y;
    }
    return contactY;
  }

  function resolveBatSlam() {
    if (attack?.stickMode !== 'slam' || attack.landed || !canFight()) return;
    const a = playerPosition();
    const y = person.jumping || person.grounded === false ? (practicing ? null : batSlamContact(a)) : a.y;
    if (y === null) return;
    attack.landed = true;
    const rating = hitStick({ ...a, y }, attack, stickMoves.slam);
    if (!practicing) onRating(ratings[rating], rating);
    person.rig.combatPose = attackPose(attack, blocking);
  }

  function hitPed(a, move, charge, kick = false) {
    const found = findPed(a, move.reach, true);
    if (!found) { onRating(ratings[0], 0); return; }
    const { npc, y } = found;
    const pose = npc.combat;
    const hit = contact(a, { x: npc.x, y, z: npc.z, heading: pose?.heading ?? npc.rig.yaw,
      blocking: pose?.blockUntil > time }, move, charge);
    if (!hit || !engage(npc)) { onRating(ratings[0], 0); return; }
    if (kick && hit.guarded && npc.fighter.type.tackle) {
      npc.combat.blockUntil = 0;
      npc.combat.guardAt = time + 2;
    }
    applyHit(npc, y, hit);
    onRating(ratings[hit.rating], hit.rating);
  }

  function hitStick(a, strike, move, sweep = null) {
    const { stickMode: mode, charge } = strike;
    const slam = mode === 'slam';
    const arc = weaponArc(mode, charge);
    if (move.slam) {
      const x = a.x + Math.sin(a.heading), z = a.z + Math.cos(a.heading);
      const forwardImpact = !slam && traffic.combatLine(a.x, a.z, x, z, a.y);
      onSlamImpact?.(forwardImpact ? x : a.x, a.y, forwardImpact ? z : a.z, strike.weapon, charge);
    }
    if (practicing) return 0;
    const origin = move.slam ? { ...a, vx: 0, vz: 0, jumping: false } : a;
    const impact = slam ? { ...move, damage: move.damage * 0.5 } : { ...move, damage: move.damage * 0.5, minFacing: Math.cos(arc),
      knockback: 1 + charge * 0.6,
      knockDown: move.knockDown || (mode === 'swing' && charge >= 0.65) };
    let rating = 0;
    let target = null;
    const sweepHits = sweep ? [] : null;
    for (const npc of opponents) {
      if (!weaponTarget(npc)) continue;
      let bearing;
      if (sweep) {
        if (strike.sweptTargets.has(npc)) continue;
        const dx = npc.x - a.x, dz = npc.z - a.z;
        const side = Math.cos(a.heading) * dx - Math.sin(a.heading) * dz;
        bearing = Math.atan2(side, forward(a.heading, dx, dz));
        if (bearing < (2 * sweep.from - 1) * arc - 0.13 || bearing > (2 * sweep.to - 1) * arc + 0.13) continue;
      }
      const { y: floor, air = 0, heading, blockUntil } = npc.combat;
      const y = floor + air;
      const hit = contact(origin, { x: npc.x, y, z: npc.z, heading, blocking: !slam && blockUntil > time },
        impact, charge);
      if (!hit || !traffic.combatLine(a.x, a.z, npc.x, npc.z, y)) continue;
      if (mode === 'overhead') {
        const distance = Math.hypot(npc.x - origin.x, npc.z - origin.z);
        if (!target || distance < target.distance) target = { npc, y, hit, distance };
        continue;
      }
      if (sweepHits) {
        sweepHits.push({ npc, y, hit, bearing });
        continue;
      }
      applyHit(npc, y, hit, strike);
      rating = Math.max(rating, hit.rating);
    }
    if (sweepHits) {
      // Resolve targets in blade order when one frame covers several contacts.
      for (const { npc, y, hit } of sweepHits.sort((a, b) => a.bearing - b.bearing)) {
        strike.sweptTargets.add(npc);
        applyHit(npc, y, hit, strike);
        rating = Math.max(rating, hit.rating);
      }
    }
    if (target) {
      applyHit(target.npc, target.y, target.hit, strike);
      rating = target.hit.rating;
    }
    return rating;
  }

  function applyHit(npc, y, hit, strike) {
    const state = npc.combat;
    const { knockbackTaken = 1 } = npc.fighter.type;
    lastExchange = time;
    if (strike?.weapon === 'sword' && hit.damage > 0) {
      swordComboStacks = time < swordComboUntil ? swordComboStacks + 1 : 0;
      swordComboUntil = time + SWORD_COMBO_WINDOW;
      hit.damage *= SWORD_DAMAGE_MULTIPLIER * (1 + swordComboStacks * SWORD_COMBO_BONUS);
    }
    const damage = Math.min(npc.fighter.hp, hit.damage);
    npc.fighter.hp -= damage;
    if (damage > 0) onEnemyDamage?.(npc.x, y + 1.9 * (npc.rig.s ?? 1), npc.z, damage, hit.rating, npc);
    const knockedOut = npc.fighter.hp === 0;
    if (!knockedOut && knockbackTaken === 0) {
      onHit?.(npc.x, y, npc.z, hit.damage);
      return;
    }
    const downward = strike?.stickMode === 'slam' || strike?.stickMode === 'overhead';
    const falling = knockedOut || (hit.knockDown && (downward || knockbackTaken === 1));
    if (!falling && knockbackTaken < 1 && state.action?.key === 'smash' && !state.action.landed) {
      onHit?.(npc.x, y, npc.z, hit.damage);
      return;
    }
    state.attack = null;
    state.tackle = null;
    if (npc.trial) trial.interrupt(npc);
    state.buckle = startBuckle(hit, time, falling);
    state.next = Math.max(state.next, state.buckle.until);
    npc.rig.combatPose = bucklePose(state.buckle, time, hit.guarded);
    if (hit.guarded) playerBuckle = blockRecoil(time);
    else state.blockUntil = 0;
    onHit?.(npc.x, y, npc.z, hit.damage);
    if (!falling) {
      state.pushX = hit.x * hit.push * knockbackTaken;
      state.pushZ = hit.z * hit.push * knockbackTaken;
      return;
    }
    if (knockedOut) {
      opponents.delete(npc);
      regenBoostUntil = time + KILL_REGEN_SECONDS;
    }
    down.add(npc);
    state.knockedOut = knockedOut;
    state.downUntil = time + (knockedOut ? NPC_KNOCKOUT : COMBAT_FALL_TIME);
    state.getUp = null;
    state.buckle = null;
    state.pushX = state.pushZ = 0;
    const launch = hit.push * (knockedOut ? 1 : knockbackTaken);
    traffic.knockDownCombatPed(npc, hit.x * launch, hit.lift, hit.z * launch);
  }

  function moveNpc(npc, dx, dz, dt, steer = true) {
    const s = npc.combat;
    const oldX = npc.x, oldZ = npc.z;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.3));
    for (let i = 0; i < steps; i++) {
      const x = npc.x + dx / steps, z = npc.z + dz / steps;
      if (canMoveNpc(npc, x, z)) { npc.x = x; npc.z = z; }
      else if (steer && dx && canMoveNpc(npc, x, npc.z)) npc.x = x;
      else if (steer && dz && canMoveNpc(npc, npc.x, z)) npc.z = z;
      else break;
    }
    s.vx = dt > 0 ? (npc.x - oldX) / dt : 0;
    s.vz = dt > 0 ? (npc.z - oldZ) / dt : 0;
  }

  function canMoveNpc(npc, x, z) {
    if (!traffic.combatStep(npc, x, z)) return false;
    if (npc.trial) for (const other of opponents) {
      if (other === npc || !other.trial || other.ragdoll || (other === npc.combat.vaultPartner && npc.combat.air > 0.45)) continue;
      const gap = (x - other.x) ** 2 + (z - other.z) ** 2;
      const spacing = (npc.fighter.type.radius ?? 0.325) + (other.fighter.type.radius ?? 0.325);
      if (gap < spacing ** 2 && gap < (npc.x - other.x) ** 2 + (npc.z - other.z) ** 2) return false;
    }
    return true;
  }

  function npcStrike(npc, a, move) {
    const s = npc.combat;
    if (person.fallen || !canBeHit() || !traffic.combatLine(npc.x, npc.z, a.x, a.z, s.y)) return;
    const momentum = move.style === 'flying' || s.action?.key === 'vault' ? 0.48 : 1;
    const hit = contact({ x: npc.x, y: s.y + (s.air ?? 0), z: npc.z, heading: s.heading,
      vx: s.vx * momentum, vz: s.vz * momentum, power: npc.fighter.type.power }, a, move);
    if (!hit) return;
    if (hit.guarded) s.buckle = blockRecoil(time);
    return applyPlayerHit(npc, a, hit, move === tackleMove ? TACKLE_GET_UP_AFTER : move.quickFall ? QUICK_FALL_TIME : undefined,
      move.quickFall ? QUICK_RISE_TIME : undefined);
  }

  function projectileStrike(shot, a) {
    // Use the projectile's direction for blocks and recoil even after its thrower has moved.
    const direction = Math.hypot(shot.vx, shot.vz);
    const x = shot.vx / direction, z = shot.vz / direction;
    const origin = { x: a.x - x * 0.65, y: a.y, z: a.z - z * 0.65,
      heading: angleTo(x, z), power: shot.power };
    const move = {
      reach: 1.2,
      damage: shot.data.damage * (shot.followUp ? 0.56 : 1),
      knockback: shot.followUp ? 2.2 : shot.data.knockback,
      knockDown: !shot.followUp && shot.data.knockDown
    };
    const hit = contact(origin, a, move);
    if (hit) applyPlayerHit(shot.owner, a, hit, move.knockDown ? QUICK_FALL_TIME : undefined,
      move.knockDown ? QUICK_RISE_TIME : undefined);
  }

  function applyPlayerHit(source, a, hit, getUpAfter, riseTime) {
    lastExchange = time;
    const damage = Math.min(hp, hit.damage);
    hp -= damage;
    if (damage > 0) onPlayerDamage?.(damage);
    onHit?.(a.x, a.y, a.z, hit.damage);
    const knockedOut = hp === 0;
    const falling = knockedOut || hit.knockDown;
    playerBuckle = startBuckle(hit, time, falling);
    if (!falling) {
      if (held?.time >= CHARGE_DELAY) {
        held.time = Math.max(CHARGE_DELAY, held.time - CHARGE_RAMP * CHARGE_HIT_PENALTY);
      }
      if (attack?.charged && !attack.landed) {
        attack.charge = Math.max(0, attack.charge - CHARGE_HIT_PENALTY);
      } else {
        attack = null;
        person.combatHop = false;
      }
      person.combatPushX = hit.x * hit.push;
      person.combatPushZ = hit.z * hit.push;
      return true;
    }
    attack = null;
    person.combatHop = false;
    person.rig.combatPose = bucklePose(playerBuckle, time);
    playerBuckle = null;
    cancelInput();
    person.combatPushX = person.combatPushZ = 0;
    if (knockedOut) {
      knockoutUntil = time + PLAYER_KNOCKOUT;
      regenBoostUntil = 0;
      swordComboUntil = 0;
      cancelFight();
    }
    onPlayerDown(hit.x * hit.push, riseTime && !knockedOut ? 0.9 : hit.lift, hit.z * hit.push,
      knockedOut, getUpAfter, knockedOut ? undefined : riseTime);
    if (!knockedOut) trial.queueFollowUp(source, time);
    return true;
  }

  function stepTackle(npc, a, dt) {
    const s = npc.combat, tackle = s.tackle;
    if (!canBeHit() || (tackle.windup > 0 && Math.abs(a.y - s.y) > 1.25)) {
      s.tackle = null;
      npc.rig.combatPose = null;
      return;
    }
    if (tackle.windup > 0) {
      s.heading = angleTo(a.x - npc.x, a.z - npc.z);
      tackle.windup = Math.max(0, tackle.windup - dt);
      s.vx = s.vz = 0;
      npc.rig.combatPose = { tackle: 0.5 + 0.5 * (1 - tackle.windup / TACKLE_WINDUP) };
      return;
    }

    // Once moving the Guardian keeps its heading, so a sideways dodge can make it miss.
    const step = TACKLE_SPEED * dt;
    moveNpc(npc, Math.sin(s.heading) * step, Math.cos(s.heading) * step, dt, false);
    s.y = traffic.combatGround(npc, npc.x, npc.z);
    tackle.remaining -= dt;
    const hit = npcStrike(npc, a, tackleMove);
    if (hit || tackle.remaining <= 0 || Math.hypot(s.vx, s.vz) < TACKLE_SPEED * 0.5) {
      s.tackle = null;
      s.next = time + 0.7;
      npc.rig.combatPose = null;
    } else npc.rig.combatPose = { tackle: 1 };
  }

  function stepOpponent(npc, a, dt) {
    const s = npc.combat, { type } = npc.fighter;
    if (s.buckle && time >= s.buckle.until) s.buckle = null;
    const dx = a.x - npc.x, dz = a.z - npc.z;
    const distance = Math.max(0.001, Math.hypot(dx, dz));
    if (s.tackle) { stepTackle(npc, a, dt); return; }
    const pushing = Math.hypot(s.pushX, s.pushZ) > 0.08;
    if (trial.isFollowingUp(npc) && !pushing && !s.buckle) { trial.step(npc, a, dt); return; }
    if (type.tackle && trial.canAdvance(npc) && time >= s.tackleAt && !s.buckle && !s.attack && time >= s.next
      && !pushing && distance >= 3.4 && distance <= 13.5
      && Math.abs(a.y - s.y) < 0.65 && canBeHit() && traffic.combatLine(npc.x, npc.z, a.x, a.z, s.y)
      && ![...opponents].some((other) => other.combat.tackle)) {
      s.tackle = { windup: TACKLE_WINDUP, remaining: TACKLE_DURATION };
      s.tackleAt = time + TACKLE_COOLDOWN;
      onTackleWindup?.();
      stepTackle(npc, a, dt);
      return;
    }
    if (type.tackle && !pushing && !s.buckle && !s.attack && distance < 3.15
      && time >= (s.guardAt ?? 0) && held && chargeLevel(held.time) >= 0.45) {
      s.blockUntil = time + 0.65;
      s.guardAt = time + 2.1;
      s.next = s.blockUntil;
    }
    if (type.role && !pushing && !s.buckle) { trial.step(npc, a, dt); return; }
    const away = distance > 6 || !canBeHit();
    if (away) s.farSince ??= time;
    else s.farSince = null;
    const scared = !npc.trial && (!type.chase || (type.skill < 0.3 && npc.fighter.hp < type.hp * 0.28));
    const pursuing = npc.trial || !away || (type.chase && time - s.farSince < type.chase && distance < 42);
    s.vx = s.vz = 0;
    if (pushing) {
      moveNpc(npc, s.pushX * dt, s.pushZ * dt, dt);
      const drag = Math.exp(-dt * COMBAT_PUSH_DRAG);
      s.pushX *= drag;
      s.pushZ *= drag;
      s.vx = s.vz = 0;
    } else if (!type.role && !s.attack && (scared || pursuing)) {
      const pace = type.speed * (s.buckle ? 0.7 : 1);
      if (scared && distance < 22) moveNpc(npc, -dx / distance * pace * 1.12 * dt, -dz / distance * pace * 1.12 * dt, dt);
      else if (!scared && (canBeHit() || distance > 1.43)) trial.approach(npc, a, pace, dt, 1.37);
    }
    s.y = traffic.combatGround(npc, npc.x, npc.z);
    s.heading = angleTo(dx, dz) + (scared ? Math.PI : 0);
    if (!type.role && !scared && !s.buckle && !s.attack && distance <= 2.02
      && (trial.canAdvance(npc) || distance < 1.25) && canBeHit() && time >= s.next && time >= s.blockUntil) {
      if (random() < type.skill * 0.4) {
        s.blockUntil = time + 0.34 + type.skill * 0.28;
        s.next = s.blockUntil + 0.12;
      } else {
        s.attack = { kind: distance > 1.58 || random() < (type.kickChance ?? type.skill * 0.45) ? 'kick' : 'punch', time: 0, landed: false };
        s.next = time + (type.attackInterval ?? 1.55 - type.skill * 0.72) + random() * 0.4;
      }
    }
    if (s.attack) {
      const current = s.attack, move = moves[current.kind];
      current.time += dt;
      if (!current.landed && current.time >= move.windup) {
        current.landed = true;
        npcStrike(npc, a, move);
        if (knockoutUntil) return;
      }
      if (current.time >= move.duration) s.attack = null;
    }
    const guarding = time < s.blockUntil;
    npc.rig.combatPose = s.buckle ? bucklePose(s.buckle, time, guarding) : attackPose(s.attack, guarding);
  }

  function stepRetired(dt) {
    for (const npc of down) {
      const s = npc.combat;
      if (time < s.downUntil) continue;
      if (s.getUp == null) {
        const floor = traffic.combatGround(npc, npc.x, npc.z);
        if (!npc.rig.rag?.done && npc.rig.pelvisY > floor + 0.65) continue;
        s.getUp = 0;
      } else s.getUp += dt / COMBAT_GET_UP_TIME;
      if (s.getUp < 1) continue;
      down.delete(npc);
      if (s.knockedOut) npc.fighter.hp = npc.fighter.type.hp;
      s.downUntil = 0;
      s.getUp = null;
      if (!opponents.has(npc)) release(npc);
      else {
        s.y = traffic.combatGround(npc, npc.x, npc.z);
        s.next = time + 0.2;
      }
    }
    for (const npc of returning) {
      const door = traffic.combatVehicleDoor(npc.combatVehicle);
      const distance = door && Math.hypot(door.x - npc.x, door.z - npc.z);
      if (!door || distance < 0.45 || time >= npc.combat.returnUntil) {
        returning.delete(npc);
        traffic.releaseCombatVehicle(npc.combatVehicle);
        continue;
      }
      const dx = door.x - npc.x, dz = door.z - npc.z;
      const step = Math.min(distance, dt * 2.8);
      moveNpc(npc, dx / distance * step, dz / distance * step, dt);
      npc.combat.heading = angleTo(dx, dz);
      npc.combat.y = traffic.combatGround(npc, npc.x, npc.z);
    }
  }

  function stepPlayerAttack(dt) {
    if (!canFight()) {
      cancelInput();
      attack = null;
      person.combatHop = false;
      if (!practicing) playerBuckle = null;
    }
    if (!practicing && playerBuckle && time >= playerBuckle.until) playerBuckle = null;
    if (held) held.time = Math.min(CHARGE_DELAY + CHARGE_RAMP, held.time + dt);
    const a = playerPosition();
    if (attack?.stickMode === 'slam' && !attack.landed) resolveBatSlam();
    else if (attack && (practicing || !playerBuckle || attack.landed)) {
      const move = attack.stickMode ? stickMoves[attack.stickMode] : chargedMoves[attack.style] ?? moves[attack.kind];
      const previousTime = attack.time;
      if (previousTime === 0 && attack.style === 'flying') person.combatHop = true;
      attack.time += dt;
      const overhead = attack.stickMode === 'overhead';
      const impactTime = overhead ? move.windup + move.sweep * 0.5 : move.windup;
      if (move.sweep && !overhead && attack.time >= move.windup && previousTime < move.windup + move.sweep) {
        attack.landed = true;
        attack.sweptTargets ??= new Set();
        const from = sweepProgress(previousTime, move), to = sweepProgress(attack.time, move);
        const rating = hitStick(a, attack, move, { from, to });
        attack.rating = Math.max(attack.rating ?? 0, rating);
        if (!practicing && to === 1) onRating(ratings[attack.rating], attack.rating);
      } else if (!attack.landed && attack.time >= impactTime) {
        attack.landed = true;
        if (attack.stickMode) {
          const rating = hitStick(a, attack, move);
          if (!practicing) onRating(ratings[rating], rating);
        }
        else if (!practicing) hitPed(a, move, attack.charge, attack.kind === 'kick');
      }
      if (attack.time >= move.duration) attack = null;
    }
    return a;
  }

  function update(dt) {
    time += dt;
    stepRetired(dt);
    if (knockoutUntil && time >= knockoutUntil) {
      knockoutUntil = 0;
      hp = PLAYER_HP;
      onRespawn();
    }
    if (!knockoutUntil) {
      if (!canBeHit()) person.combatPushX = person.combatPushZ = 0;
      for (const vehicle of pending) {
        const npc = traffic.combatVehicleOccupant(vehicle);
        if (npc === undefined) continue;
        pending.delete(vehicle);
        if (!npc || !engage(npc)) traffic.releaseCombatVehicle(vehicle);
      }
      if (time - lastExchange >= ESCAPE_TIME && ambientCount()) cancelFight(false);
      const playerRegen = opponents.size ? REGEN_IN_FIGHT : REGEN_OUTSIDE;
      const boostedTime = clamp(regenBoostUntil - (time - dt), 0, dt);
      hp = Math.min(PLAYER_HP, hp + (dt + boostedTime) * playerRegen * PLAYER_REGEN_MULTIPLIER * trialRegenMultiplier);
      const a = stepPlayerAttack(dt);
      trial.update(a, dt, time);
      for (const npc of opponents) {
        const regen = npc.fighter.type.regen ?? REGEN_IN_FIGHT;
        npc.fighter.hp = Math.min(npc.fighter.type.hp, npc.fighter.hp + dt * regen);
        if (down.has(npc)) continue;
        stepOpponent(npc, a, dt);
        if (knockoutUntil) break;
      }
    }
    updatePlayerPose();
  }

  function updatePractice(dt) {
    stepPlayerAttack(dt);
    updatePlayerPose();
  }

  function updatePlayerPose() {
    const charging = held?.time >= CHARGE_DELAY;
    const charge = charging ? chargeLevel(held.time) : 0;
    if (!practicing && playerBuckle) person.rig.combatPose = bucklePose(playerBuckle, time, blocking);
    else if (held?.weapon) {
      const mode = stickMode(held.weapon, charge);
      person.rig.combatPose = { weapon: held.weapon, stickMode: mode, arc: weaponArc(mode, charge),
        charge, charging, amount: 0.62 + charge * 0.38, swing: 0 };
    }
    else if (charging) person.rig.combatPose = { kind: held.kind, style: held.kind === 'punch' ? 'roundhouse' : 'crane',
      charge, charging: true, amount: 0.3 + charge * 0.7, swing: 0 };
    else person.rig.combatPose = attackPose(attack, blocking);
    person.combatBlocking = blocking && !attack;
    onHud({ hp, max: PLAYER_HP, opponents, pending: pending.size, knockout: !!knockoutUntil, regenBoosted: time < regenBoostUntil,
      chargeKind: charging ? (held.weapon ?? held.kind) : null, charge,
      swordComboHits: time < swordComboUntil ? swordComboStacks + 1 : 0 });
  }

  function reset() {
    setPractice(false);
    setTrialWeapon(null);
    trial.clear();
    cancelFight();
    for (const npc of down) {
      npc.fighter.hp = npc.fighter.type.hp;
      release(npc);
    }
    down.clear();
    for (const npc of returning) traffic.releaseCombatVehicle(npc.combatVehicle);
    returning.clear();
    trialRegenMultiplier = 1;
    regenBoostUntil = 0;
    swordComboUntil = 0;
    hp = PLAYER_HP;
    knockoutUntil = 0;
    attack = null;
    playerBuckle = null;
    cancelInput();
    person.rig.combatPose = null;
    person.combatBlocking = false;
    person.combatHop = false;
    person.combatPushX = person.combatPushZ = 0;
  }

  return { update, reset, instigate, pressAttack, releaseAttack, resolveBatSlam, cancelInput, setTrialWeapon, setTrialRegenMultiplier,
    useTrialPotion, addTrialOpponent, removeTrialOpponent, setPractice, updatePractice,
    get practiceAction() {
      if (attack?.landed) {
        const { weapon, stickMode: move, charged, charge, jumped } = attack;
        return { weapon, move, charged, charge, jumped };
      }
      if (person.combatBlocking) return { weapon: person.rig.trialWeapon, move: 'block' };
      return null;
    },
    isOpponent: (npc) => opponents.has(npc),
    clearTrialAttacks: trial.clear,
    get smokeBlindness() { return trial.blindness; },
    block(on) {
      blocking = on && !knockoutUntil && canFight();
      if (blocking) held = null;
    },
    get knockedOut() { return !!knockoutUntil; } };
}
