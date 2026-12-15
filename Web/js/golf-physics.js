// Shared ball flight and surface physics for live golf, preview, and offline calibration.
const SHOT_STEP = 1 / 240;
const BALL_R = 0.0214, CUP_R = 0.108;
const GOLF_TURF_LIFT = 0.205;
const FLIGHT_START_LIFT = 0.01;
const GREEN_SPEED = { Slow: 8, Standard: 10, Fast: 12 };

// how a ball takes each surface: bounce, how much of a club's fairway run it gets on landing there, and how hard it
// slows rolling (m/s²): the greens about 10 on the Stimpmeter (a ball let go at 1.83 m/s rolls 3 m), the fairways
// and tees about 6, the rough far slower
const SURFACE = {
  green: { bounce: 0.15, run: 0.7, roll: 0.55, name: 'the green' },
  fairway: { bounce: 0.38, run: 1, roll: 0.9, name: 'the fairway' },
  tee: { bounce: 0.3, run: 1, roll: 1.0, name: 'the tee' },
  rough: { bounce: 0.1, run: 0.13, roll: 4.6, name: 'the rough' },
  bunker: { bounce: 0, run: 0, roll: 99, name: 'a bunker' }
};

function rollResistance(lie, greenSpeed, grain = 0) {
  return SURFACE[lie].roll * (lie === 'green' ? (10 / GREEN_SPEED[greenSpeed]) * (1 - 0.075 * grain) : 1);
}

const slope = (turf, x, z) => [(turf(x + 0.25, z) - turf(x - 0.25, z)) * 2,
  (turf(x, z + 0.25) - turf(x, z - 0.25)) * 2];

