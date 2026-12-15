import test from 'node:test';
import assert from 'node:assert/strict';
import { BOOBER_FLEET_SIZE, assignBooberFleet, booberMarkerPositions, nearestAvailableBoober, planBooberFleet } from '../../Web/js/boober-fleet.js';

function bicycle(id) {
  return { id, bodyType: 'bicycle', curb: true };
}

test('plans two unique Boobers with stable IDs and staggered loop offsets', () => {
  const vehicles = [bicycle('a'), bicycle('b'), bicycle('c'), bicycle('d')];
  const plan = planBooberFleet(vehicles, 750);
  const fleet = assignBooberFleet(vehicles, 750);

  assert.equal(BOOBER_FLEET_SIZE, 2);
  assert.deepEqual(plan.map(({ id }) => id), ['boober-1', 'boober-2']);
  assert.deepEqual(plan.map(({ routeOffset }) => routeOffset), [0, 375]);
  assert.equal(new Set(plan.map(({ vehicle }) => vehicle)).size, 2);
  assert.equal(new Set(plan.map(({ id }) => id)).size, 2);
  assert.deepEqual(plan.map(({ playerBookable }) => playerBookable), [true, true]);
  assert.deepEqual(fleet.map(({ booberId, booberRouteOffset, booberBookable }) => ({ booberId, booberRouteOffset, booberBookable })),
    plan.map(({ id, routeOffset, playerBookable }) => ({ booberId: id, booberRouteOffset: routeOffset, booberBookable: playerBookable })));
  assert.ok(fleet.every(({ boober }) => boober));
  assert.equal(planBooberFleet(vehicles, 750).length, 2, 'already assigned fleet members are not assigned twice');

  const repeated = assignBooberFleet(vehicles, 750);
  assert.deepEqual(repeated.map(({ booberId, booberRouteOffset }) => ({ id: booberId, routeOffset: booberRouteOffset })),
    plan.map(({ id, routeOffset }) => ({ id, routeOffset })));
});

test('does not assign duplicate, ineligible, or already assigned traffic bicycles', () => {
  const first = bicycle('first');
  const plan = planBooberFleet([
    first, first,
    { ...bicycle('freeway'), freewayCar: true },
    { ...bicycle('reserve'), reserve: true },
    { ...bicycle('trail'), onTrail: true },
    { ...bicycle('not-curb'), curb: false },
    { ...bicycle('not-bicycle'), bodyType: 'ebike' },
    { ...bicycle('existing'), boober: true }
  ], 300);

  assert.deepEqual(plan.map(({ vehicle }) => vehicle.id), ['first']);
});

test('fills the fleet from ordinary traffic slots when a lower tier has fewer bicycle slots', () => {
  const vehicles = [bicycle('one-bike'), { id: 'car-1', bodyType: 'sedan' }, { id: 'car-2', bodyType: 'suv' }];
  const configured = [];
  const fleet = assignBooberFleet(vehicles, 600, BOOBER_FLEET_SIZE, (vehicle) => {
    if (vehicle.bodyType === 'bicycle') return;
    vehicle.bodyType = 'bicycle';
    configured.push(vehicle.id);
  });

  assert.equal(fleet.length, BOOBER_FLEET_SIZE);
  assert.deepEqual(fleet.map(({ booberId }) => booberId), ['boober-1', 'boober-2']);
  assert.deepEqual(fleet.map(({ booberRouteOffset }) => booberRouteOffset), [0, 300]);
  assert.deepEqual(configured, ['car-1']);
});

test('map markers include only fleet members that are physically placed on a road', () => {
  const fleet = assignBooberFleet([bicycle('a'), bicycle('b'), bicycle('c')], 600, 3);
  Object.assign(fleet[0], { edge: {}, x: 10, z: 20 });
  Object.assign(fleet[1], { edge: null, x: 30, z: 40 });
  Object.assign(fleet[2], { edge: {}, x: 50, z: 60 });

  assert.deepEqual(booberMarkerPositions(fleet), [
    { booberId: 'boober-1', booberIndex: 0, x: 10, z: 20 },
    { booberId: 'boober-3', booberIndex: 2, x: 50, z: 60 }
  ]);
});

test('dispatch selects the nearest Boober by cart position, not fleet order or bicycle position', () => {
  const farCart = { ...bicycle('far-cart'), boober: true, booberIndex: 0, edge: {}, x: 2, z: 0,
    booberSeatPose: { cartX: 15, cartZ: 0 } };
  const nearCart = { ...bicycle('near-cart'), boober: true, booberIndex: 1, edge: {}, x: 80, z: 0,
    booberSeatPose: { cartX: 4, cartZ: 0 } };

  assert.equal(nearestAvailableBoober([farCart, nearCart], { position: { x: 0, z: 0 } }, 20), nearCart);
});

test('dispatch skips unavailable or unplaced Boobers and enforces hail range', () => {
  const candidates = [
    { ...bicycle('reserved'), boober: true, edge: {}, x: 1, z: 0, booberPickupRequested: true },
    { ...bicycle('held'), boober: true, edge: {}, x: 2, z: 0, held: true },
    { ...bicycle('rider-off'), boober: true, edge: {}, x: 3, z: 0, riderOff: { phase: 'walk' } },
    { ...bicycle('npc-trip'), boober: true, edge: {}, x: 4, z: 0, booberTrip: { phase: 'en-route' } },
    { ...bicycle('not-placed'), boober: true, edge: null, x: 5, z: 0 },
    { ...bicycle('npc-passengers'), boober: true, edge: {}, x: 6, z: 0, booberNpcTrip: { phase: 'en-route' } },
    { ...bicycle('available'), boober: true, edge: {}, x: 8, z: 0 }
  ];
  const player = { position: { x: 0, z: 0 } };

  assert.equal(nearestAvailableBoober(candidates, player, 10), candidates[6]);
  assert.equal(nearestAvailableBoober(candidates, player, 7), null);
});
