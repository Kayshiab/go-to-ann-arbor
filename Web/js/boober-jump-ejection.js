function booberJumpEjection(boober, { back = 2.55, sideOffset = 1.15, sideImpulse = 2.6 } = {}) {
  const seat = boober?.booberSeatPose;
  if (!seat || ![seat.cartX, seat.cartZ, seat.yaw, back, sideOffset, sideImpulse].every(Number.isFinite)) return null;
  const sn = Math.sin(seat.yaw), cs = Math.cos(seat.yaw);
  const sideX = cs, sideZ = -sn;
  const x = seat.cartX + sideX * sideOffset, z = seat.cartZ + sideZ * sideOffset;
  const speed = Number.isFinite(boober.speed) ? boober.speed : 0;
  const vx = sn * speed + (boober.vx || 0);
  const vz = cs * speed + (boober.vz || 0);
  const yawRate = (boober.yawRate || 0) + (boober.yawVel || 0);
  const cartVx = vx - cs * back * yawRate;
  const cartVz = vz + sn * back * yawRate;
  const inheritedSpeed = Math.hypot(cartVx, cartVz);
  return {
    x, z, heading: seat.yaw,
    vx: cartVx * 0.88 + sideX * sideImpulse,
    vy: 2.1 + inheritedSpeed * 0.05,
    vz: cartVz * 0.88 + sideZ * sideImpulse,
    speed: inheritedSpeed,
    tip: 0.8 + inheritedSpeed * 0.06
  };
}

export { booberJumpEjection };
