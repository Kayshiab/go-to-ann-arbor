import { airAccel, BALL_R, greenApproachRun, slope, rollResistance, SHOT_STEP, SPIN_DECAY, SURFACE } from './golf-physics.js';

export const CUP_RADIUS = 0.10795 / 2;
export const CUP_SIDES = 64;
const CUP_DEPTH = 0.102;
const MASS = 0.04593;
const FIRST_GREEN_BOUNCE = 0.08;
const CUP_CONTACT_CLEARANCE = 0.25;
const GRID = 0.5, CELLS = 48, RECENTER = 8;
const FRICTION = { green: 0.28, fairway: 0.38, tee: 0.42, rough: 0.75, bunker: 1.15 };
let loading, rapier;

export function prepareGolfPhysics() {
  // @dimforge/rapier3d-compat 0.21.0 embeds WASM in its ES module.
  // A computed import keeps it out of the Hermes bundle.
  const modulePath = () => new URL('../vendor/rapier/rapier.mjs', import.meta.url).href;
  return loading ??= typeof WebAssembly === 'undefined' || globalThis.HermesInternal
    ? Promise.resolve('legacy')
    : import(modulePath()).then(async ({ default: engine }) => {
      await engine.init();
      rapier = engine;
      return 'rapier';
    }).catch(error => {
      console.warn('Golf is using legacy physics because Rapier could not initialize.', error);
      return 'legacy';
    });
}

function terrainPatch(turf, anchor, x, y, z, pin) {
  const vertices = [], indices = [];
  const lip = pin ? turf(...pin) : 0;
  const vertex = (px, py, pz) => {
    const index = vertices.length / 3;
    vertices.push(px - x, py - y, pz - z);
    return index;
  };
  const at = (i, j) => j * (CELLS + 1) + i;
  const ci = Math.round((anchor[0] - x) / GRID) + CELLS / 2;
  const cj = Math.round((anchor[1] - z) / GRID) + CELLS / 2;
  const cup = pin && ci > 0 && cj > 0 && ci < CELLS && cj < CELLS;
  for (let j = 0; j <= CELLS; j++) {
    for (let i = 0; i <= CELLS; i++) {
      const px = x + (i - CELLS / 2) * GRID, pz = z + (j - CELLS / 2) * GRID;
      vertex(px, turf(px, pz), pz);
    }
  }
  for (let j = 0; j < CELLS; j++) {
    for (let i = 0; i < CELLS; i++) {
      if (cup && i >= ci - 1 && i <= ci && j >= cj - 1 && j <= cj) continue;
      const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
      if ((i + j) % 2 === 0) indices.push(a, c, b, b, c, d);
      else indices.push(a, c, d, a, d, b);
    }
  }
  if (cup) {
    const perimeter = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]
      .map(([i, j]) => at(ci + i, cj + j));
    const rim = [], floor = [];
    for (let i = 0; i < CUP_SIDES; i++) {
      const angle = 2 * Math.PI * i / CUP_SIDES;
      const px = pin[0] + CUP_RADIUS * Math.cos(angle), pz = pin[1] + CUP_RADIUS * Math.sin(angle);
      rim.push(vertex(px, lip, pz));
      floor.push(vertex(px, lip - CUP_DEPTH, pz));
    }
    const bottom = vertex(pin[0], lip - CUP_DEPTH, pin[1]);
    const sector = CUP_SIDES / perimeter.length;
    for (let i = 0; i < CUP_SIDES; i++) {
      const j = (i + 1) % CUP_SIDES, k = Math.floor(i / sector);
      const next = perimeter[(k + 1) % perimeter.length];
      const offset = i % sector;
      indices.push(offset < sector / 2 ? perimeter[k] : next, rim[i], rim[j]);
      if (offset === sector / 2) indices.push(perimeter[k], rim[i], next);
      indices.push(rim[i], floor[i], rim[j], rim[j], floor[i], floor[j], bottom, floor[j], floor[i]);
    }
  }
  return [Float32Array.from(vertices), Uint32Array.from(indices)];
}

function angularVelocity(ball, rolling) {
  const speed = Math.hypot(ball.vx, ball.vz) || 1;
  const spin = rolling ? -speed / BALL_R : ball.spin || 0;
  return { x: -ball.vz / speed * spin, y: 0, z: ball.vx / speed * spin };
}

