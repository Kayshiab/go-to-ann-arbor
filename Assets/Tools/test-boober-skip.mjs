import test from 'node:test';
import assert from 'node:assert/strict';
import {
  boardBoober,
  createBooberRideState,
  hailBoober,
  setBooberDestination
} from '../../Web/js/boober-ride-state.js';
import { performBooberSkip } from '../../Web/js/boober-trip-lifecycle.js';

function enRouteRide(player) {
  let state = hailBoober(createBooberRideState(), {
    inRange: true, playerAvailable: true, booberAvailable: true, playerId: player, now: 100
  }).state;
  state = boardBoober(state, player, 200).state;
  return setBooberDestination(state, player, { x: 10, z: 20, name: 'Downtown' }, 300).state;
}

test('skip reaches the planned destination and moves the ride to arrival', () => {
  const player = { id: 'player' };
  const rideState = enRouteRide(player);
  let skips = 0;
  const result = performBooberSkip({
    rideState, playerId: player, tripPhase: 'en-route', now: 500,
    skip: () => { skips++; return { accepted: true, destination: rideState.destination }; }
  });

  assert.equal(skips, 1);
  assert.equal(result.accepted, true);
  assert.equal(result.state.phase, 'arriving');
  assert.equal(result.state.arrivedAt, 500);
  assert.deepEqual(result.destination, rideState.destination);
});

test('failed skip leaves the trip en route and reports the blocked curb', () => {
  const player = { id: 'player' };
  const rideState = enRouteRide(player);
  const result = performBooberSkip({
    rideState, playerId: player, tripPhase: 'en-route', now: 500,
    skip: () => ({ accepted: false, reason: 'That curb is blocked.' })
  });

  assert.equal(result.accepted, false);
  assert.equal(result.reason, 'That curb is blocked.');
  assert.equal(result.state, rideState);
  assert.equal(rideState.phase, 'en-route');
});

test('skip does not run for a non-active trip or a different passenger', () => {
  const player = { id: 'player' };
  const rideState = enRouteRide(player);
  let skips = 0;
  const skip = () => { skips++; return { accepted: true }; };

  assert.equal(performBooberSkip({ rideState, playerId: player, tripPhase: 'arrived', skip }).accepted, false);
  assert.equal(performBooberSkip({ rideState, playerId: { id: 'other' }, tripPhase: 'en-route', skip }).accepted, false);
  assert.equal(skips, 0);
});
