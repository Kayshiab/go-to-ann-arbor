import { MathUtils, Vector3 } from 'three/webgpu';
import { TOWN_BOUNDS } from './city-config.js';
import { groundHeight, waterLevel } from './terrain.js';
import { createBirdKit, BIRD_FOLDED } from './animal-birds.js';

const { clamp, damp } = MathUtils;
const WING_SAMPLES = [-1, -0.5, 0, 0.5, 1];
const MIN_SPEED = 8;
const MAX_SPEED = 30;
const CEILING = 450;
const TAKEOFF_TIME = 1.05;

// Simulated thermals are placed over open areas near familiar landmarks.
export const EAGLE_THERMALS = [
  { name: 'Argo', x: 360, z: -1800, radius: 165, strength: 3.35 },
  { name: 'Nichols Arboretum', x: 2250, z: -220, radius: 210, strength: 3.7 },
  { name: 'Gallup Park', x: 4040, z: 420, radius: 240, strength: 4 },
  { name: 'Michigan Stadium', x: -29, z: 1529, radius: 180, strength: 3.5 }
];

function thermalAt(eagle, dt) {
  const { x, y, z } = eagle.position;
  const altitude = y - surface(x, z);
  const altitudeFactor = MathUtils.smoothstep(altitude, 6, 30) * (1 - MathUtils.smoothstep(altitude, 280, CEILING));
  let lift = 0;
  let thermal = null;
  for (const zone of EAGLE_THERMALS) {
    const distance = Math.hypot(x - zone.x, z - zone.z);
    const strength = zone.strength * (1 - MathUtils.smoothstep(distance, zone.radius * 0.2, zone.radius));
    if (strength * altitudeFactor <= lift) continue;
    lift = strength * altitudeFactor;
    thermal = zone;
  }
  eagle.thermalLift = damp(eagle.thermalLift, lift, 2.4, dt);
  eagle.thermalName = lift >= 0.65 ? thermal.name : null;
}

export function createEagle(scene) {
  const kit = createBirdKit('baldEagle');
  const body = kit.make();
  const mesh = body.mesh;
  mesh.visible = false;
  scene.add(mesh);
  return {
    type: 'eagle', label: 'Bald eagle', mesh, position: new Vector3(),
    heading: 0, speed: MIN_SPEED, verticalSpeed: 0, bank: 0, pitch: 0, phase: 0, wingbeat: 0, tuck: 0, takeoff: null,
    thermalLift: 0, thermalName: null, windX: 0, windZ: 0, groundSpeed: 0,
    dispose() {
      mesh.removeFromParent();
      mesh.skeleton.dispose();
      kit.dispose();
    },
    pose() {
      mesh.position.copy(this.position);
      this.pitch = Math.atan2(this.verticalSpeed - this.thermalLift, this.speed);
      mesh.rotation.set(-this.pitch, this.heading, -this.bank, 'YXZ');
      kit.pose(body, { ...BIRD_FOLDED, flap: this.phase, beat: this.wingbeat, glide: 0.55, fold: this.tuck, legsUp: this.takeoff ? Math.min(1, this.takeoff.elapsed * 2) : 1 });
      mesh.updateMatrixWorld(true);
    }
  };
}

function surface(x, z) {
  return Math.max(groundHeight(x, z), waterLevel(x, z) ?? -Infinity);
}

function inFlightArea(x, z) {
  return x >= TOWN_BOUNDS.minX && x <= TOWN_BOUNDS.maxX &&
    z >= TOWN_BOUNDS.minZ && z <= Math.max(TOWN_BOUNDS.maxZ, 6300);
}

function clearAt(cm, x, y, z, heading) {
  if (!inFlightArea(x, z)) return false;
  const dx = Math.cos(heading) * 0.95;
  const dz = -Math.sin(heading) * 0.95;
  for (const side of WING_SAMPLES) {
    const px = x + side * dx, pz = z + side * dz;
    if (y < surface(px, pz) + 1.2 || cm.eagleBlockedAt(px, y, pz)) return false;
  }
  return true;
}