class GolfContact {
  constructor(ball, rolling) {
    this.world = new rapier.World({ x: 0, y: -9.8, z: 0 });
    this.world.integrationParameters.normalizedAllowedLinearError = 0.00005;
    this.world.integrationParameters.normalizedPredictionDistance = 0.001;
    this.world.timestep = SHOT_STEP;
    this.world.numSolverIterations = 4;
    this.world.numInternalPgsIterations = 4;
    this.world.maxCcdSubsteps = 4;
    this.body = this.world.createRigidBody(rapier.RigidBodyDesc.dynamic().setCcdEnabled(true).setCanSleep(false));
    this.sphere = this.world.createCollider(rapier.ColliderDesc.ball(BALL_R).setMass(MASS)
      .setFrictionCombineRule(rapier.CoefficientCombineRule.Max)
      .setRestitutionCombineRule(rapier.CoefficientCombineRule.Max), this.body);
    this.body.setAngvel(angularVelocity(ball, rolling), false);
  }

  position(ball) {
    this.body.setTranslation({ x: ball.x - this.x, y: ball.y - this.y, z: ball.z - this.z }, false);
  }

  patch(ball, turf, pin, anchor) {
    const x = anchor[0] + Math.round((ball.x - anchor[0]) / RECENTER) * RECENTER;
    const z = anchor[1] + Math.round((ball.z - anchor[1]) / RECENTER) * RECENTER;
    if (x === this.x && z === this.z) return;
    if (this.ground) this.world.removeCollider(this.ground, false);
    this.x = x;
    this.y = turf(x, z);
    this.lip = pin ? turf(...pin) : null;
    this.z = z;
    const mesh = terrainPatch(turf, anchor, x, this.y, z, pin);
    this.ground = this.world.createCollider(rapier.ColliderDesc.trimesh(...mesh, rapier.TriMeshFlags.FIX_INTERNAL_EDGES)
      .setFriction(0).setRestitution(0));
    this.position(ball);
  }
}

export function releaseRapierShot(shot) {
  shot?.rapierContact?.world.free();
  if (shot) delete shot.rapierContact;
}

