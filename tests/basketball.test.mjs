import test from 'node:test';
import assert from 'node:assert/strict';
import { basketballCourts, basketballLayout, containsCourt, hoopLayout } from '../Web/js/basketball-courts.js';
import { BALL_RADIUS, launchVelocity, stepBall, throughHoop } from '../Web/js/basketball-physics.js';
const court = basketballCourts({ courts: [1, 100, 200, Math.PI / 2, 28, 15] }, () => 8)[0];
const hoop = { x: 0, y: 3.27, z: 0, board: { x: 0.3786, y: 3.655, z: 0 }, nx: 1, nz: 0 };
test('rotated bounds use court coordinates and exit margin', () => {
  assert.ok(containsCourt(court, 100, 213));
  assert.ok(!containsCourt(court, 109, 200));
  assert.ok(containsCourt(court, 109, 200, 1.5));
});
test('full and half courts share exact rendered hoop placement', () => {
  assert.equal(court.hoops.length, 2);
  const layout = basketballLayout(28, 15), h = hoopLayout(layout.halfLength, 1);
  assert.ok(Math.abs(court.hoops[1].z - (200 + h.rim)) < 1e-9);
  assert.equal(court.hoops[1].y, 11.27);
  assert.equal(basketballCourts({ courts: [1, 0, 0, 0, 14, 15] })[0].hoops.length, 1);
  assert.equal(basketballCourts({ courts: [0, 0, 0, 0, 28, 15, 1, NaN, 0, 0, 28, 15] }).length, 0);
});
test('only a downward crossing with whole-ball clearance scores', () => {
  assert.ok(throughHoop({ x: 0, y: 4, z: 0 }, { x: 0, y: 3, z: 0 }, hoop));
  assert.ok(!throughHoop({ x: 0, y: 3, z: 0 }, { x: 0, y: 4, z: 0 }, hoop));
  assert.ok(!throughHoop({ x: 0.15, y: 4, z: 0 }, { x: 0.15, y: 3, z: 0 }, hoop));
});
function simulate(frame, error = 0) {
  const from = { x: -6, y: 1.96, z: 0 }, ball = { ...from, ...launchVelocity(from, hoop, error), resolved: false };
  let makes = 0, bounces = 0;
  for (let time = 0; time < 2.5 - 1e-8; time += frame) stepBall(ball, Math.min(frame, 2.5 - time), [hoop], () => 0.24, () => makes++, () => bounces++);
  return { ball, makes, bounces };
}
test('a well-timed shot makes the basket once at 60 and 15 FPS', () => {
  const fast = simulate(1 / 60), slow = simulate(1 / 15);
  assert.equal(fast.makes, 1); assert.equal(slow.makes, 1);
  assert.ok(Math.abs(fast.ball.y - slow.ball.y) < 0.04);
});
test('bad timing produces a physical miss', () => { assert.equal(simulate(1 / 60, 1.8).makes, 0); });
test('fast ball rebounds from board and floor without tunneling', () => {
  const ball = { x: -0.3, y: hoop.board.y, z: 0, vx: 25, vy: 0, vz: 0, resolved: true };
  let board = false;
  stepBall(ball, 1 / 15, [hoop], () => 0.24, () => {}, (_, kind) => { if (kind === 'board') board = true; });
  assert.ok(board); assert.ok(ball.vx < 0);
  const drop = { x: -4, y: 0.8, z: 0, vx: 0, vy: -20, vz: 0, resolved: true };
  stepBall(drop, 0.1, [], () => 0.24);
  assert.ok(drop.y >= 0.24 + BALL_RADIUS); assert.ok(drop.vy > 0);
});
test('a rim collision deflects an edge hit', () => {
  const ball = { x: 0.22, y: 3.6, z: 0, vx: 0, vy: -8, vz: 0, resolved: false };
  let scored = false, rim = false;
  stepBall(ball, 0.1, [hoop], () => 0, () => { scored = true; }, (_, kind) => { rim ||= kind === 'rim'; });
  assert.ok(rim); assert.equal(scored, false); assert.ok(ball.vy > 0);
});