// --- the ball in the air -------------------------------------------------------------------------------------------
// A golf ball (45.9 g, 42.7 mm): drag and the lift of its backspin from the air going by it (Smits & Smith's fit for a
// dimpled ball: CD = 0.24 + 0.18 S, CL = 0.54 S^0.4, S the spin's speed at its surface over the air's), and gravity
const AIR_K = 0.5 * 1.2 * Math.PI * 0.02135 ** 2 / 0.04593; // ½ρA/m, per metre
const SPIN_DECAY = 25; // s: the spin's time to fall to a third
const _acc = { x: 0, y: 0, z: 0 };
// the acceleration of a ball going (vx, vy, vz) with backspin w (rad/s) in a wind (wx, wz)
function airAccel(vx, vy, vz, w, wx, wz, curve = 0) {
  const rx = vx - wx, rz = vz - wz, v = Math.hypot(rx, vy, rz) || 1e-6, h = Math.hypot(rx, rz);
  const S = Math.min(0.4, BALL_R * w / v), cd = 0.24 + 0.18 * S, cl = S > 0 ? 0.54 * S ** 0.4 : 0;
  const drag = AIR_K * cd * v, lift = AIR_K * cl * v * v;
  _acc.x = -drag * rx; _acc.y = -drag * vy - 9.8; _acc.z = -drag * rz;
  // backspin lifts square to the way it goes, up and back in the plane it travels in
  if (h > 1e-4) { const k = lift / (v * h); _acc.x -= k * rx * vy; _acc.y += k * h * h; _acc.z -= k * rz * vy; }
  _acc.x -= curve * rz * 0.075;
  _acc.z += curve * rx * 0.075;
  return _acc;
}
// How far along the ground a ball struck at speed v (launch angle th, spin w) carries in still air before it comes down
// to dh above where it was hit
function carryOf(v, th, w, dh) {
  let x = 0, y = 0, vx = v * Math.cos(th), vy = v * Math.sin(th);
  const dt = 1 / 120;
  for (let t = 0; t < 14; t += dt) {
    const a = airAccel(vx, vy, 0, w, 0, 0);
    vx += a.x * dt; vy += a.y * dt;
    const px = x, py = y;
    x += vx * dt; y += vy * dt;
    w *= 1 - dt / SPIN_DECAY;
    if (vy < 0 && y <= dh) return px + (x - px) * (py - dh) / Math.max(1e-6, py - y);
  }
  return x;
}
// the speed a club sends the ball at to come down d along the ground, dh above (still air)
function launchSpeed(d, th, w, dh) {
  let lo = 1, hi = 110;
  for (let i = 0; i < 28; i++) { const m = (lo + hi) / 2; if (carryOf(m, th, w, dh) < d) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

// The world supplies course queries. The shot context supplies the wind, cup,
// and optional live-game effects. The ball and shot progress are updated in place.
// Signed rollout distance on a level green. Contact speed uses the local rolling resistance.
export function greenApproachRun(shot, descent) {
  const base = (shot.greenRun ?? (shot.shotRun || Math.max(1, 5 - (shot.ball?.spin || 0) / 300))) * (1 - 0.25 * Math.min(1, descent));
  const lie = shot.lie === 'rough' || shot.lie === 'bunker' ? 1.55 : 1;
  const spin = shot.spinAmount || 0;
  if (spin >= 1 && shot.lie === 'fairway' && shot.wedge) return -2.75;
  return base * lie * (1 - 0.8 * spin);
}

function stepBall(o, dt, { turf, greenAt, surfaceAt, inWater }, { wind, pin, greenSpeed, collideTrees, onGroundContact }) {
  const b = o.ball;
  const steps = Math.ceil(dt / SHOT_STEP);
  const step = dt / steps;
  o.hangTime += dt;
  for (let s = 0; s < steps; s++) {
    if (!o.rolling) {
      const a = airAccel(b.vx, b.vy, b.vz, b.spin || 0, wind.x, wind.z, o.landed ? 0 : b.curve);
      b.vx += a.x * step; b.vy += a.y * step; b.vz += a.z * step;
      b.spin = (b.spin || 0) * (1 - step / SPIN_DECAY);
      b.x += b.vx * step; b.y += b.vy * step; b.z += b.vz * step;
      collideTrees?.(b, step);
      const g = turf(b.x, b.z) + BALL_R;
      if (b.y > g) continue;
      b.y = g;
      if (!o.landed) o.carryPoint = [b.x, b.y, b.z];
      if (inWater(b.x, b.z)) return 'water';
      const green = greenAt(b.x, b.z);
      const lie = surfaceAt(b.x, b.z, Boolean(green)), surf = SURFACE[lie];
      if (onGroundContact && !o.groundContact) {
        o.groundContact = true;
        if (lie !== 'bunker' && b.vy <= -2.5) onGroundContact(b.x, b.z, lie);
      }
      // straight in the cup on the fly, or close enough to drop off the bounce
      if (pin && Math.hypot(b.x - pin[0], b.z - pin[1]) < CUP_R + 0.03 && Math.hypot(b.vx, b.vz) < 9) return 'holed';
      // backspin takes some of the hop out of a landing (a wedge sits down where a driver bounds on)
      const descent = -b.vy / Math.max(1, Math.hypot(b.vx, b.vz));
      b.vy = -b.vy * surf.bounce * (o.landed ? 1 : 1 - Math.min(0.5, (b.spin || 0) / 2000));
      // (a ball dropping out of a tree, its run long gone, only bounces and stops)
      if (o.treeHit) { b.vx *= 0.5; b.vz *= 0.5; }
      if (!o.landed) {
        // the first landing takes most of the speed off, as a real ball's spin and the drag it has slowed by do: what's
        // left carries it the club's run for this surface (less for a shorter swing), the hop and the roll together
        o.landed = true;
        const run = green ? greenApproachRun(o, descent) : o.shotRun * surf.run;
        const sp = Math.hypot(b.vx, b.vz) || 1;
        const grain = green ? (b.vx * green.grainX + b.vz * green.grainZ) / sp : 0;
        let hop = 0, a = rollResistance(lie, greenSpeed, grain);
        for (let up = b.vy; up >= 1.2; up *= surf.bounce) hop += 2 * up / 9.8; // the time in the air, every hop
        const v = Math.sign(run) * a * (Math.sqrt(hop * hop + 2 * Math.abs(run) / a) - hop);
        b.vx *= v / sp; b.vz *= v / sp;
      }
      if (b.vy < 1.2) { b.vy = 0; o.rolling = true; }
    } else {
      const sp = Math.hypot(b.vx, b.vz);
      const green = greenAt(b.x, b.z);
      const grain = green && sp > 0 ? (b.vx * green.grainX + b.vz * green.grainZ) / sp : 0;
      const resistance = rollResistance(surfaceAt(b.x, b.z, Boolean(green)), greenSpeed, grain);
      // down the slope (a rolling ball takes 5/7 of it), and slowed by the grass
      const [gx, gz] = slope(turf, b.x, b.z);
      b.vx -= 7 * gx * step; b.vz -= 7 * gz * step;
      if (green && sp) {
        const downhill = Math.max(0, -(gx * b.vx + gz * b.vz) / sp);
        b.vx -= 2 * downhill * b.vx / sp * step;
        b.vz -= 2 * downhill * b.vz / sp * step;
      }
      const slow = resistance * step;
      const sp2 = Math.hypot(b.vx, b.vz);
      if (sp2 <= slow) { b.vx = b.vz = 0; } else { b.vx *= 1 - slow / sp2; b.vz *= 1 - slow / sp2; }
      b.x += b.vx * step; b.z += b.vz * step;
      b.y = turf(b.x, b.z) + BALL_R;
      collideTrees?.(b, step);
      o.rolled += sp * step;
      const toCup = pin ? Math.hypot(b.x - pin[0], b.z - pin[1]) : Infinity;
      // in: over the cup slowly enough to drop (a real one lips out above about 1.3 m/s, less off-centre)
      if (toCup < CUP_R && sp < 1.4 * Math.sqrt(1 - (toCup / CUP_R) ** 2 * 0.6)) return 'holed';
      if (inWater(b.x, b.z)) return 'water';
      // at rest: still, and not on a slope steep enough to move it
      // (still where the grass holds it against the slope: on a green up to about 8%, the fairway about 13%)
      if (Math.hypot(b.vx, b.vz) < 0.04 && Math.hypot(gx, gz) * 7 < resistance) return 'rest';
      if (o.hangTime > 25) return 'rest';
    }
  }
}
export { airAccel, SPIN_DECAY, GOLF_TURF_LIFT, BALL_R, CUP_R, FLIGHT_START_LIFT, GREEN_SPEED, SHOT_STEP, SURFACE, launchSpeed, rollResistance, slope, stepBall };