export function stepRapierBall(shot, dt, { turf, greenAt, surfaceAt, inWater },
  { wind, pin, greenSpeed, collideTrees, onGroundContact }) {
  const b = shot.ball;
  const contact = shot.rapierContact ??= new GolfContact(b, shot.rolling);
  const anchor = pin || (contact.anchor ??= [b.x, b.z]);
  const { body, sphere, world } = contact;
  contact.startedRolling ??= shot.rolling;
  for (let i = 0, count = Math.round(dt / SHOT_STEP); i < count; i++) {
    shot.hangTime += SHOT_STEP;
    const sp = Math.hypot(b.vx, b.vz);
    const altitude = b.y - turf(b.x, b.z) - BALL_R;
    const nearGround = altitude < 2 + Math.abs(b.vy) * SHOT_STEP;
    const green = nearGround ? greenAt(b.x, b.z) : null;
    const lie = nearGround ? surfaceAt(b.x, b.z, Boolean(green)) : 'rough';
    if (!contact.ground || nearGround) contact.patch(b, turf, pin, anchor);
    sphere.setFriction(FRICTION[lie]);
    const isFirstApproachImpact = lie === 'green' && !contact.startedRolling && !shot.impactSettled && b.vy < -2 &&
      (!pin || Math.hypot(b.x - pin[0], b.z - pin[1]) > CUP_CONTACT_CLEARANCE);
    sphere.setRestitution(isFirstApproachImpact ? FIRST_GREEN_BOUNCE : SURFACE[lie].bounce);

    let vx = b.vx, vy = b.vy, vz = b.vz;
    const omega = body.angvel();
    if (shot.rolling) {
      const grain = green && sp ? (vx * green.grainX + vz * green.grainZ) / sp : 0;
      // At higher speeds the turf absorbs more energy as the ball rolls over it.
      const fastRoll = Math.max(0, sp - 2);
      const resistance = rollResistance(lie, greenSpeed, grain) * (1 + 0.18 * fastRoll ** 2);
      const keep = sp ? Math.max(0, 1 - resistance * SHOT_STEP / sp) : 0;
      vx *= keep;
      vz *= keep;
      body.setAngvel({ x: omega.x * keep, y: omega.y, z: omega.z * keep }, false);
      if (green && sp) {
        const [gx, gz] = slope(turf, b.x, b.z);
        const downhill = Math.max(0, -(gx * vx + gz * vz) / sp);
        vx -= 2 * downhill * vx / sp * SHOT_STEP;
        vz -= 2 * downhill * vz / sp * SHOT_STEP;
      }
      shot.rolled += sp * SHOT_STEP;
    } else {
      const a = airAccel(vx, vy, vz, b.spin || 0, wind.x, wind.z, shot.landed ? 0 : b.curve);
      vx += a.x * SHOT_STEP;
      vy += (a.y + 9.8) * SHOT_STEP;
      vz += a.z * SHOT_STEP;
      const decay = 1 - SHOT_STEP / SPIN_DECAY;
      b.spin = (b.spin || 0) * decay;
      body.setAngvel({ x: omega.x * decay, y: omega.y * decay, z: omega.z * decay }, false);
    }

    const startX = b.x, startZ = b.z;
    body.setLinvel({ x: vx, y: vy, z: vz }, false);
    world.step();
    const position = body.translation(), velocity = body.linvel();
    b.x = position.x + contact.x;
    b.y = position.y + contact.y;
    b.z = position.z + contact.z;
    b.vx = velocity.x;
    b.vy = velocity.y;
    b.vz = velocity.z;

    let touching = false;
    world.contactPair(sphere, contact.ground, (manifold, flipped) => {
      for (let j = 0; j < manifold.numContacts(); j++) {
        if (manifold.contactDist(j) >= 0.00005) continue;
        touching = true;
        if (!pin || shot.cupContact) continue;
        const point = flipped ? manifold.localContactPoint1(j) : manifold.localContactPoint2(j);
        if (point && Math.hypot(point.x + contact.x - pin[0], point.z + contact.z - pin[1]) <= CUP_RADIUS + 0.0005) {
          shot.cupContact = true;
        }
      }
    });
    const impact = touching || (nearGround && vy < -1 && b.vy - vy > 0.15);
    if (impact && !shot.landed && !contact.startedRolling) {
      shot.carryPoint = [b.x, b.y, b.z];
      shot.firstContactSpeed = Math.hypot(vx, vy, vz);
      shot.firstContactAngle = Math.atan2(-vy, Math.hypot(vx, vz)) * 180 / Math.PI;
      shot.landed = true;
      if (vy <= -2.5 && lie !== 'bunker') onGroundContact?.(b.x, b.z, lie);
    }
    const radial = pin ? Math.hypot(b.x - pin[0], b.z - pin[1]) : Infinity;
    // A green absorbs additional forward speed during a descending approach's first rebound.
    if (!contact.greenBraked && shot.landed && !shot.impactSettled && lie === 'green' &&
        !contact.startedRolling && vy < -2 && b.vy - vy > 1 && radial > CUP_CONTACT_CLEARANCE) {
      const descent = Math.min(1, -vy / Math.max(1, Math.hypot(vx, vz)));
      const run = greenApproachRun(shot, descent);
      const rollSpeed = Math.sign(run) * Math.sqrt(2 * rollResistance(lie, greenSpeed) * Math.abs(run));
      const speed = Math.hypot(vx, vz) || 1;
      b.vx = vx / speed * rollSpeed;
      b.vz = vz / speed * rollSpeed;
      b.vy = Math.min(1.05, b.vy);
      body.setLinvel({ x: b.vx, y: b.vy, z: b.vz }, false);
      body.setAngvel(angularVelocity(b, true), false);
      contact.greenBraked = true;
    }
    if (shot.landed) {
      const horizontalSpeed = Math.hypot(b.vx, b.vz);
      const spin = body.angvel();
      b.spin = horizontalSpeed ? Math.max(0, (spin.z * b.vx - spin.x * b.vz) / horizontalSpeed) : 0;
    }
    if (shot.landed && !shot.impactSettled) {
      if (b.vy > (shot.firstBounce || 0)) {
        shot.firstBounce = b.vy;
        shot.firstBounceHorizontalSpeed = Math.hypot(b.vx, b.vz);
      }
      shot.firstBounce ??= 0;
      if (b.vy <= 0 && (shot.firstBounce > 0 || touching && Math.abs(b.vy) < 0.25)) shot.impactSettled = true;
    }
    const atCup = radial < CUP_RADIUS + BALL_R;
    if (radial < CUP_RADIUS && b.y <= contact.lip + BALL_R) shot.cupEntrySpeed ??= Math.hypot(vx, vy, vz);
    if (radial <= CUP_RADIUS - BALL_R && b.y + BALL_R <= contact.lip) return 'holed';
    if ((impact || (nearGround && altitude <= 0.005)) && inWater(b.x, b.z)) return 'water';

    shot.rolling = touching && Math.abs(b.vy) < 0.25 && !atCup;
    if (collideTrees) {
      const oldSpin = b.spin, oldX = b.x, oldZ = b.z;
      collideTrees(b, SHOT_STEP);
      if (b.x !== oldX || b.z !== oldZ) contact.position(b);
      if (b.spin !== oldSpin) body.setAngvel(angularVelocity(b, shot.rolling), false);
    }
    if (shot.rolling && Math.hypot(b.vx, b.vz) < 0.025 && Math.hypot(b.x - startX, b.z - startZ) < 0.00011) {
      contact.still = (contact.still || 0) + 1;
      if (contact.still >= 12) return 'rest';
    } else {
      contact.still = 0;
    }
    if (shot.hangTime >= 25 && (shot.rolling || touching || shot.landed && altitude < 0.1 || b.y <= turf(b.x, b.z))) return 'rest';
  }
}
