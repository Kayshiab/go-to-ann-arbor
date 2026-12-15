import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceBooberStop, beginBooberStop } from '../../Web/js/boober-stop-phase.js';

test('starts a stop only at an available curbside spot', () => {
  const moving = { phase: 'moving', routeIndex: 2, edgeProgress: 48 };
  const occupied = beginBooberStop(moving, {
    stopId: 'liberty-main', now: 1000, dwellMs: 5000, available: false
  });
  assert.equal(occupied, moving);
  assert.equal(occupied.phase, 'moving');

  const stopped = beginBooberStop(moving, {
    stopId: 'liberty-main', now: 1000, dwellMs: 5000, available: true
  });
  assert.equal(stopped.phase, 'stopped');
  assert.equal(stopped.stopId, 'liberty-main');
  assert.equal(stopped.stoppedUntil, 6000);
});

test('holds through the dwell time and resumes at the same route position', () => {
  const moving = { phase: 'moving', routeIndex: 2, edgeProgress: 48 };
  const stopped = beginBooberStop(moving, {
    stopId: 'liberty-main', now: 1000, dwellMs: 5000, available: true
  });

  assert.equal(advanceBooberStop(stopped, 5999), stopped);
  const resumed = advanceBooberStop(stopped, 6000);
  assert.equal(resumed.phase, 'moving');
  assert.equal(resumed.stopId, null);
  assert.equal(resumed.routeIndex, moving.routeIndex);
  assert.equal(resumed.edgeProgress, moving.edgeProgress);
});

test('does not resume into an occupied route lane after the dwell expires', () => {
  const moving = { phase: 'moving', routeIndex: 3, edgeProgress: 81 };
  const stopped = beginBooberStop(moving, {
    stopId: 'main-william', now: 1000, dwellMs: 5000, available: true
  });

  assert.equal(advanceBooberStop(stopped, 6000, { routeLaneClear: false }), stopped);
  const resumed = advanceBooberStop(stopped, 6000, { routeLaneClear: true });
  assert.equal(resumed.phase, 'moving');
  assert.equal(resumed.routeIndex, 3);
  assert.equal(resumed.edgeProgress, 81);
});

test('does not re-enter a stop or accept invalid dwell timing', () => {
  const stopped = { phase: 'stopped', stopId: 'liberty-main', stoppedUntil: 6000 };
  assert.equal(beginBooberStop(stopped, {
    stopId: 'main-william', now: 2000, dwellMs: 5000, available: true
  }), stopped);

  const moving = { phase: 'moving', routeIndex: 1 };
  assert.equal(beginBooberStop(moving, {
    stopId: 'liberty-main', now: 1000, dwellMs: 0, available: true
  }), moving);
  assert.equal(advanceBooberStop(stopped, Number.NaN), stopped);
});
