import { QUALITY_CHOOSABLE } from './device-tier.js';
import { GEO } from './city-geodata.js';
import { GOLF_COURSES } from './golf-courses.js';
import { GOLF_HOLES } from './golf-holes.js';

const requested = new URLSearchParams(globalThis.location?.search).get('waterGraphics');
export const waterGraphicsMode = !QUALITY_CHOOSABLE || requested === '0' ? 'off' : requested === 'golf' ? 'golf' : 'all';
let bodies;

function bounds(ring) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < ring.length; i += 2) {
    minX = Math.min(minX, ring[i]);
    maxX = Math.max(maxX, ring[i]);
    minZ = Math.min(minZ, ring[i + 1]);
    maxZ = Math.max(maxZ, ring[i + 1]);
  }
  return { minX, maxX, minZ, maxZ };
}

function nearBounds(b, x, z, reach) {
  return x >= b.minX - reach && x <= b.maxX + reach && z >= b.minZ - reach && z <= b.maxZ + reach;
}

function nearRing(ring, x, z, reach) {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const ax = ring[j], az = ring[j + 1], dx = ring[i] - ax, dz = ring[i + 1] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    if ((x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2 <= reach * reach) return true;
    if ((az > z) !== (ring[i + 1] > z) && x < ax + dx * (z - az) / dz) inside = !inside;
  }
  return inside;
}

function nearGolf(body, lines) {
  return lines.some(({ line, minX, maxX, minZ, maxZ }) => {
    if (maxX < body.minX - 75 || minX > body.maxX + 75 ||
        maxZ < body.minZ - 75 || minZ > body.maxZ + 75) return false;
    for (let i = 2; i < line.length; i += 2) {
      const dx = line[i] - line[i - 2], dz = line[i + 1] - line[i - 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 3));
      for (let j = 0; j <= steps; j++) {
        const x = line[i - 2] + dx * j / steps, z = line[i - 1] + dz * j / steps;
        if (nearBounds(body, x, z, 75) && nearRing(body.rim, x, z, 75)) return true;
      }
    }
    return false;
  });
}

export function waterBodies() {
  if (bodies) return bodies;
  const lines = [...GOLF_HOLES, ...GOLF_COURSES.flatMap(c => c.holes)]
    .map(({ line }) => ({ line, ...bounds(line) }));
  bodies = (GEO.water || []).map(([rim]) => {
    const body = { rim, ...bounds(rim) };
    // Long connected channel polygons keep the existing river wave profile.
    body.sheltered = Number(Math.max(body.maxX - body.minX, body.maxZ - body.minZ) < 650);
    body.golf = nearGolf(body, lines);
    return body;
  });
  return bodies;
}

export function nearReflectiveWater(x, z, reach, golfOnly) {
  return waterBodies().some(body => (!golfOnly || body.golf) &&
    nearBounds(body, x, z, reach) && nearRing(body.rim, x, z, reach));
}
