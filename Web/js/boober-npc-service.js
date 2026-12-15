const NPC_PICKUP_RADIUS = 22;
const NPC_GROUP_RADIUS = 5.5;
const NPC_CART_CAPACITY = 8;

function selectBooberNpcGroup(peds, center, { pickupRadius = NPC_PICKUP_RADIUS, groupRadius = NPC_GROUP_RADIUS,
  capacity = NPC_CART_CAPACITY } = {}) {
  if (!Array.isArray(peds) || !Number.isFinite(center?.x) || !Number.isFinite(center?.z)
    || !Number.isFinite(pickupRadius) || pickupRadius < 0 || !Number.isFinite(groupRadius) || groupRadius < 0
    || !Number.isInteger(capacity) || capacity < 1) return [];
  const nearby = peds.filter((p) => p?.placed && !p.seat && !p.booberSeat && !p.ragdoll
    && !p.node && !p.conversation && (p.route?.edge || p.route?.chain)
    && Number.isFinite(p.x) && Number.isFinite(p.z)
    && Math.hypot(p.x - center.x, p.z - center.z) <= pickupRadius)
    .sort((a, b) => Math.hypot(a.x - center.x, a.z - center.z) - Math.hypot(b.x - center.x, b.z - center.z));
  let best = [];
  for (const seed of nearby) {
    const group = nearby.filter((p) => p.route?.block === seed.route?.block
      && Math.hypot(p.x - seed.x, p.z - seed.z) <= groupRadius).slice(0, capacity);
    if (group.length > best.length) best = group;
    if (best.length === capacity) break;
  }
  return best;
}

export { NPC_CART_CAPACITY, NPC_GROUP_RADIUS, NPC_PICKUP_RADIUS, selectBooberNpcGroup };