// Animation invariants: moves must gather continuously and include grounded body/footwork.
const { basketballPose, MOVE_DURATION, moveEnvelope } = await import('../Web/js/basketball-poses.js');
test('stationary dribble is visible beside the body and reaches a low bounce', () => {
  const state = { hand: -1, phase: 'holding', follow: 0 };
  const heights = [];
  for (let t = 0; t < 0.65; t += 1 / 120) {
    basketballPose(state, t, 0); heights.push(state.localBall[1]);
    assert.ok(Math.abs(state.localBall[0]) >= 0.4);
    assert.ok(state.body.crouch > 0.1);
  }
  assert.ok(Math.min(...heights) < 0.2); assert.ok(Math.max(...heights) > 0.95);
});
test('crossover starts at the current ball and transfers across a lowered stance', () => {
  const from = [-0.43, 0.65, 0.43];
  const state = { hand: -1, phase: 'holding', move: { kind: 'crossover', t: 0, fromBall: from } };
  basketballPose(state, 0, 0); assert.deepEqual(state.localBall, from);
  state.move.t = MOVE_DURATION.crossover / 2; basketballPose(state, 0, 0);
  assert.ok(Math.abs(state.localBall[0]) < 0.01); assert.ok(state.localBall[1] < 0.2); assert.ok(state.body.crouch > 0.2);
  state.move.t = MOVE_DURATION.crossover; basketballPose(state, 0, 0); assert.ok(state.localBall[0] > 0.4);
});
test('spin and step-back begin and end without abrupt root-velocity changes', () => {
  for (const kind of ['spin', 'stepback']) {
    const move = { kind, t: 0 }; assert.equal(moveEnvelope(move), 0);
    move.t = MOVE_DURATION[kind] * (kind === 'stepback' ? 0.42 : 0.5); assert.ok(moveEnvelope(move) > 0.9);
    const state = { hand: -1, phase: 'holding', move }; basketballPose(state, 0, 0);
    assert.ok(kind === 'spin' ? state.body.crouch > 0.12 : state.body.lean < 0); assert.ok(state.body.hop > 0 || state.body.feet.some(f => f[1] > 0));
    move.t = MOVE_DURATION[kind]; assert.ok(moveEnvelope(move) < 1e-8);
  }
});
test('jump shot gathers from the dribble before extending both arms', () => {
  const from = [-0.43, 0.65, 0.43];
  const state = { hand: -1, phase: 'charging', charge: 0, gatherFrom: from };
  basketballPose(state, 0, 0); assert.deepEqual(state.localBall, from);
  state.charge = 0.18; basketballPose(state, 0, 0); const dip = state.body.crouch;
  state.charge = 0.7; basketballPose(state, 0, 0);
  assert.ok(state.twoHands); assert.ok(state.localBall[1] > 1.9); assert.ok(state.body.crouch < dip);
});

const { basketballMovement } = await import('../Web/js/basketball-movement.js');
test('court steering turns freely in place in both directions', () => {
  for (const [key, sign] of [['left', 1], ['right', -1]]) {
    const player = { speed: 0, heading: 0 };
    for (let i = 0; i < 30; i++) basketballMovement(player, { [key]: 1 }, 1 / 60, 3.8);
    assert.ok(player.heading * sign > 1.8); assert.equal(player.speed, 0);
  }
});
test('court acceleration and braking ramp smoothly without lingering drift', () => {
  const player = { speed: 0, heading: 0 };
  basketballMovement(player, { forward: 1 }, 1 / 60, 3.8);
  assert.ok(player.speed > 0 && player.speed < 0.5);
  for (let i = 0; i < 59; i++) basketballMovement(player, { forward: 1 }, 1 / 60, 3.8);
  assert.ok(player.speed > 3.7);
  for (let i = 0; i < 18; i++) basketballMovement(player, {}, 1 / 60, 3.8);
  assert.ok(player.speed < 0.12);
});
test('court turning is independent of frame rate and reverses responsively', () => {
  const simulate = fps => { const p = { heading: 0, speed: 0 }; for (let i = 0; i < fps; i++) basketballMovement(p, { right: 1 }, 1 / fps, 3.8); return p; };
  assert.ok(Math.abs(simulate(30).heading - simulate(120).heading) < 1e-9);
  const p = simulate(60);
  for (let i = 0; i < 9; i++) basketballMovement(p, { left: 1 }, 1 / 60, 3.8);
  assert.ok(p.basketballTurnVelocity > 3);
});

