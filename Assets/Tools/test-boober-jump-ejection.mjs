import test from 'node:test';
import assert from 'node:assert/strict';
import { booberJumpEjection } from '../../Web/js/boober-jump-ejection.js';
import { boardBoober, createBooberRideState, finishBooberRide, hailBoober, setBooberDestination } from '../../Web/js/boober-ride-state.js';
import { planBooberPickupRelease } from '../../Web/js/boober-trip-lifecycle.js';

test('jumping from a moving Boober carries motion, ends the ride, and resumes its circuit', () => {
  const player = { id: 'player-1' };
  let ride = hailBoober(createBooberRideState(), {
    inRange: true, playerAvailable: true, booberAvailable: true, playerId: player, now: 100
  }).state;
  ride = boardBoober(ride, player, 200).state;
  ride = setBooberDestination(ride, player, { x: 10, z: 20, name: 'Downtown' }, 300).state;

  const boober = {
    boober: true,
    speed: 4,
    vx: 0.5,
    vz: -0.25,
    yawRate: 0.1,
    booberSeatPose: { cartX: 10, cartZ: 20, yaw: 0 }
  };
  const exit = booberJumpEjection(boober);
  assert.ok(exit);
  assert.equal(exit.x, 11.15, 'the player leaves beside the cart');
  assert.equal(exit.z, 20);
  assert.ok(exit.vz > 3, 'the player retains the Boober’s forward motion');
  assert.ok(exit.vx > 2.6, 'the player is pushed sideways out of the cart');
  assert.ok(exit.vy > 2, 'the player jumps clear before falling');

  const finished = finishBooberRide(ride, player);
  assert.equal(finished.finished, true);
  assert.deepEqual(finished.state, createBooberRideState(), 'the passenger ride state is cleared');

  const release = planBooberPickupRelease({ phase: 'stopped', stopId: 'destination', stoppedUntil: 9000 }, {
    endingTrip: true, holdMs: 0, now: 4500
  });
  assert.equal(release.state.phase, 'moving');
  assert.equal(release.state.stopId, null);
  assert.equal(release.resumeCircuit, true, 'the Boober resumes its regular circuit after the rider jumps out');
});
