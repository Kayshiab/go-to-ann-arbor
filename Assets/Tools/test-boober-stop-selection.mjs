import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bestClearBooberStop,
  isBooberStopClear,
  nextClearBooberStopIndex
} from '../../Web/js/boober-stop-selection.js';

function stop(id, { departureGap = Infinity, curbAvailable = true, poseAvailable = true } = {}) {
  return { id, edge: { closed: false }, departureGap, curbAvailable, poseAvailable };
}

function isClear(candidate) {
  return isBooberStopClear(candidate, {
    curbAvailable: (stop) => stop.curbAvailable,
    inspectPose: (stop) => stop.poseAvailable ? { ok: true } : null,
    departureGap: (stop) => stop.departureGap
  });
}

test('skips a pickup stop when a parked car blocks the departure path', () => {
  const stops = [stop('blocked-pickup', { departureGap: 1 }), stop('clear-pickup')];

  assert.equal(nextClearBooberStopIndex(stops, 0, isClear), 1);
});

test('rejects a blocked destination curb and chooses the next clear curb', () => {
  const blocked = { stop: stop('blocked-destination', { departureGap: 2 }), score: 1 };
  const clear = { stop: stop('clear-destination', { departureGap: 6 }), score: 5 };
  const candidates = [blocked, clear];
  const chosen = bestClearBooberStop(candidates, isClear);

  assert.equal(chosen, clear);
});

test('accepts a clear curb with enough departure clearance', () => {
  const clearStop = stop('clear', { departureGap: 4.01 });

  assert.equal(isClear(clearStop), true);
  assert.equal(isClear(stop('too-close', { departureGap: 4 })), false);
  assert.equal(isClear(stop('occupied', { departureGap: 20, curbAvailable: false })), false);
  assert.equal(isClear(stop('pose-blocked', { departureGap: 20, poseAvailable: false })), false);
});
