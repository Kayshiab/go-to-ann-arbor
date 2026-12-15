import { RIM_RADIUS } from './basketball-courts.js';
export const BALL_RADIUS = 0.12;
const G = 9.81, STEP = 1 / 240;
// Segment crossing avoids double scores and remains valid between rendered frames.
export function throughHoop(before, after, hoop) {
  if (!(before.y > hoop.y && after.y <= hoop.y)) return false;
  const t = (before.y - hoop.y) / (before.y - after.y);
  return Math.hypot(before.x + (after.x - before.x) * t - hoop.x,
    before.z + (after.z - before.z) * t - hoop.z) < RIM_RADIUS - BALL_RADIUS;
}
export function launchVelocity(from, target, error = 0) {
  const dx = target.x - from.x, dz = target.z - from.z, distance = Math.hypot(dx, dz);
  const time = Math.max(0.85, Math.min(2.3, 0.85 + distance * 0.065));
  // Error is a physical long/short miss. Perfect timing reaches the rim on the descending arc.
  const offset = error * Math.min(3.5, 0.65 + distance * 0.14);
  return { vx: (dx + dx / (distance || 1) * offset) / time,
    vy: (target.y - from.y + G * time * time / 2) / time,
    vz: (dz + dz / (distance || 1) * offset) / time };
}
function reflect(ball, nx, ny, nz, restitution) {
  const speed = ball.vx * nx + ball.vy * ny + ball.vz * nz;
  if (speed >= 0) return 0;
  const k = (1 + restitution) * speed;
  ball.vx -= k * nx; ball.vy -= k * ny; ball.vz -= k * nz;
  return -speed;
}
// At most 24 substeps per call. Carry ordinary frame deltas exactly; discard long suspension gaps.
export function stepBall(ball, dt, hoops, floor, onScore = () => {}, onBounce = () => {}) {
  let left = Math.min(0.1, Math.max(0, dt));
  while (left > 1e-8) {
    const h = Math.min(STEP, left); left -= h;
    const before = { x: ball.x, y: ball.y, z: ball.z };
    ball.x += ball.vx * h; ball.z += ball.vz * h;
    ball.y += ball.vy * h - G * h * h / 2; ball.vy -= G * h;
    for (const hoop of hoops) {
      const board = hoop.board, normal = (ball.x - board.x) * hoop.nx + (ball.z - board.z) * hoop.nz;
      const across = -(ball.x - board.x) * hoop.nz + (ball.z - board.z) * hoop.nx;
      if (Math.abs(normal) < BALL_RADIUS + 0.02 && Math.abs(across) < 0.915 + BALL_RADIUS && Math.abs(ball.y - board.y) < 0.535 + BALL_RADIUS) {
        const side = Math.sign((before.x - board.x) * hoop.nx + (before.z - board.z) * hoop.nz) || 1;
        const push = side * (BALL_RADIUS + 0.021) - normal;
        ball.x += hoop.nx * push; ball.z += hoop.nz * push;
        const speed = reflect(ball, hoop.nx * side, 0, hoop.nz * side, 0.72);
        if (speed > 1) onBounce(speed, 'board');
      }
      const dx = ball.x - hoop.x, dz = ball.z - hoop.z, d = Math.hypot(dx, dz);
      if (d > 1e-5) {
        const rx = hoop.x + dx / d * RIM_RADIUS, rz = hoop.z + dz / d * RIM_RADIUS;
        const nx = ball.x - rx, ny = ball.y - hoop.y, nz = ball.z - rz, n = Math.hypot(nx, ny, nz);
        const reach = BALL_RADIUS + 0.018;
        if (n > 1e-6 && n < reach) {
          const push = reach - n;
          ball.x += nx / n * push; ball.y += ny / n * push; ball.z += nz / n * push;
          const speed = reflect(ball, nx / n, ny / n, nz / n, 0.68);
          if (speed > 1) onBounce(speed, 'rim');
        }
      }
      if (!ball.resolved && throughHoop(before, ball, hoop)) {
        ball.resolved = true; onScore(hoop);
        ball.vx *= 0.65; ball.vz *= 0.65;
      }
    }
    const y = floor(ball.x, ball.z) + BALL_RADIUS;
    if (ball.y < y) {
      ball.y = y;
      const speed = reflect(ball, 0, 1, 0, Math.abs(ball.vy) > 0.8 ? 0.7 : 0);
      ball.vx *= 0.82; ball.vz *= 0.82;
      if (speed > 1) onBounce(speed, 'ground');
    }
    const drag = Math.exp(-h * (ball.y <= y + 0.01 ? 1.7 : 0));
    ball.vx *= drag; ball.vz *= drag;
  }
}