test('step-back plants before pushing and absorbs the landing', () => {
  const state = { hand: -1, phase: 'holding', move: { kind: 'stepback', t: MOVE_DURATION.stepback * 0.18 } };
  basketballPose(state, 0, 0); const loaded = state.body.crouch;
  assert.equal(moveEnvelope(state.move), 0);
  state.move.t = MOVE_DURATION.stepback * 0.42; basketballPose(state, 0, 0);
  assert.ok(state.body.crouch < loaded); assert.ok(state.body.hop > 0); assert.ok(state.twoHands);
  state.move.t = MOVE_DURATION.stepback * 0.78; basketballPose(state, 0, 0);
  assert.equal(moveEnvelope(state.move), 0); assert.ok(state.body.crouch > 0.24);
});
const { queueCameraDrag, queueCameraWheel, updateCameraPointer, clearCameraPointer } = await import('../Web/js/camera-pointer-motion.js');
const cameraState = () => ({ orbitYawOffset: 0, orbitPitchOffset: 0.09, zoomMultiplier: 1 });
test('pointer orbit eases into drag deltas at a consistent rate', () => {
  const simulate = fps => { const c = cameraState(); queueCameraDrag(c, 100, 20); for (let i = 0; i < fps; i++) updateCameraPointer(c, 1 / fps); return c; };
  const c = cameraState(); queueCameraDrag(c, 100, 20); assert.equal(c.orbitYawOffset, 0);
  updateCameraPointer(c, 1 / 60); assert.ok(c.orbitYawOffset < 0 && c.orbitYawOffset > -0.2);
  assert.ok(Math.abs(simulate(30).orbitYawOffset - simulate(120).orbitYawOffset) < 1e-9);
});
test('two-finger scroll orbits, pinch and wheel zoom smoothly', () => {
  const c = cameraState();
  queueCameraWheel(c, { deltaX: 8.5, deltaY: 12.5, deltaMode: 0 }, 1000);
  updateCameraPointer(c, 1 / 60); assert.ok(c.orbitYawOffset < 0); assert.equal(c.zoomMultiplier, 1);
  // A large momentum event keeps the original orbit classification.
  queueCameraWheel(c, { deltaX: 0, deltaY: 100, deltaMode: 0 }, 1040);
  assert.equal(c.pointerMotion.zoom, 0);
  queueCameraWheel(c, { deltaX: 0, deltaY: -20, deltaMode: 0, ctrlKey: true }, 1100);
  updateCameraPointer(c, 1 / 60); assert.ok(c.zoomMultiplier < 1 && c.zoomMultiplier > 0.9);
  clearCameraPointer(c); const previous = c.zoomMultiplier;
  queueCameraWheel(c, { deltaX: 0, deltaY: 100, deltaMode: 0 }, 2000);
  updateCameraPointer(c, 1 / 60); assert.ok(c.zoomMultiplier > previous);
});
test('camera limits discard queued overshoot and focus loss clears momentum', () => {
  const c = cameraState(); c.orbitPitchOffset = 0.68;
  queueCameraDrag(c, 20, 1000); updateCameraPointer(c, 1 / 60);
  assert.equal(c.orbitPitchOffset, 0.68); assert.equal(c.pointerMotion.pitch, 0);
  clearCameraPointer(c); const yaw = c.orbitYawOffset;
  updateCameraPointer(c, 1 / 60); assert.equal(c.orbitYawOffset, yaw);
});
