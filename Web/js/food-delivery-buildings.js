import { polygonContains } from './building-collision.js';

// Use the same footprints as collision, including rotated buildings and courtyards.
export function deliveryBuildingTargets(colliders, groundHeight) {
  return colliders.filter((c) => (c.polygon || c.wall) && Number.isFinite(c.maxY)).map((c) => {
    let polygon = c.polygon;
    if (!polygon) {
      const b = c.obb;
      const outer = b ? [[-b.hx, -b.hz], [b.hx, -b.hz], [b.hx, b.hz], [-b.hx, b.hz]].map(([x, z]) =>
        ({ x: b.cx + x * b.cs + z * b.sn, z: b.cz - x * b.sn + z * b.cs }))
        : [{ x: c.minX, z: c.minZ }, { x: c.maxX, z: c.minZ },
          { x: c.maxX, z: c.maxZ }, { x: c.minX, z: c.maxZ }];
      polygon = { outer, holes: [] };
    }
    const bottom = c.minY ?? groundHeight((c.minX + c.maxX) / 2, (c.minZ + c.maxZ) / 2);
    return { polygon: { outer: polygon.outer, holes: polygon.holes || [] }, bottom, top: c.maxY,
      minX: c.minX, maxX: c.maxX, minZ: c.minZ, maxZ: c.maxZ };
  }).filter((b) => b.top > b.bottom && b.polygon.outer.length >= 3
    && b.polygon.outer.every((p) => Number.isFinite(p.x) && Number.isFinite(p.z)));
}

function edgeDistanceSquared(p, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return (p.x - a.x - t * dx) ** 2 + (p.z - a.z - t * dz) ** 2;
}

export function deliveryBuildingDistance(building, position) {
  if (polygonContains(building.polygon, position.x, position.z)) return 0;
  let nearest = Infinity;
  for (const ring of [building.polygon.outer, ...building.polygon.holes]) {
    for (let i = 0; i < ring.length; i++) nearest = Math.min(nearest,
      edgeDistanceSquared(position, ring[i], ring[(i + 1) % ring.length]));
  }
  return Math.sqrt(nearest);
}

export function findDeliveryBuilding(buildings, stop, radius = 25) {
  let best = null, bestDistance = radius * radius;
  for (const b of buildings) {
    if (stop.x < b.minX - radius || stop.x > b.maxX + radius || stop.z < b.minZ - radius || stop.z > b.maxZ + radius) continue;
    // An address inside its building takes precedence over a neighbouring wall.
    if (polygonContains(b.polygon, stop.x, stop.z)) return b;
    for (const ring of [b.polygon.outer, ...b.polygon.holes]) {
      for (let i = 0; i < ring.length; i++) {
        const d = edgeDistanceSquared(stop, ring[i], ring[(i + 1) % ring.length]);
        if (d < bestDistance) { bestDistance = d; best = b; }
      }
    }
  }
  return best;
}

// Shop bays retain the building that actually owns each sign. Avoid guessing across adjacent storefronts.
export function deliveryShopBuildings(bays, groundHeight) {
  const result = new Map();
  for (const bay of bays) {
    if (!bay.own || !bay.polygon || result.has(bay.sign)) continue;
    const r = bay.record, ring = bay.polygon.outer;
    const ground = r.ground ?? groundHeight(r.cx, r.cz);
    const collider = { polygon: bay.polygon, minX: Math.min(...ring.map((p) => p.x)), maxX: Math.max(...ring.map((p) => p.x)),
      minZ: Math.min(...ring.map((p) => p.z)), maxZ: Math.max(...ring.map((p) => p.z)),
      minY: ground, maxY: ground + r.height + 0.22 };
    const building = deliveryBuildingTargets([collider], groundHeight)[0];
    if (building) result.set(bay.sign, building);
  }
  return result;
}
