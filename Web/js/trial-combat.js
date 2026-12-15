const moves = {
  jab: { kind: 'punch', damage: 13, reach: 1.63, windup: 0.18, duration: 0.4, knockback: 0.65 },
  ninjaJab: { kind: 'punch', damage: 7, reach: 1.63, windup: 0.18, duration: 0.4, knockback: 0.4 },
  cross: { kind: 'punch', damage: 18, reach: 1.75, windup: 0.21, duration: 0.46 },
  kick: { kind: 'kick', damage: 23, reach: 2.12, windup: 0.27, duration: 0.58 },
  bag: { pose: 'slash', damage: 30, reach: 2.53, windup: 0.42, duration: 0.80, minFacing: 0.34, knockDown: true, quickFall: true },
  smash: { pose: 'smash', damage: 35, reach: 3.05, windup: 0.75, duration: 1.38,
    minFacing: 0.32, knockback: 1.45, knockDown: true, height: 1.3 },
  backhand: { pose: 'backhand', damage: 31, reach: 2.38, minFacing: -0.12, windup: 0.43, duration: 0.95,
    knockback: 1.65, knockDown: true },
  athletePound: { damage: 22, reach: 2.8, minFacing: -1, height: 0.75, knockback: 1.55,
    windup: 0.32, duration: 0.62, chargeSpeed: 12.5, chargeTime: 0.74 },
  colossusPound: { pose: 'smash', damage: 30, reach: 4.9, minFacing: -1, height: 0.85, knockback: 1.55,
    knockDown: true, windup: 0.82, duration: 1.44, groundPound: true },
  leap: { kind: 'kick', style: 'flying', damage: 21, forceDown: true, reach: 1.63, windup: 0.50, duration: 0.70, height: 1.05 },
  rebound: { kind: 'kick', style: 'flying', damage: 25, forceDown: true, reach: 1.75, windup: 0.39, duration: 0.57, height: 1.12 },
  vault: { pose: 'slash', damage: 29, reach: 1.8, windup: 0.33, duration: 0.58, height: 1.12 },
  feint: { pose: 'slash', reach: 0, windup: 0.27, duration: 0.45, rush: 9.5 },
  karambit: { pose: 'slash', damage: 52, reach: 1.83, windup: 0.35, duration: 0.60, rush: 12 },
  swordSmash: { pose: 'smash', damage: 36, reach: 3.08, windup: 0.55, duration: 0.96, knockback: 1.22 },
  swordLeap: { pose: 'smash', damage: 38, reach: 2.45, windup: 0.51, duration: 0.72, height: 1.3 },
  staffTrip: { pose: 'slash', damage: 21, reach: 2.32, windup: 0.39, duration: 0.72,
    rush: 10, knockback: 0.62, knockDown: true, quickFall: true },
  staffSwing: { pose: 'slash', damage: 35, reach: 3.1, windup: 0.64, duration: 0.98, knockback: 1.65 },
  guardianFollow: { kind: 'punch', style: 'roundhouse', damage: 22, reach: 2.34, windup: 0.58, duration: 0.94, knockback: 1.65 },
  athleteFollow: { kind: 'kick', style: 'crane', damage: 25, reach: 2.62, windup: 0.57, duration: 0.89, knockback: 1.55 },
  bagFollow: { pose: 'slash', damage: 25, reach: 2.75, windup: 0.58, duration: 0.98, knockback: 1.50 },
  studentRush: { kind: 'punch', style: 'roundhouse', damage: 20, reach: 2.17, windup: 0.57, duration: 0.92,
    rush: 9.6, knockback: 1.65 },
  swordFollow: { pose: 'smash', damage: 27, reach: 2.90, windup: 0.60, duration: 0.96, knockback: 1.48 },
  knifeFollow: { pose: 'slash', damage: 23, reach: 2.15, windup: 0.52, duration: 0.8, knockback: 1.52 },
  starFollow: { pose: 'throw', projectile: 'star', windup: 0.48, duration: 0.8 },
  arrowFollow: { projectile: 'arrow', windup: 0.62, duration: 0.94 },
  stone: { pose: 'throw', projectile: 'stone', windup: 0.54, duration: 0.87 },
  fireball: { pose: 'throw', projectile: 'fireball', windup: 0.76, duration: 1.10 },
  backpack: { pose: 'throw', projectile: 'backpack', windup: 0.65, duration: 1.02 },
  star: { projectile: 'star', windup: 0.37, duration: 1.05 },
  arrow: { projectile: 'arrow', windup: 1.5, duration: 1.8 },
  smoke: { pose: 'throw', projectile: 'smoke', windup: 0.46, duration: 0.75 }
};
const projectiles = {
  stone: { speed: 15, gravity: 10, radius: 0.12, damage: 26, knockback: 0.62 },
  fireball: { speed: 12, gravity: 18, radius: 0.23, damage: 25, knockback: 0.69, maxTravel: 1.45, lifetime: 2.3 },
  backpack: { speed: 13, gravity: 12, radius: 0.24, damage: 34, knockback: 0.82, knockDown: true },
  star: { speed: 21, gravity: 2, radius: 0.09, damage: 23, knockback: 0.54, knockDown: true },
  smoke: { speed: 12, gravity: 14, radius: 0.12 },
  arrow: { speed: 48, gravity: 2, radius: 0.09, damage: 48, knockback: 0.9, knockDown: true }
};
const TAU = Math.PI * 2;
const SMOKE_RADIUS = 5.3;
const SMOKE_BLIND_TIME = 2.25;
const STAR_VOLLEYS = 3;
const STAR_INTERVAL = 0.22;
const BACKHAND_COOLDOWN = 5;
const COLOSSUS_POUND_COOLDOWN = 6.5;
const FOLLOW_UP_RELEASE_TIME = 0.27;
const MAX_MELEE_APPROACHES = 2;
const NINJA_SPEED_MULTIPLIER = 0.6;
const clamp = (n, low, high) => Math.max(low, Math.min(n, high));
const bearing = (x, z, target) => Math.atan2(target.x - x, target.z - z);
const signedAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

