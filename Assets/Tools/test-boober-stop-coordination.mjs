import test from 'node:test';
import assert from 'node:assert/strict';
import { booberServiceDwellMs, createBooberStopCoordinator } from '../../Web/js/boober-stop-coordination.js';

test('curb reservations keep the fleet from claiming the same stop at once', () => {
  const coordinator = createBooberStopCoordinator();
  const first = { booberId: 'boober-1' }, second = { booberId: 'boober-2' };
  const stop = { id: 'same-name', x: -69.1, z: -2.2 };

  assert.equal(coordinator.reserve(stop, first, 10000, 0), true);
  assert.equal(coordinator.available(stop, first, 5000), true);
  assert.equal(coordinator.available(stop, second, 5000), false);
  assert.equal(coordinator.available(stop, second, 10000), true, 'expired leases stop blocking a delayed Boober');
  assert.equal(coordinator.reserve(stop, second, 20000, 10000), true);
  assert.equal(coordinator.available(stop, first, 11000), false);
});

test('releasing a stop only clears the owning Boober reservation', () => {
  const coordinator = createBooberStopCoordinator();
  const first = {}, second = {};
  const stop = { x: 12.34, z: 56.78 };

  coordinator.reserve(stop, first, Infinity, 0);
  assert.equal(coordinator.release(stop, second), false);
  assert.equal(coordinator.available(stop, first, 1), true);
  assert.equal(coordinator.releaseVehicle(first), 1);
  assert.equal(coordinator.available(stop, second, 1), true);
});

test('empty-service dwells remain short and stagger across the fleet and stops', () => {
  const base = booberServiceDwellMs(0, 0, 0.5);

  assert.equal(base, 19750);
  assert.equal(booberServiceDwellMs(1, 0, 0.5) - base, 2600);
  assert.equal(booberServiceDwellMs(0, 1, 0.5) - base, 1400);
  assert.ok(booberServiceDwellMs(1, 1, 1) <= 25500);
  assert.ok(booberServiceDwellMs(0, 0, 0) >= 18000);
});