export function eagleSpawn(cm, x, z, heading, altitude, launchFrom) {
  if (![x, z, heading].every(Number.isFinite) || !inFlightArea(x, z)) return null;
  const ground = surface(x, z);
  const y = Math.min(ground + CEILING, Math.max(ground + 3, altitude ?? ground + 24));
  if (Number.isFinite(launchFrom)) {
    const startY = Math.min(y, Math.max(ground + 1.5, launchFrom + 1.5));
    for (let h = startY; h < y; h += 0.25) {
      if (!clearAt(cm, x, h, z, heading)) return null;
    }
    if (!clearAt(cm, x, y, z, heading)) return null;
    return { x, y: startY, z, heading, takeoff: { startY, targetY: y, elapsed: 0 } };
  }
  if (clearAt(cm, x, y, z, heading)) return { x, y, z, heading };
  for (let h = y + 3; h <= ground + CEILING; h += 3) {
    if (clearAt(cm, x, h, z, heading)) return { x, y: h, z, heading };
  }
  return null;
}

export function placeEagle(eagle, pose, speed = MIN_SPEED, verticalSpeed = 0) {
  eagle.position.set(pose.x, pose.y, pose.z);
  eagle.takeoff = pose.takeoff ?? null;
  eagle.heading = pose.heading;
  eagle.speed = clamp(speed, MIN_SPEED, MAX_SPEED);
  eagle.groundSpeed = eagle.takeoff ? 0 : eagle.speed;
  eagle.windX = eagle.windZ = 0;
  eagle.verticalSpeed = clamp(verticalSpeed, -11, 9);
  eagle.bank = 0;
  eagle.thermalLift = 0;
  eagle.thermalName = null;
  eagle.phase = 0;
  eagle.wingbeat = eagle.takeoff ? 0.9 : 0;
  eagle.tuck = 0;
  eagle.pose();
}