export function createTrialCombat({ traffic, opponents, down, moveNpc, npcStrike, projectileStrike, onGroundPound, canBeHit, downPhase,
  playerCharging, effects }) {
  const shots = new Set();
  const advancing = new Set();
  const flankAngles = new Map();
  let formationAngle = null;
  let squad = null;
  let followUp = null;
  let time = 0, blindUntil = 0;

  function clear() {
    shots.clear();
    advancing.clear();
    flankAngles.clear();
    formationAngle = null;
    squad = null;
    followUp = null;
    blindUntil = 0;
    effects?.clearAttacks();
  }

  function turnReady(npc) {
    const s = npc.combat;
    return !s.action && !s.buckle && !down.has(npc) && time >= s.next && Math.hypot(s.pushX, s.pushZ) < 0.08;
  }

  function isFollowingUp(npc) {
    return followUp?.npc === npc;
  }

  function canAdvance(npc) {
    return advancing.has(npc);
  }

  function assignApproaches(a, dt) {
    const melee = [];
    for (const npc of opponents) {
      const { role } = npc.fighter.type;
      if (down.has(npc) || npc.ragdoll || role === 'thrower' || role === 'wizard' || role === 'ninja') continue;
      const { attack, action, tackle } = npc.combat;
      const priority = attack || action || tackle || canAdvance(npc) ? 1.6 : 0;
      melee.push({ npc, distance: Math.hypot(npc.x - a.x, npc.z - a.z) - priority });
    }
    melee.sort((first, second) => first.distance - second.distance);
    advancing.clear();
    for (const { npc } of melee.slice(0, MAX_MELEE_APPROACHES)) advancing.add(npc);
    flankAngles.clear();
    const waiting = melee.slice(MAX_MELEE_APPROACHES);
    if (!waiting.length) { formationAngle = null; return; }
    const frontAngle = bearing(a.x, a.z, melee[0].npc);
    formationAngle ??= frontAngle;
    formationAngle += clamp(signedAngle(frontAngle - formationAngle), -dt * 0.8, dt * 0.8);
    // Give the rest of the group room around the player while the lead fighters close in.
    for (const entry of waiting) entry.angle = (signedAngle(bearing(a.x, a.z, entry.npc) - formationAngle) + TAU) % TAU;
    waiting.sort((first, second) => first.angle - second.angle);
    for (const [index, { npc }] of waiting.entries()) {
      flankAngles.set(npc, formationAngle + TAU * (index + 1) / (waiting.length + 1));
    }
  }

  function queueFollowUp(npc, now) {
    // Whoever caused the latest fall owns the combo. Interrupt any earlier combo that was still winding up.
    if (followUp?.npc.combat?.action?.followUp) clearAction(followUp.npc);
    followUp = null;
    if (!npc?.trial || !opponents.has(npc) || down.has(npc)) return;
    const { role, specialty, tackle } = npc.fighter.type;
    const s = npc.combat;
    let key;
    if (tackle) key = 'guardianFollow';
    else if (role === 'athlete') key = 'athleteFollow';
    else if (role === 'student') key = s.bagMissing ? 'studentRush' : 'bagFollow';
    else if (role === 'ninja') {
      key = { staff: 'staffSwing', sword: 'swordFollow', karambit: 'knifeFollow', shuriken: 'starFollow', archer: 'arrowFollow' }[specialty]
        ?? 'athleteFollow';
    }
    if (!key) return;
    const untilLanding = s.air && s.action ? moves[s.action.key].duration - s.action.elapsed : 0;
    followUp = { npc, key, startsAt: now + Math.max(0.15, untilLanding) };
  }

  function visible(npc, a) {
    return Math.abs(npc.combat.y - a.y) < 1.8 && traffic.combatLine(npc.x, npc.z, a.x, a.z, npc.combat.y);
  }

  function newSquad(ninjas, a) {
    const angle = (npc) => bearing(a.x, a.z, npc);
    ninjas.sort((first, second) => angle(first) - angle(second));
    return { members: ninjas, angle: angle(ninjas[0]), melee: null, ranged: null, partner: null,
      nextMelee: time + 0.9, nextRanged: time + 0.6, nextSmoke: time + 2.2, meleeTurns: 0, turnUntil: 0 };
  }

  function coordinate(a, dt) {
    const ninjas = [...opponents].filter((npc) => npc.fighter.type.role === 'ninja');
    if (!ninjas.length) { squad = null; return; }
    squad ??= newSquad(ninjas, a);
    const team = squad;
    team.members = team.members.filter((npc) => opponents.has(npc));
    team.angle += dt * NINJA_SPEED_MULTIPLIER * (time < team.turnUntil ? 0.52 : 0.16);
    const currentAttack = team.melee?.combat?.action;
    const timedOut = time >= team.meleeUntil && (!currentAttack || currentAttack.approaching);
    if (team.melee && (!opponents.has(team.melee) || down.has(team.melee) || timedOut)) {
      if (team.melee.combat?.action?.approaching) interrupt(team.melee);
      team.melee = team.partner = null;
      team.nextMelee = time + 0.3;
    }
    if (team.partner && (!opponents.has(team.partner) || down.has(team.partner) || team.partner.combat.buckle)) team.partner = null;
    if (team.ranged && !team.ranged.combat?.action) team.ranged = null;
    if (followUp || !canBeHit()) return;
    const available = ninjas.filter(turnReady).map((npc) => ({ npc, distance: Math.hypot(a.x - npc.x, a.z - npc.z) }))
      .filter(({ npc, distance }) => distance <= 15 && visible(npc, a)).sort((first, second) => first.distance - second.distance);
    const specialty = (npc) => npc.fighter.type.specialty;
    const melee = (npc) => specialty(npc) !== 'shuriken' && specialty(npc) !== 'smoke' && specialty(npc) !== 'archer';

    // One attacker closes in while one throws. Everyone else holds a place in the rotating ring.
    if (!team.melee && time >= team.nextMelee) {
      const preferred = ['karambit', 'sword', 'staff'][team.meleeTurns % 3];
      const candidates = available.filter(({ npc }) => melee(npc));
      candidates.sort((first, second) => (specialty(first.npc) !== preferred) - (specialty(second.npc) !== preferred));
      for (const { npc, distance } of candidates) {
        if (npc === team.ranged || distance > 11.5) continue;
        const wantsVault = team.meleeTurns % 6 === 4;
        const partner = wantsVault && available.map((entry) => entry.npc).find((ally) => {
          const gap = Math.hypot(npc.x - ally.x, npc.z - ally.z);
          const toPlayer = Math.hypot(ally.x - a.x, ally.z - a.z);
          return ally !== npc && ally !== team.ranged && gap >= 1.45 && gap <= 6
            && toPlayer > 3 && toPlayer < 8.5 && traffic.combatLine(npc.x, npc.z, ally.x, ally.z, npc.combat.y);
        });
        if (wantsVault && !partner && time < team.nextMelee + 1) continue;
        team.melee = npc;
        team.meleeUntil = time + 2.8;
        team.meleeTurns++;
        if (partner) {
          team.partner = partner;
          npc.combat.action = { key: 'vault', approaching: true };
        }
        break;
      }
    }

    if (!team.ranged && time >= team.nextRanged) {
      const ranged = available.filter(({ npc, distance }) => distance >= 3.8 && npc !== team.melee && npc !== team.partner && !melee(npc));
      const canSmoke = time >= team.nextSmoke;
      const smokeThrower = canSmoke ? ranged.find(({ npc }) => specialty(npc) === 'smoke') : null;
      const shooters = ranged.filter(({ npc }) => ['shuriken', 'archer'].includes(specialty(npc)));
      const entry = smokeThrower ?? shooters[(team.rangedTurns ?? 0) % shooters.length];
      if (entry && (team.members.length > 1 || !team.melee)) {
        team.ranged = entry.npc;
        const smoke = specialty(entry.npc) === 'smoke';
        team.rangedTurns = (team.rangedTurns ?? 0) + 1;
        begin(entry.npc, a, smoke ? 'smoke' : specialty(entry.npc) === 'archer' ? 'arrow' : 'star');
        if (smoke) team.nextSmoke = time + 6.5;
        team.nextRanged = time + 2.0;
      }
    }
  }

  function removeShot(shot, burstAt = null) {
    shots.delete(shot);
    effects?.removeProjectile(shot);
    if (burstAt) {
      const y = traffic.combatGround(shot.owner, shot.x, shot.z);
      effects?.addSmoke(shot.x, y, shot.z, SMOKE_RADIUS);
      if (Math.hypot(burstAt.x - shot.x, burstAt.z - shot.z) <= SMOKE_RADIUS && Math.abs(burstAt.y - y) < 2.1
        && traffic.combatLine(shot.x, shot.z, burstAt.x, burstAt.z, y)) blindUntil = time + SMOKE_BLIND_TIME;
      if (squad) squad.turnUntil = time + 3.2;
    }
  }

  function update(a, dt, now) {
    time = now;
    if (followUp && (!opponents.has(followUp.npc) || down.has(followUp.npc))) followUp = null;
    assignApproaches(a, dt);
    coordinate(a, dt);
    for (const npc of opponents) {
      if (npc.combat.bagMissing && time >= npc.combat.bagUntil) npc.combat.bagMissing = false;
    }
    for (const shot of shots) {
      const { data } = shot;
      const count = Math.max(1, Math.ceil(dt * data.speed / 0.23));
      const step = dt / count;
      for (let i = 0; i < count; i++) {
        const x = shot.x + shot.vx * step, y = shot.y + shot.vy * step, z = shot.z + shot.vz * step;
        const wall = traffic.combatProjectileClear && !traffic.combatProjectileClear(x, y, z, data.radius);
        shot.age += step;
        if (wall || y <= traffic.combatGround(shot.owner, x, z) + data.radius || shot.age >= shot.lifetime) {
          removeShot(shot, shot.kind === 'smoke' ? a : null);
          break;
        }
        shot.x = x;
        shot.y = y;
        shot.z = z;
        shot.vy -= data.gravity * step;
        const radius = 0.31 + data.radius;
        if (data.damage && canBeHit() && (a.x - x) ** 2 + (a.z - z) ** 2 <= radius ** 2
          && y >= a.y + 0.22 - data.radius && y <= a.y + 1.65 + data.radius) {
          projectileStrike(shot, a);
          removeShot(shot);
          break;
        }
      }
    }
  }

  function aim(npc, a, action) {
    const s = npc.combat;
    const data = projectiles[moves[action.key].projectile];
    const lead = data && action.key !== 'fireball' ? Math.min(0.20, Math.hypot(a.x - npc.x, a.z - npc.z) / data.speed * 0.30) : 0;
    action.target = { x: a.x + (a.vx || 0) * lead, y: a.y, z: a.z + (a.vz || 0) * lead };
    s.heading = bearing(npc.x, npc.z, action.target);
  }

  function launch(npc, action, kind) {
    const s = npc.combat, data = projectiles[kind], { target } = action;
    const dirX = Math.sin(s.heading), dirZ = Math.cos(s.heading);
    const x = npc.x + dirX * 0.42, z = npc.z + dirZ * 0.42, y = s.y + 1.28;
    const travel = clamp(Math.hypot(target.x - x, target.z - z) / data.speed, 0.2, data.maxTravel ?? 1.15);
    const aimY = target.y + (kind === 'smoke' ? 0.13 : 1);
    const vy = (aimY - y) / travel + 0.5 * data.gravity * travel;
    if (traffic.combatProjectileClear && !traffic.combatProjectileClear(x, y, z, data.radius)) return;
    let angles = [0];
    if (kind === 'star' && !action.followUp) {
      s.volley = (s.volley ?? 0) + 1;
      angles = s.volley % 2 === 1 ? [-30, 0, 30] : [-30, -15, 0, 15, 30];
    }
    for (const degrees of angles) {
      const heading = s.heading + degrees * Math.PI / 180;
      const shot = { owner: npc, kind, data, followUp: action.followUp, x, y, z, vx: Math.sin(heading) * data.speed, vy, vz: Math.cos(heading) * data.speed,
        power: npc.fighter.type.power, age: 0, lifetime: kind === 'smoke' ? travel : (data.lifetime ?? 1.45) };
      shots.add(shot);
      effects?.addProjectile(shot);
    }
    if (kind === 'backpack') {
      s.bagUntil = time + 2.9;
      s.bagMissing = true;
    }
  }

  function begin(npc, a, key) {
    const s = npc.combat, move = moves[key];
    const action = s.action = { key, elapsed: 0, landed: false };
    s.next = time + Math.max(move.duration, npc.fighter.type.attackInterval) + (key === 'smash' ? 0.25 : 0);
    aim(npc, a, action);
    return action;
  }

  function clearAction(npc) {
    const s = npc.combat;
    s.action = null;
    s.air = 0;
    s.vaultPartner = null;
    if (squad?.partner === npc) squad.partner = null;
    if (squad?.melee === npc) {
      squad.melee = squad.partner = null;
      squad.nextMelee = time + 0.45;
    }
  }

  function interrupt(npc) {
    if (isFollowingUp(npc)) followUp = null;
    clearAction(npc);
  }

  function finish(npc, key) {
    const s = npc.combat, { role } = npc.fighter.type;
    if (s.action.followUp && isFollowingUp(npc)) followUp = null;
    clearAction(npc);
    if (role === 'runner' || role === 'ninja') s.retreatUntil = time + (key === 'vault' ? 1.1 : 0.85);
  }

  function travel(npc, dx, dz, step, dt) {
    const distance = Math.hypot(dx, dz);
    if (distance < 0.04) return;
    const x = dx / distance, z = dz / distance;
    const s = npc.combat;
    const stride = Math.min(distance, step);
    moveNpc(npc, x * stride, z * stride, dt, false);
    if (Math.hypot(s.vx, s.vz) * dt >= stride * 0.4) return;
    for (const offset of [0.86, -0.86, 1.5, -1.5]) {
      const turn = offset * s.side;
      moveNpc(npc, (x * Math.cos(turn) + z * Math.sin(turn)) * stride,
        (z * Math.cos(turn) - x * Math.sin(turn)) * stride, dt, false);
      if (Math.hypot(s.vx, s.vz) * dt >= stride * 0.25) return;
    }
  }

  function separation(npc, spacing, onlyThrowers = false) {
    let x = 0, z = 0, nearest = spacing, awayX = 0, awayZ = 0;
    for (const other of opponents) {
      if (other === npc || down.has(other) || (onlyThrowers && other.fighter.type.role !== 'thrower')) continue;
      const dx = npc.x - other.x, dz = npc.z - other.z;
      const gap = Math.hypot(dx, dz);
      if (gap >= spacing || gap < 0.001) continue;
      const strength = (spacing - gap) / spacing;
      x += dx / gap * strength;
      z += dz / gap * strength;
      if (gap < nearest) {
        nearest = gap;
        awayX = dx / gap;
        awayZ = dz / gap;
      }
    }
    // Pick a way out even if nearby fighters on both sides cancel each other's steering force.
    const crowded = nearest < spacing * 0.72;
    if (crowded && Math.hypot(x, z) < 0.1) return { x: awayX, z: awayZ, crowded };
    return { x, z, crowded };
  }

  function approach(npc, a, pace, dt, reach, flank = 0.25) {
    const dx = a.x - npc.x, dz = a.z - npc.z;
    const distance = Math.max(0.001, Math.hypot(dx, dz));
    const closing = canAdvance(npc);
    const targetRange = closing ? reach : Math.max(4.3, reach + 2);
    const radial = clamp((distance - targetRange) / 1.1, closing ? 0 : -0.85, 1);
    const s = npc.combat;
    s.side ??= npc.rig.seed % 2 < 1 ? -1 : 1;
    const angle = flankAngles.get(npc);
    const orbit = closing ? s.side * (distance > reach + 0.7 ? flank : 0)
      : -clamp(signedAngle((angle ?? formationAngle ?? 0) - bearing(a.x, a.z, npc)) * 1.4, -0.86, 0.86);
    const space = separation(npc, 2.9);
    const x = (dx * radial + dz * orbit) / distance + space.x * 1.2;
    const z = (dz * radial - dx * orbit) / distance + space.z * 1.2;
    travel(npc, x, z, pace * dt * Math.min(1, Math.hypot(x, z)), dt);
  }

  function approachVault(npc, a, dt) {
    const s = npc.combat, ally = squad?.partner;
    if (!ally) { interrupt(npc); return; }
    const dx = ally.x - npc.x, dz = ally.z - npc.z;
    const gap = Math.hypot(dx, dz);
    if (gap > 1.04) {
      travel(npc, dx, dz, 8.4 * NINJA_SPEED_MULTIPLIER * dt, dt);
      s.heading = Math.atan2(dx, dz);
      return;
    }
    const action = begin(npc, a, 'vault');
    action.aimLocked = true;
    s.vaultPartner = ally;
    const dxToAlly = (ally.x - npc.x) / Math.max(gap, 0.01), dzToAlly = (ally.z - npc.z) / Math.max(gap, 0.01);
    action.launchX = dxToAlly;
    action.launchZ = dzToAlly;
    const toPlayer = Math.hypot(a.x - ally.x, a.z - ally.z);
    action.speed = clamp((toPlayer - 0.2) / 0.49, 8.5, 15);
    squad.meleeUntil = time + 1;
  }

  function groundPound(npc, a, move) {
    onGroundPound?.(npc.x, npc.combat.y, npc.z, move.reach);
    return npcStrike(npc, a, move);
  }

  function stepChargingPound(npc, a, move, dt) {
    const s = npc.combat, action = s.action;
    if (action.landed) {
      action.elapsed += dt;
      if (action.elapsed >= move.duration) {
        finish(npc, action.key);
        npc.rig.combatPose = null;
      } else {
        npc.rig.combatPose = { trialAction: 'smash', swing: 1, amount: 1 - action.elapsed / move.duration };
      }
      return;
    }
    if (action.elapsed < move.windup) {
      aim(npc, a, action);
      action.elapsed = Math.min(move.windup, action.elapsed + dt);
      npc.rig.combatPose = { tackle: 0.52 + 0.44 * action.elapsed / move.windup, warning: 'heavy', warningRadius: move.reach };
      return;
    }
    const remaining = Math.hypot(action.target.x - npc.x, action.target.z - npc.z) - 0.8;
    const stride = Math.min(move.chargeSpeed * dt, Math.max(0, remaining));
    moveNpc(npc, Math.sin(s.heading) * stride, Math.cos(s.heading) * stride, dt, false);
    s.y = traffic.combatGround(npc, npc.x, npc.z);
    action.elapsed += dt;
    const blocked = Math.hypot(s.vx, s.vz) * dt < stride * 0.35;
    if (stride >= remaining || blocked || action.elapsed >= move.windup + move.chargeTime) {
      s.vx = s.vz = 0;
      action.landed = true;
      action.elapsed = 0;
      npc.rig.combatPose = { trialAction: 'smash', amount: 1, swing: 1 };
      groundPound(npc, a, move);
    } else npc.rig.combatPose = { tackle: 1, warning: 'heavy', warningRadius: move.reach };
  }

  function animate(npc, a, dt) {
    const s = npc.combat, action = s.action;
    if (action.approaching) { approachVault(npc, a, dt); return; }
    const move = moves[action.key];
    if (move.chargeSpeed) { stepChargingPound(npc, a, move, dt); return; }
    const speedMultiplier = npc.fighter.type.role === 'ninja' ? NINJA_SPEED_MULTIPLIER : 1;
    action.elapsed += dt;
    const preparingFollowUp = action.followUp && downPhase() !== null;
    if (preparingFollowUp) {
      action.elapsed = Math.min(action.elapsed, move.windup - FOLLOW_UP_RELEASE_TIME);
      const distance = Math.hypot(a.x - npc.x, a.z - npc.z);
      const standoff = move.projectile ? 6.5 : move.reach - 0.55;
      const pace = move.rush ?? Math.max(5.7, npc.fighter.type.speed);
      travel(npc, a.x - npc.x, a.z - npc.z, Math.min(pace * speedMultiplier * dt, Math.max(0, distance - standoff)), dt);
      aim(npc, a, action);
      action.aimLocked = true;
    }
    const progress = action.elapsed / move.windup;
    const leap = action.key === 'leap' || action.key === 'rebound' || action.key === 'swordLeap';
    const aimUntil = move.projectile ? 0.66 : leap ? 0.24 : 0.50;
    if (!action.aimLocked && progress < aimUntil) aim(npc, a, action);
    if (move.rush && !preparingFollowUp) {
      const pullingBack = action.key === 'feint' && progress > 0.7;
      const gap = Math.hypot(action.target.x - npc.x, action.target.z - npc.z);
      const gapLimit = action.key === 'staffTrip' ? 0 : 1.15;
      const step = move.rush * speedMultiplier * dt;
      const stride = pullingBack ? -step : Math.min(step, Math.max(0, gap - gapLimit));
      if (progress < 0.94 || pullingBack || action.key === 'staffTrip') {
        moveNpc(npc, Math.sin(s.heading) * stride, Math.cos(s.heading) * stride, dt, false);
      }
    }
    if (action.key === 'vault' || leap) {
      const vault = action.key === 'vault';
      const launch = vault ? 0 : action.key === 'rebound' ? 0.09 : 0.12;
      const flight = clamp((action.elapsed - launch) / (move.duration - launch - 0.045), 0, 1);
      s.air = Math.sin(flight * Math.PI) * (vault ? 1.85 : action.key === 'swordLeap' ? 1.4 : 0.88);
      if (flight > 0 && flight < 1) {
        const { target } = action;
        // The vault starts across the braced teammate and then angles toward the locked target.
        const crossingAlly = vault && action.elapsed < 0.13;
        const gap = Math.hypot(target.x - npc.x, target.z - npc.z);
        if (vault && !crossingAlly && !action.crossed) {
          s.heading = bearing(npc.x, npc.z, target);
          action.crossed = true;
        }
        const speed = action.speed ??= clamp((gap - 0.74) / (move.windup - launch), 4.2, 15.5);
        const step = speed * speedMultiplier * dt;
        const stride = crossingAlly ? step : Math.min(step, Math.max(0, gap - 0.78));
        const dirX = crossingAlly ? action.launchX : Math.sin(s.heading);
        const dirZ = crossingAlly ? action.launchZ : Math.cos(s.heading);
        moveNpc(npc, dirX * stride, dirZ * stride, dt, false);
      }
    }
    s.y = traffic.combatGround(npc, npc.x, npc.z);
    // A shuriken attack fires three spaced volleys; interruption cancels the remaining throws.
    if (action.key === 'star') {
      action.volleys ??= 0;
      while (action.volleys < STAR_VOLLEYS && action.elapsed >= move.windup + action.volleys * STAR_INTERVAL) {
        launch(npc, action, 'star');
        action.volleys++;
      }
      action.landed = action.volleys === STAR_VOLLEYS;
    } else if (!action.landed && progress >= 1 && action.key !== 'feint') {
      if (move.projectile) {
        action.landed = true;
        if (move.projectile === 'fireball') aim(npc, a, action);
        launch(npc, action, move.projectile);
      } else {
        const hit = move.groundPound ? groundPound(npc, a, move) : npcStrike(npc, a, move);
        action.landed = !!hit || (action.key !== 'vault' && !leap);
      }
    }
    if (!npc.combat || s.action !== action) return;
    if (action.elapsed >= move.duration) {
      if (action.key === 'leap' && canBeHit()) {
        begin(npc, a, 'rebound');
        return;
      }
      finish(npc, action.key);
      npc.rig.combatPose = null;
      return;
    }
    const amount = progress < 1 ? Math.max(0.12, progress) : (move.duration - action.elapsed) / (move.duration - move.windup);
    if (move.projectile === 'arrow') {
      const recovery = clamp((action.elapsed - move.windup) / (move.duration - move.windup), 0, 1);
      const raise = clamp(progress * 4, 0, 1) * (1 - recovery);
      const draw = clamp((progress - 0.18) / 0.82, 0, 1);
      npc.rig.combatPose = { trialAction: 'bow', amount: raise, draw, release: recovery, released: action.landed,
        warning: action.landed ? null : 'bow' };
      return;
    }
    if (action.key === 'star') {
      const firstRelease = action.elapsed - move.windup;
      const beat = clamp(Math.floor((firstRelease + 0.12) / STAR_INTERVAL), 0, STAR_VOLLEYS - 1);
      const swing = clamp((firstRelease - beat * STAR_INTERVAL + 0.08) / 0.15, 0, 1);
      const recover = clamp((firstRelease - (STAR_VOLLEYS - 1) * STAR_INTERVAL - 0.07) / 0.17, 0, 1);
      npc.rig.combatPose = { trialAction: 'starFan', amount: clamp(progress * 2.5, 0, 1) * (1 - recover),
        swing, beat, warning: action.landed ? null : 'starFan' };
      return;
    }
    npc.rig.combatPose = { kind: move.kind, style: move.style, trialAction: move.pose, amount,
      warningRadius: move.groundPound ? move.reach : undefined,
      swing: clamp((progress - 0.7) / 0.55, 0, 1), warning: progress < 1 && (action.followUp ? 'heavy'
        : move.projectile === 'fireball' ? 'fireball' : move.projectile ? 'throw' : action.key === 'vault' || leap ? 'leap'
          : move.pose === 'smash' || move.pose === 'backhand' || move.rush ? 'heavy' : null) };
  }

  function ninjaStep(npc, a, distance, dt) {
    const s = npc.combat;
    const { specialty } = npc.fighter.type;
    const stride = npc.fighter.type.speed * NINJA_SPEED_MULTIPLIER * dt;
    if (npc === squad.partner && squad.melee?.combat?.action?.key === 'vault') {
      npc.rig.combatPose = { trialAction: 'brace', amount: 1, warning: 'leap' };
      return;
    }
    if (distance <= 1.52 && turnReady(npc) && visible(npc, a)) {
      begin(npc, a, 'ninjaJab');
      return;
    }
    // A lone smoke ninja advances when it has no squad left to cover.
    if (specialty === 'smoke' && squad.members.length === 1) {
      if (distance > 1.4) travel(npc, a.x - npc.x, a.z - npc.z, Math.min(stride, distance - 1.4), dt);
      return;
    }
    if (npc === squad.melee && time >= (s.retreatUntil ?? 0)) {
      const canReach = visible(npc, a);
      if (!turnReady(npc)) return;
      if (canReach && specialty === 'karambit' && distance <= 4.75) {
        s.rushes = (s.rushes ?? 0) + 1;
        const feint = !s.didFeint && (playerCharging() || s.rushes % 3 === 1);
        s.didFeint = feint;
        begin(npc, a, feint ? 'feint' : 'karambit');
      } else if (canReach && specialty === 'sword' && distance <= 6.6) {
        if (distance <= 2.95) {
          s.swordSmashNext = false;
          begin(npc, a, 'swordSmash');
        } else if (!s.swordSmashNext) {
          s.swordSmashNext = true;
          begin(npc, a, 'swordLeap');
        } else travel(npc, a.x - npc.x, a.z - npc.z, stride, dt);
      } else if (canReach && specialty === 'staff' && distance <= 5.25) {
        if (distance < 2.25) travel(npc, npc.x - a.x, npc.z - a.z, stride, dt);
        else begin(npc, a, 'staffTrip');
      } else travel(npc, a.x - npc.x, a.z - npc.z, stride * 1.22, dt);
      return;
    }
    const slot = squad.members.indexOf(npc);
    const theta = squad.angle + slot * TAU / squad.members.length;
    const radius = squad.members.length > 1 ? (slot % 2 ? 7.6 : 6.5) : 4.8;
    // Peel straight out of bat range before rejoining the ring.
    if (distance < (time < (s.retreatUntil ?? 0) ? 5.5 : 3.8)) {
      travel(npc, npc.x - a.x + Math.sin(theta) * 0.7, npc.z - a.z + Math.cos(theta) * 0.7, stride * 1.23, dt);
    } else {
      const current = bearing(a.x, a.z, npc);
      const delta = Math.atan2(Math.sin(theta - current), Math.cos(theta - current));
      const next = current + clamp(delta, -0.55, 0.55);
      travel(npc, a.x + Math.sin(next) * radius - npc.x, a.z + Math.cos(next) * radius - npc.z, stride, dt);
    }
  }

  function step(npc, a, dt) {
    const s = npc.combat, { type } = npc.fighter, { role } = type;
    const dx = a.x - npc.x, dz = a.z - npc.z, distance = Math.max(0.001, Math.hypot(dx, dz));
    s.side ??= npc.rig.seed % 2 < 1 ? -1 : 1;
    s.vx = s.vz = 0;
    if (isFollowingUp(npc) && !s.action?.followUp && time >= followUp.startsAt) {
      clearAction(npc);
      begin(npc, a, followUp.key).followUp = true;
    }
    if (s.action) { animate(npc, a, dt); return; }
    s.heading = Math.atan2(dx, dz);
    npc.rig.combatPose = null;
    if (!canBeHit()) return;
    if (role === 'ninja') { ninjaStep(npc, a, distance, dt); }
    else {
      const ready = time >= s.next && visible(npc, a);
      const atRange = distance >= 3 && distance <= 13;
      const hasBag = time >= (s.bagUntil ?? 0);
      const special = time >= (s.specialAt ?? s.next);
      const spacing = role === 'thrower' ? separation(npc, type.throwerSpacing ?? 5, true) : null;
      const canStrike = role !== 'wizard' && (canAdvance(npc) || role === 'thrower' || distance < 1.25);
      if (spacing?.crowded) travel(npc, spacing.x * 2, spacing.z * 2, dt * type.speed, dt);
      else if (ready && role === 'thrower' && atRange) begin(npc, a, 'stone');
      else if (ready && role === 'wizard' && distance >= 2.6 && distance <= 16) begin(npc, a, 'fireball');
      else if (ready && role === 'student' && hasBag && special && distance >= 3.5 && distance <= 12) {
        begin(npc, a, 'backpack');
        s.specialAt = time + 5.8;
      } else if (ready && role === 'athlete' && canAdvance(npc) && special && distance >= 3.3 && distance <= (type.poundCharge ? 9.8 : 7)
        && ![...opponents].some((other) => ['leap', 'rebound', 'athletePound'].includes(other.combat.action?.key))) {
        begin(npc, a, type.poundCharge ? 'athletePound' : 'leap');
        s.specialAt = time + 4.6;
      } else if (ready && role === 'giant' && distance <= 2.24 && time >= (s.backhandAt ?? 0)) {
        begin(npc, a, 'backhand');
        s.backhandAt = time + BACKHAND_COOLDOWN;
      } else if (ready && role === 'giant' && canStrike && distance > 2.85 && distance <= 4.55 && time >= (s.poundAt ?? 0)) {
        begin(npc, a, 'colossusPound');
        s.poundAt = time + COLOSSUS_POUND_COOLDOWN;
      } else if (ready && role === 'giant' && canStrike && distance <= 2.85) begin(npc, a, 'smash');
      else if (ready && role !== 'giant' && canStrike && distance <= (role === 'student' && hasBag ? 2.3 : role === 'athlete' ? 1.84 : 1.46)) {
        const strike = role === 'student' && hasBag ? 'bag' : role === 'athlete' ? (s.kickNext ? 'kick' : 'cross') : 'jab';
        begin(npc, a, strike);
        if (role === 'athlete') s.kickNext = !s.kickNext;
      } else if (role === 'runner' && (canAdvance(npc) || time < (s.retreatUntil ?? 0))) {
        s.weave ??= npc.rig.seed;
        s.weave += dt * 3.7;
        const retreat = time < (s.retreatUntil ?? 0);
        const radial = retreat ? -0.85 : distance < 2.4 && time < s.next ? 0 : 1;
        const side = Math.sin(s.weave) * 0.78 + s.side * 0.46;
        const space = separation(npc, 2.7);
        travel(npc, (dx * radial + dz * side) / distance + space.x * 1.2,
          (dz * radial - dx * side) / distance + space.z * 1.2, dt * type.speed, dt);
      } else if (role === 'thrower' || role === 'wizard') {
        const radial = distance < (role === 'wizard' ? 7 : 5.5) ? -1 : distance > (role === 'wizard' ? 12 : 9) ? 1 : 0;
        const side = s.side * 0.64;
        travel(npc, (dx * radial + dz * side) / distance + (spacing?.x ?? 0) * 1.8,
          (dz * radial - dx * side) / distance + (spacing?.z ?? 0) * 1.8, dt * type.speed, dt);
      } else approach(npc, a, type.speed, dt, role === 'giant' ? 2.5 : 1.38, role === 'athlete' ? 0.32 : 0.25);
    }
    s.y = traffic.combatGround(npc, npc.x, npc.z);
  }

  return { update, step, approach, canAdvance, interrupt, clear, queueFollowUp, isFollowingUp,
    get blindness() { return clamp((blindUntil - time) / 0.35, 0, 1); } };
}
