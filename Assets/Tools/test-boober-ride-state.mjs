import test from 'node:test';
import assert from 'node:assert/strict';
import { BOOBER_HAIL_RANGE, cancelBooberHail, createBooberRideState, hailBoober } from '../../Web/js/boober-ride-state.js';

const eligible = { inRange: true, playerAvailable: true, booberAvailable: true, playerId: 'player-1', now: 1250 };

test('hails an available Boober within interaction range', () => {
  const state = createBooberRideState();
  const result = hailBoober(state, eligible);

  assert.equal(BOOBER_HAIL_RANGE, 10);
  assert.equal(result.accepted, true);
  assert.deepEqual(result.state, { phase: 'hailed', playerId: 'player-1', requestedAt: 1250 });
});

test('rejects a hail from out of range without changing state', () => {
  const state = createBooberRideState();
  const result = hailBoober(state, { ...eligible, inRange: false });

  assert.equal(result.accepted, false);
  assert.equal(result.reason, 'out-of-range');
  assert.equal(result.state, state);
});

test('rejects hailing when the player or Boober is occupied', () => {
  const state = createBooberRideState();
  for (const details of [{ playerAvailable: false }, { booberAvailable: false }]) {
    const result = hailBoober(state, { ...eligible, ...details });
    assert.equal(result.accepted, false);
    assert.equal(result.reason, 'unavailable');
    assert.equal(result.state, state);
  }
});

test('prevents a second booking while the Boober is already hailed', () => {
  const state = hailBoober(createBooberRideState(), eligible).state;
  const result = hailBoober(state, { ...eligible, playerId: 'player-2' });

  assert.equal(result.accepted, false);
  assert.equal(result.reason, 'already-booked');
  assert.equal(result.state, state);
});

test('only the hailing player can cancel the pending request', () => {
  const state = hailBoober(createBooberRideState(), eligible).state;
  const rejected = cancelBooberHail(state, 'player-2');
  assert.equal(rejected.cancelled, false);
  assert.equal(rejected.state, state);

  const cancelled = cancelBooberHail(state, 'player-1');
  assert.equal(cancelled.cancelled, true);
  assert.deepEqual(cancelled.state, createBooberRideState());
});
