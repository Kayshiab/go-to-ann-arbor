import test from 'node:test';
import assert from 'node:assert/strict';
import { createBooberRideState } from '../../Web/js/boober-ride-state.js';
import {
  booberPlayerSnapshotPosition,
  booberTripNeedsReplan,
  resetBooberRideForRestore
} from '../../Web/js/boober-trip-lifecycle.js';

test('saves a passenger at the safe curb exit with the Boober stopped', () => {
  const player = {
    position: { x: 30, y: 4, z: 50 }, heading: 2, speed: 5,
    booberRide: { id: 'boober' },
    booberRideExit: { x: 12, y: 0.2, z: 8, heading: 1 }
  };

  assert.deepEqual(booberPlayerSnapshotPosition(player, { includeSpeed: true }), {
    x: 12, y: 0.2, z: 8, heading: 1, speed: 0
  });
  assert.deepEqual(booberPlayerSnapshotPosition({
    position: { x: 3, y: 0, z: 7 }, heading: 0.5, speed: 1
  }, { includeSpeed: true }), { x: 3, y: 0, z: 7, heading: 0.5, speed: 1 });
});

test('restore exits the player, releases the Boober route, and resets the ride state', () => {
  const boober = { id: 'live-boober' };
  const exit = { x: -4, y: 0, z: 9, heading: 1.5 };
  const passenger = { booberRide: boober, booberRideExit: exit };
  let exitedAt = null;
  let released = 0;

  const result = resetBooberRideForRestore({
    passenger,
    leaveBoober: (position) => { exitedAt = position; passenger.booberRide = null; passenger.booberRideExit = null; return true; },
    releasePickup: () => { released++; }
  });

  assert.equal(result.wasRiding, true);
  assert.deepEqual(exitedAt, exit);
  assert.equal(passenger.booberRide, null);
  assert.equal(passenger.booberRideExit, null);
  assert.equal(released, 1);
  assert.deepEqual(result.state, createBooberRideState());
});

test('restore clears stale passenger references even if controller cleanup fails', () => {
  const passenger = { booberRide: { id: 'stale' }, booberRideExit: { x: 1, y: 0, z: 2, heading: 0 } };

  resetBooberRideForRestore({ passenger, leaveBoober: () => false });

  assert.equal(passenger.booberRide, null);
  assert.equal(passenger.booberRideExit, null);
});

test('replans a trip when its route closes, loses continuity, or its curb becomes blocked nearby', () => {
  const first = { closed: false }, second = { closed: false };
  const stop = { edge: second, closed: false };
  const trip = { phase: 'en-route', stop };
  const valid = { remainingRoute: [first, second], currentEdge: first, nearStop: false, stopClear: () => true };

  assert.equal(booberTripNeedsReplan(trip, valid), false);
  second.closed = true;
  assert.equal(booberTripNeedsReplan(trip, valid), true);
  second.closed = false;
  assert.equal(booberTripNeedsReplan(trip, { ...valid, remainingRoute: [second], currentEdge: first }), true);
  assert.equal(booberTripNeedsReplan(trip, { ...valid, nearStop: true, stopClear: () => false }), true);
  assert.equal(booberTripNeedsReplan({ ...trip, phase: 'arrived' }, valid), false);
});
