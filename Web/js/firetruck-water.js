import * as THREE from 'three/webgpu';
import { groundHeight } from './terrain.js';

const MAX_RANGE = 25;
const STREAM_RADIUS = 0.55;
const STREAM_SAMPLES = 20;
const NEAR_RADIUS = 0.2;
const FAR_RADIUS = 0.36;
const IMPACT_MIST_POOL = 96;
const MAX_DT = 1 / 20;
const RECOIL_ACCELERATION = 1.4;
const TARGET_COOLDOWN = 0.12;
const MAX_TARGETS_PER_FRAME = 64;
const clampDt = (dt) => Math.max(0, Math.min(MAX_DT, Number.isFinite(dt) ? dt : 0));

// First terrain crossing along the finite world-space stream. Exported for browser-side geometry checks.
function streamImpact(origin, direction, heightAt = groundHeight, maxRange = MAX_RANGE) {
  const length = Math.hypot(direction.x, direction.y, direction.z);
  if (!length) return { distance: 0, x: origin.x, y: origin.y, z: origin.z, ground: false };
  const dx = direction.x / length, dy = direction.y / length, dz = direction.z / length;
  let px = origin.x, py = origin.y, pz = origin.z, above = py - heightAt(px, pz);
  for (let i = 1; i <= STREAM_SAMPLES; i++) {
    const distance = maxRange * i / STREAM_SAMPLES, x = origin.x + dx * distance, y = origin.y + dy * distance, z = origin.z + dz * distance;
    const nextAbove = y - heightAt(x, z);
    if (nextAbove <= 0 && above >= 0) {
      const part = above / Math.max(1e-6, above - nextAbove), hitDistance = maxRange * ((i - 1 + part) / STREAM_SAMPLES);
      return { distance: hitDistance, x: px + (x - px) * part, y: py + (y - py) * part, z: pz + (z - pz) * part, ground: true };
    }
    px = x; py = y; pz = z; above = nextAbove;
  }
  return { distance: maxRange, x: origin.x + dx * maxRange, y: origin.y + dy * maxRange, z: origin.z + dz * maxRange, ground: false };
}

// The deck gun points along the truck's heading, but its stream is aimed down to the terrain at its design range.
// This keeps the visible cone continuous from nozzle to impact on level ground rather than ending in mid-air.
function aimAtGround(origin, direction, heightAt = groundHeight) {
  const horizontal = Math.hypot(direction.x, direction.z) || 1;
  const x = origin.x + direction.x / horizontal * MAX_RANGE, z = origin.z + direction.z / horizontal * MAX_RANGE;
  return new THREE.Vector3(x - origin.x, heightAt(x, z) - origin.y, z - origin.z).normalize();
}

// Returns the first point where a finite segment comes within `radius` of a
// target sphere. The registry uses conservative target radii, making this a
// stable capsule test without allocating Three.js raycast objects every frame.
function segmentCapsuleHit(origin, direction, length, target, radius = STREAM_RADIUS) {
  const dx = direction.x, dy = direction.y, dz = direction.z;
  const px = target.x - origin.x, py = target.y - origin.y, pz = target.z - origin.z;
  const along = Math.max(0, Math.min(length, px * dx + py * dy + pz * dz));
  const ox = px - dx * along, oy = py - dy * along, oz = pz - dz * along;
  const r = radius + (target.radius || 0.5);
  return ox * ox + oy * oy + oz * oz <= r * r ? along : -1;
}