export function updateEagle(eagle, cm, dt) {
  if (!(dt > 0)) return;
  dt = Math.min(dt, 0.1);
  if (eagle.takeoff) {
    const launch = eagle.takeoff;
    const { x, y, z } = eagle.position;
    const previous = launch.elapsed / TAKEOFF_TIME;
    launch.elapsed = Math.min(TAKEOFF_TIME, launch.elapsed + dt);
    const t = launch.elapsed / TAKEOFF_TIME;
    const nextY = MathUtils.lerp(launch.startY, launch.targetY, t * t * (3 - 2 * t));
    // Accelerate into the first glide over the opening wing strokes. In a confined launch
    // the bird can still gain height where a forward stroke would carry a wing into a wall.
    const travel = 0.5 * MIN_SPEED * TAKEOFF_TIME * (t * t - previous * previous);
    const dx = Math.sin(eagle.heading) * travel, dz = Math.cos(eagle.heading) * travel;
    const steps = Math.max(1, Math.ceil(Math.hypot(nextY - y, travel) / 0.25));
    for (let i = 1; i <= steps; i++) {
      const p = eagle.position, h = MathUtils.lerp(y, nextY, i / steps);
      if (clearAt(cm, p.x + dx / steps, h, p.z + dz / steps, eagle.heading)) {
        p.set(p.x + dx / steps, h, p.z + dz / steps);
      } else if (clearAt(cm, p.x, h, p.z, eagle.heading)) {
        p.y = h;
      } else {
        eagle.takeoff = null;
        break;
      }
    }
    eagle.verticalSpeed = (eagle.position.y - y) / dt;
    eagle.groundSpeed = Math.hypot(eagle.position.x - x, eagle.position.z - z) / dt;
    eagle.phase = (eagle.phase + dt * 2.7) % 1;
    if (t === 1) eagle.takeoff = null;
    eagle.pose();
    return;
  }

  thermalAt(eagle, dt);
  const keys = cm.keys;
  const turn = Number(keys.left) - Number(keys.right);
  const lift = Number(keys.up) - Math.max(Number(keys.down), Number(keys.boost));
  const flap = Number(keys.forward);
  const slow = Number(keys.backward);
  // Wind changes the track over the ground. Turning, wing loading and glide speed depend on
  // movement through the air. Ease into a new wind reading and shelter the bird near the surface.
  const { position } = eagle;
  const height = Math.max(1, position.y - surface(position.x, position.z));
  const windScale = Math.min(1.35, Math.pow(height / 10, 0.2));
  eagle.windX = damp(eagle.windX, (cm.flightWind?.x ?? 0) * windScale, 0.8, dt);
  eagle.windZ = damp(eagle.windZ, (cm.flightWind?.z ?? 0) * windScale, 0.8, dt);
  const maxGroundSpeed = MAX_SPEED + Math.hypot(eagle.windX, eagle.windZ);
  const steps = Math.ceil(dt * maxGroundSpeed / 0.45);
  const step = dt / steps;
  const startX = position.x, startZ = position.z;
  for (let i = 0; i < steps; i++) {
    // Banking sets the turn rate. At higher speed the same bank makes a wider turn.
    eagle.bank = damp(eagle.bank, turn * 0.88, 6, step);
    const heading = eagle.heading + Math.tan(eagle.bank) * 9.81 / eagle.speed * step;
    const settledSpeed = 15 + flap * 12 - slow * 6;
    const acceleration = (settledSpeed - eagle.speed) * 0.75 - (eagle.verticalSpeed - eagle.thermalLift) * 0.72;
    const speed = clamp(eagle.speed + acceleration * step, MIN_SPEED, MAX_SPEED);
    const climb = lift * (lift > 0 ? 7.5 : 10) + flap * 1.5;
    // Induced drag rises in a tight turn and at low airspeed. Profile drag rises in a fast glide.
    const loadFactor = 1 / Math.cos(eagle.bank);
    const speedRatio = speed / 15;
    const sink = 0.5 * loadFactor * loadFactor / speedRatio + 0.25 * speedRatio ** 3;
    const dx = (Math.sin(heading) * speed + eagle.windX) * step;
    const dz = (Math.cos(heading) * speed + eagle.windZ) * step;
    const x = position.x + dx, z = position.z + dz;
    const ceiling = surface(x, z) + CEILING;
    const aheadX = x + dx / step * 0.45;
    const aheadZ = z + dz / step * 0.45;
    const clearance = lift >= 0 && inFlightArea(aheadX, aheadZ)
      ? clamp((surface(aheadX, aheadZ) + 2.2 - position.y) * 2.5, 0, 4)
      : 0;
    const vy = damp(eagle.verticalSpeed, climb - sink + clearance + eagle.thermalLift, 2.8, step);
    const y = Math.min(position.y + vy * step, ceiling);
    eagle.heading = heading;

    if (Math.abs(y - position.y) <= 13 * step && clearAt(cm, x, y, z, heading)) {
      eagle.verticalSpeed = (y - position.y) / step;
      position.set(x, y, z);
      eagle.speed = speed;
      continue;
    }

    // Preserve forward motion at the end of a dive if there's room to level off.
    if (vy < 0 && position.y <= ceiling && clearAt(cm, x, position.y, z, heading)) {
      position.x = x;
      position.z = z;
      eagle.verticalSpeed = 0;
      eagle.speed = speed;
      continue;
    }

    // A wall or map edge blocks forward motion. Stay at the last clear position while turning.
    const ceilingHere = surface(position.x, position.z) + CEILING;
    const recovery = y < position.y - 13 * step ? -3 : Math.max(0, vy);
    const escapeY = Math.min(ceilingHere, position.y + step * recovery);
    if (clearAt(cm, position.x, escapeY, position.z, heading)) position.y = escapeY;
    eagle.verticalSpeed = 0;
    eagle.speed = damp(eagle.speed, MIN_SPEED, 8, step);
  }

  eagle.groundSpeed = Math.hypot(position.x - startX, position.z - startZ) / dt;
  const beat = Math.max(flap, Math.max(0, lift) * 0.65);
  eagle.wingbeat = damp(eagle.wingbeat, beat, 5, dt);
  eagle.tuck = damp(eagle.tuck, Math.max(0, -lift) * 0.42 * (1 - flap), 5, dt);
  eagle.phase = (eagle.phase + dt * (1.3 + eagle.wingbeat * 1.15)) % 1;
  eagle.pose();
}
