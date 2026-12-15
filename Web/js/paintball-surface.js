import * as THREE from 'three/webgpu';
import { polygonContains } from './building-collision.js';

export const FOAM_RADIUS = 0.061;
const point = new THREE.Vector3();
const localRay = new THREE.Ray();
const motion = new THREE.Ray();
const bounds = new THREE.Box3();

function boxHit(ray, collider, bottom, top) {
  const { obb, minX, maxX, minZ, maxZ } = collider;
  const testRay = obb ? localRay : ray;
  if (obb) {
    const { cx, cz, hx, hz, cs, sn } = obb;
    const { x, y, z } = ray.origin;
    const d = ray.direction;
    localRay.origin.set((x - cx) * cs - (z - cz) * sn, y, (x - cx) * sn + (z - cz) * cs);
    localRay.direction.set(d.x * cs - d.z * sn, d.y, d.x * sn + d.z * cs);
    bounds.min.set(-hx - FOAM_RADIUS, bottom - FOAM_RADIUS, -hz - FOAM_RADIUS);
    bounds.max.set(hx + FOAM_RADIUS, top + FOAM_RADIUS, hz + FOAM_RADIUS);
  } else {
    bounds.min.set(minX - FOAM_RADIUS, bottom - FOAM_RADIUS, minZ - FOAM_RADIUS);
    bounds.max.set(maxX + FOAM_RADIUS, top + FOAM_RADIUS, maxZ + FOAM_RADIUS);
  }
  if (bounds.containsPoint(testRay.origin) || !testRay.intersectBox(bounds, point)) return null;
  const distance = point.distanceTo(testRay.origin);
  const normal = new THREE.Vector3();
  for (const axis of ['x', 'y', 'z']) {
    if (Math.abs(point[axis] - bounds.min[axis]) < 0.001) normal[axis] = -1;
    else if (Math.abs(point[axis] - bounds.max[axis]) < 0.001) normal[axis] = 1;
  }
  if (obb) {
    const { x, z } = normal;
    normal.x = x * obb.cs + z * obb.sn;
    normal.z = -x * obb.sn + z * obb.cs;
  }
  return { distance, normal: normal.normalize() };
}

function polygonHit(ray, polygon, bottom, top, limit) {
  const o = ray.origin;
  const d = ray.direction;
  let hit = null;
  for (const ring of [polygon.outer, ...polygon.holes]) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const dx = b.x - a.x, dz = b.z - a.z;
      const divisor = d.x * dz - d.z * dx;
      if (Math.abs(divisor) < 1e-7) continue;
      const x = a.x - o.x, z = a.z - o.z;
      const normal = new THREE.Vector3(dz, 0, -dx).normalize();
      if (normal.dot(d) > 0) normal.negate();
      const toward = -normal.dot(d);
      const distance = (x * dz - z * dx) / divisor - FOAM_RADIUS / toward;
      const edgeLength = Math.hypot(dx, dz);
      const along = ((o.x + d.x * distance - a.x) * dx + (o.z + d.z * distance - a.z) * dz) / edgeLength;
      const y = o.y + distance * d.y;
      if (distance < -0.002 || distance > limit || along < -FOAM_RADIUS || along > edgeLength + FOAM_RADIUS
          || y < bottom - FOAM_RADIUS || y > top + FOAM_RADIUS) continue;
      limit = Math.max(0, distance);
      hit = { distance: limit, normal };
    }
  }
  if (d.y < -1e-7) {
    const distance = (top + FOAM_RADIUS - o.y) / d.y;
    if (distance >= 0 && distance <= limit && polygonContains(polygon, o.x + d.x * distance, o.z + d.z * distance)) {
      hit = { distance, normal: new THREE.Vector3(0, 1, 0) };
    }
  }
  return hit;
}

// Sweep only this movement step. Neighboring scenery comes from the city's collider
// grid, and the ground query includes the height of sidewalks and raised paths.
export function sweepFoamBall(ray, distance, nearby, ground) {
  if (distance < 1e-6) return null;
  const midpoint = ray.at(distance / 2, new THREE.Vector3());
  const end = ray.at(distance, new THREE.Vector3());
  const minRayX = Math.min(ray.origin.x, end.x) - FOAM_RADIUS;
  const maxRayX = Math.max(ray.origin.x, end.x) + FOAM_RADIUS;
  const minRayZ = Math.min(ray.origin.z, end.z) - FOAM_RADIUS;
  const maxRayZ = Math.max(ray.origin.z, end.z) + FOAM_RADIUS;
  let hit = null;
  for (const collider of nearby(midpoint.x, midpoint.z, distance / 2 + FOAM_RADIUS)) {
    if (collider.disabled || collider.knock?.down || !Number.isFinite(collider.maxY)) continue;
    const { minX, minZ, maxX, maxZ } = collider;
    if (maxX < minRayX || minX > maxRayX || maxZ < minRayZ || minZ > maxRayZ) continue;
    const top = collider.maxY;
    const bottom = collider.minY ?? ground((minX + maxX) / 2, (minZ + maxZ) / 2, ray.origin.y) - 0.3;
    const limit = hit?.distance ?? distance;
    const candidate = collider.polygon
      ? polygonHit(ray, collider.polygon, bottom, top, limit)
      : boxHit(ray, collider, bottom, top);
    if (candidate && candidate.distance <= limit && candidate.normal.dot(ray.direction) < 0) hit = candidate;
  }

  const clearance = (t) => {
    ray.at(t, point);
    return point.y - FOAM_RADIUS - ground(point.x, point.z, point.y);
  };
  const limit = hit?.distance ?? distance;
  let last = 0;
  const step = 0.24;
  for (let t = Math.min(step, limit); last < limit; t = Math.min(t + step, limit)) {
    if (clearance(t) <= 0) {
      let a = last, b = t;
      for (let i = 0; i < 7; i++) {
        const middle = (a + b) / 2;
        if (clearance(middle) > 0) a = middle;
        else b = middle;
      }
      ray.at(b, point);
      const { x, y, z } = point;
      const dx = ground(x - 0.15, z, y) - ground(x + 0.15, z, y);
      const dz = ground(x, z - 0.15, y) - ground(x, z + 0.15, y);
      const normal = new THREE.Vector3(dx, 0.3, dz).normalize();
      if (normal.dot(ray.direction) < 0) hit = { distance: b, normal };
      break;
    }
    last = t;
  }
  return hit;
}

export function stepFoamBall(position, velocity, dt, nearby, ground) {
  const count = Math.max(1, Math.ceil(dt * 60));
  const step = dt / count;
  let bounced = false;
  let settled = false;
  let contacted = false;
  for (let i = 0; i < count; i++) {
    velocity.y -= 12.5 * step;
    const distance = velocity.length() * step;
    if (distance < 1e-6) continue;
    motion.origin.copy(position);
    motion.direction.copy(velocity).normalize();
    const contact = sweepFoamBall(motion, distance, nearby, ground);
    if (!contact) {
      position.addScaledVector(velocity, step);
      continue;
    }
    contacted = true;
    motion.at(contact.distance, position).addScaledVector(contact.normal, 0.004);
    const along = velocity.dot(contact.normal);
    velocity.addScaledVector(contact.normal, -1.46 * along).multiplyScalar(contact.normal.y > 0.55 ? 0.70 : 0.83);
    bounced ||= along < -1;
    if (contact.normal.y > 0.55 && velocity.lengthSq() < 0.65) {
      velocity.set(0, 0, 0);
      settled = true;
      break;
    }
  }
  return { bounced, settled, contacted };
}