function createFiretruckWater(scene, targets = null) {
  for (const old of scene.children.filter((child) => child.name === 'FiretruckWater')) scene.remove(old);
  const group = new THREE.Group(); group.name = 'FiretruckWater'; group.visible = false; scene.add(group);
  // A bright opaque centre is intentional: an open, translucent cylinder can
  // disappear when viewed down its axis from the chase camera. The wider skin
  // gives the jet volume while the centre guarantees a visible line from hose
  // to impact under every sky and road colour.
  const streamMaterial = new THREE.MeshStandardNodeMaterial({ color: 0x8ae4ff, emissive: 0x319bc4, roughness: 0.16,
    metalness: 0, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const coreMaterial = new THREE.MeshBasicNodeMaterial({ color: 0xe8fbff, side: THREE.DoubleSide, fog: false });
  // The water starts narrow at the nozzle and flares visibly toward the impact.
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(FAR_RADIUS, NEAR_RADIUS, 1, 16, 1, true).translate(0, 0.5, 0), streamMaterial);
  const streamCore = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.055, 1, 8, 1, false).translate(0, 0.5, 0), coreMaterial);
  stream.frustumCulled = streamCore.frustumCulled = false;
  stream.renderOrder = 4; streamCore.renderOrder = 5; group.add(stream, streamCore);
  const mistPositions = new Float32Array(IMPACT_MIST_POOL * 3), mistGeometry = new THREE.BufferGeometry();
  mistGeometry.setAttribute('position', new THREE.BufferAttribute(mistPositions, 3));
  const mistMaterial = new THREE.PointsMaterial({ color: 0xe6f6ff, size: 0.34, transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: true });
  const mist = new THREE.Points(mistGeometry, mistMaterial); mist.frustumCulled = false; group.add(mist);
  const axis = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), direction = new THREE.Vector3(), recoil = { x: 0, z: 0, acceleration: 0 };
  let clock = 0, nextKnockdownAt = -Infinity;
  const hitAt = new WeakMap();
  function update(dt, nozzlePose, active) {
    dt = clampDt(dt); clock += dt;
    if (!active || !nozzlePose?.origin || !nozzlePose?.direction) { group.visible = false; recoil.x = recoil.z = recoil.acceleration = 0; return recoil; }
    at.copy(nozzlePose.origin); direction.copy(aimAtGround(at, nozzlePose.direction));
    const horizontal = Math.hypot(nozzlePose.direction.x, nozzlePose.direction.z) || 1;
    const targetX = at.x + nozzlePose.direction.x / horizontal * MAX_RANGE, targetZ = at.z + nozzlePose.direction.z / horizontal * MAX_RANGE;
    const hit = streamImpact(at, direction, groundHeight, Math.hypot(MAX_RANGE, at.y - groundHeight(targetX, targetZ)));
    const length = Math.max(0.02, hit.distance);
    stream.position.copy(at); stream.quaternion.setFromUnitVectors(axis, direction); stream.scale.set(1, length, 1);
    streamCore.position.copy(at); streamCore.quaternion.copy(stream.quaternion); streamCore.scale.set(1, length, 1);
    group.visible = true; mistMaterial.opacity = hit.ground ? 0.7 : 0;
    if (hit.ground) for (let i = 0; i < IMPACT_MIST_POOL; i++) {
      const angle = i * 2.399963229728653 + clock * 4, radius = STREAM_RADIUS * (0.18 + (i % 12) / 12), o = i * 3;
      mistPositions[o] = hit.x + Math.cos(angle) * radius; mistPositions[o + 1] = hit.y + 0.05 + (i % 7) * 0.045; mistPositions[o + 2] = hit.z + Math.sin(angle) * radius;
    }
    mistGeometry.attributes.position.needsUpdate = true;
    // Target systems stay private behind a query/apply adapter. A short
    // cooldown prevents a held stream from repeatedly launching one body.
    if (targets?.query) {
      const candidates = targets.query(at, direction, hit.distance, STREAM_RADIUS) || [];
      let tested = 0;
      for (const candidate of candidates) {
        if (tested++ >= MAX_TARGETS_PER_FRAME) break;
        if (!candidate?.target || typeof candidate.applyWaterForce !== 'function') continue;
        // A tree field is instanced by cells. Letting a broad stream topple a
        // whole stand in one frame makes every affected cell rebuild at once.
        // Cars and people still receive force independently; destructive props
        // are paced to one newly affected object every short interval.
        if (candidate.impactClass === 'knockdown' && clock < nextKnockdownAt) continue;
        const distance = segmentCapsuleHit(at, direction, hit.distance, candidate, STREAM_RADIUS);
        if (distance < 0 || clock - (hitAt.get(candidate.target) ?? -Infinity) < TARGET_COOLDOWN) continue;
        const falloff = 1 - 0.25 * distance / Math.max(1, hit.distance);
        const affected = candidate.applyWaterForce({ direction, distance, impulse: (candidate.impulse ?? 8) * falloff, exposure: 0.9 * falloff });
        if (affected && candidate.impactClass === 'knockdown') nextKnockdownAt = clock + 0.35;
        hitAt.set(candidate.target, clock);
      }
    }
    const horizontalDirection = Math.hypot(direction.x, direction.z); recoil.acceleration = RECOIL_ACCELERATION;
    recoil.x = horizontalDirection ? -direction.x / horizontalDirection * recoil.acceleration : 0; recoil.z = horizontalDirection ? -direction.z / horizontalDirection * recoil.acceleration : 0;
    return recoil;
  }
  function reset() { group.visible = false; recoil.x = recoil.z = recoil.acceleration = 0; }
  function dispose() { reset(); group.removeFromParent(); stream.geometry.dispose(); streamMaterial.dispose(); streamCore.geometry.dispose(); coreMaterial.dispose(); mistGeometry.dispose(); mistMaterial.dispose(); }
  return { update, reset, dispose, group };
}

export { MAX_RANGE, STREAM_RADIUS, STREAM_SAMPLES, MAX_DT, RECOIL_ACCELERATION, streamImpact, aimAtGround, segmentCapsuleHit, createFiretruckWater };
