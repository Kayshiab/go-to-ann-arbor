import test from 'node:test';
import assert from 'node:assert/strict';
import { TOUR_STOPS, ARRIVAL_RADIUS, GROUND_TOLERANCE, restoreTour, arrivalAt, transitionTour } from '../Web/js/campus-tour.js';

// Same spacing as the authored outdoor arrivals; terrain is supplied by the caller.
const stops = TOUR_STOPS.map((stop, i) => ({ ...stop, ...[{ x: 648, z: 470 }, { x: 846, z: 284 }, { x: 866, z: -2 }][i] }));
const playerAt = (i, changes = {}) => ({ ...stops[i], y: 10, groundY: 10, mode: 'person', riding: false, ...changes });
const start = () => transitionTour(null, 'start');

test('starts at the Union with 0/3; restores only versioned, consistent state', () => {
  assert.deepEqual(start(), { version: 1, status: 'active', stopIndex: 0 });
  for (const status of ['active', 'completed', 'unstarted']) {
    const value = { version: 1, status, stopIndex: status === 'completed' ? 3 : 0 };
    assert.deepEqual(restoreTour(JSON.parse(JSON.stringify(value))), value);
  }
  assert.equal(restoreTour({ ...start(), stopIndex: 2 }).stopIndex, 2);
  for (const value of [null, undefined, [], '', '{broken', 12, { version: 2, status: 'active', stopIndex: 0 },
    { version: 1, status: 'other', stopIndex: 0 }, { version: 1, status: 'active', stopIndex: '1' },
    { version: 1, status: 'active', stopIndex: 3 }, { version: 1, status: 'active', stopIndex: -1 },
    { version: 1, status: 'active', stopIndex: .5 }, { version: 1, status: 'active', stopIndex: NaN },
    { version: 1, status: 'completed', stopIndex: 2 }, { version: 1, status: 'unstarted', stopIndex: 1 }]) {
    assert.deepEqual(restoreTour(value), { version: 1, status: 'unstarted', stopIndex: 0 });
  }
  assert.deepEqual(Object.keys(restoreTour({ ...start(), extra: 'discard' })), ['version', 'status', 'stopIndex']);
});

test('out-of-order, far away, vehicles, bus riders and altitude cannot advance', () => {
  for (const player of [playerAt(1), playerAt(2), playerAt(0, { x: 0 }),
    ...['car', 'cyclist', 'helicopter', 'kayak'].map(mode => playerAt(0, { mode })),
    playerAt(0, { riding: true }), playerAt(0, { y: 100 }), playerAt(0, { y: 0 }),
    playerAt(0, { x: NaN }), playerAt(0, { groundY: undefined }), null]) {
    assert.equal(arrivalAt(start(), player, stops).eligible, false);
    assert.deepEqual(transitionTour(start(), 'check-in', player, stops), start());
  }
});

test('arrival bounds include their edge and reject positions just outside', () => {
  assert.equal(arrivalAt(start(), playerAt(0, { x: stops[0].x + ARRIVAL_RADIUS, y: 10 + GROUND_TOLERANCE }), stops).eligible, true);
  assert.equal(arrivalAt(start(), playerAt(0, { x: stops[0].x + ARRIVAL_RADIUS + .001 }), stops).eligible, false);
  assert.equal(arrivalAt(start(), playerAt(0, { y: 10 + GROUND_TOLERANCE + .001 }), stops).eligible, false);
});

test('Union → Diag → Burton completes once, including repeated input at each stop', () => {
  let state = start();
  for (let i = 0; i < 3; i++) {
    const before = { ...state };
    state = transitionTour(state, 'check-in', playerAt(i), stops);
    assert.equal(state.stopIndex, i + 1);
    assert.equal(before.stopIndex, i); // input is never mutated
    for (let click = 0; click < 5; click++) assert.deepEqual(transitionTour(state, 'check-in', playerAt(i), stops), state);
    state = restoreTour(JSON.parse(JSON.stringify(state))); // reload at each stop
  }
  assert.equal(state.status, 'completed');
  assert.equal(arrivalAt(state, playerAt(2), stops).eligible, false);
  assert.deepEqual(transitionTour(state, 'start'), start());
});

test('cancel, restart and unknown actions behave consistently', () => {
  const active = transitionTour(start(), 'check-in', playerAt(0), stops);
  assert.deepEqual(transitionTour(active, 'cancel'), restoreTour(null));
  assert.deepEqual(transitionTour(active, 'restart'), start());
  assert.deepEqual(transitionTour(active, 'unknown'), active);
  assert.deepEqual(transitionTour(null, 'check-in', playerAt(0), stops), restoreTour(null));
});

test('compass uses east +x and south +z for all eight directions', () => {
  const directions = [[0, -10, 'N'], [10, -10, 'NE'], [10, 0, 'E'], [10, 10, 'SE'],
    [0, 10, 'S'], [-10, 10, 'SW'], [-10, 0, 'W'], [-10, -10, 'NW']];
  for (const [dx, dz, direction] of directions) {
    const at = arrivalAt(start(), playerAt(0, { x: stops[0].x - dx, z: stops[0].z - dz }), stops);
    assert.equal(at.direction, direction);
    assert.equal(at.distance, Math.hypot(dx, dz));
  }
});
