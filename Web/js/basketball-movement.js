// Free court steering: W/S controls speed; A/D turns, with short input ramps.
// Integrating the exponential turn ramp keeps steering consistent across frame rates.
export function basketballMovement(player, keys, dt, maxSpeed) {
  dt = Math.max(0, Math.min(0.1, dt));
  const forward = (Number(keys.forward) || 0) - (Number(keys.backward) || 0);
  const steering = (Number(keys.left) || 0) - (Number(keys.right) || 0);
  const targetSpeed = maxSpeed * forward * (forward < 0 ? 0.7 : 1);
  const targetTurn = steering * (Math.abs(player.speed || 0) > 0.5 ? 3.8 : 4.6);
  const previousTurn = player.basketballTurnVelocity || 0;
  const turnTime = steering ? 0.075 : 0.045;
  const turnDecay = Math.exp(-dt / turnTime);
  player.heading += targetTurn * dt + (previousTurn - targetTurn) * turnTime * (1 - turnDecay);
  player.basketballTurnVelocity = targetTurn + (previousTurn - targetTurn) * turnDecay;
  const reversing = targetSpeed * (player.speed || 0) < 0;
  const speedTime = !forward || maxSpeed === 0 ? 0.085 : reversing ? 0.1 : 0.15;
  player.speed = targetSpeed + ((player.speed || 0) - targetSpeed) * Math.exp(-dt / speedTime);
  if (Math.abs(player.speed) < 0.015 && targetSpeed === 0) player.speed = 0;
}
