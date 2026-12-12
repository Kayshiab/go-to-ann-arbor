// How far the Boober can travel before the cart enters a new obstacle or pushes further into existing contact.
function booberObstacleGap({
  x, z, yaw, speed = 0, off = 0, back = 2.55, halfWidth = 0.9, halfLength = 1.12,
  referenceGround = 0, groundAt = null, blocked, lookAhead = 70,
  escapeLateral = 0, escapeDistance = 6, allowInitialContactGlide = false
}) {
  if (![x, z, yaw, speed, off, back, halfWidth, halfLength, referenceGround, lookAhead].every(Number.isFinite)
    || ![escapeLateral, escapeDistance].every(Number.isFinite) || typeof blocked !== 'function') return Infinity;

  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const rightX = fz, rightZ = -fx;
  const startX = x - fx * back - rightX * off;
  const startZ = z - fz * back - rightZ * off;
  const baseY = groundAt ? groundAt(startX, startZ, referenceGround) : referenceGround;
  const look = Math.min(lookAhead, Math.max(16, speed * 2.5 + 5));
  const sampleAt = (distance) => {
    const t = allowInitialContactGlide ? Math.min(1, Math.max(0, distance / Math.max(escapeDistance, 0.1))) : 0;
    const lateral = escapeLateral * t;
    const yawOffset = allowInitialContactGlide ? Math.atan2(-lateral, Math.max(escapeDistance, 0.1)) * Math.sin(Math.PI * t) : 0;
    const cx = startX + fx * distance - rightX * lateral;
    const cz = startZ + fz * distance - rightZ * lateral;
    const y = groundAt ? groundAt(cx, cz, baseY) : baseY;
    const result = blocked({ x: cx, y, z: cz, yaw: yaw + yawOffset, halfWidth, halfLength, height: 1.6 });
    const contacts = Array.isArray(result) ? result : result ? [null] : [];
    return { x: cx, z: cz, contacts };
  };

  const initial = sampleAt(0);
  const initialContacts = new Map(initial.contacts.filter((hit) => hit?.collider).map((hit) => [hit.collider, hit]));
  const blockedAt = (distance) => {
    const sample = distance === 0 ? initial : sampleAt(distance);
    if (!sample.contacts.length) return false;
    if (!allowInitialContactGlide || !initialContacts.size) return true;
    const previous = sampleAt(Math.max(0, distance - 0.6));
    const dx = sample.x - previous.x, dz = sample.z - previous.z;
    return sample.contacts.some((hit) => {
      const contact = hit?.collider && initialContacts.get(hit.collider);
      if (!contact || !Number.isFinite(contact.nx) || !Number.isFinite(contact.nz)) return true;
      // Keep moving when the cart's current contact is tangent to the obstacle or separating from it. If the
      // predicted path pushes into it, or hits a different collider, preserve the normal braking response.
      return dx * contact.nx + dz * contact.nz < -0.01;
    });
  };

  for (let distance = 0; distance <= look; distance += 0.6) {
    if (!blockedAt(distance)) continue;
    let lo = Math.max(0, distance - 0.6), hi = distance;
    for (let i = 0; i < 4; i++) {
      const mid = (lo + hi) * 0.5;
      if (blockedAt(mid)) hi = mid;
      else lo = mid;
    }
    return hi - 0.45;
  }
  return Infinity;
}

export { booberObstacleGap };
