import test from 'node:test';
import assert from 'node:assert/strict';
import { deliveryBuildingTargets, deliveryShopBuildings, deliveryBuildingDistance, findDeliveryBuilding } from '../Web/js/food-delivery-buildings.js';

const box = (x, z, size = 10) => ({ minX: x, maxX: x + size, minZ: z, maxZ: z + size, minY: 5, maxY: 20,
  polygon: { outer: [{ x, z }, { x: x + size, z }, { x: x + size, z: z + size }, { x, z: z + size }], holes: [] } });

test('the building containing the stop takes precedence over a nearer neighbouring wall', () => {
  const buildings = deliveryBuildingTargets([box(0, 0), box(11, 0)], () => 0);
  assert.equal(findDeliveryBuilding(buildings, { x: 12, z: 5 }), buildings[1]);
  assert.equal(findDeliveryBuilding(buildings, { x: -1, z: 5 }), buildings[0]);
  assert.equal(buildings[0].bottom, 5); assert.equal(buildings[0].top, 20);
});

test('nearest footprint uses polygon edges rather than its inflated bounding box', () => {
  const triangle = { ...box(0, 0, 100), polygon: { outer: [{ x: 0, z: 0 }, { x: 100, z: 0 }, { x: 0, z: 100 }] } };
  const buildings = deliveryBuildingTargets([triangle, box(85, 85)], () => 0);
  assert.equal(findDeliveryBuilding(buildings, { x: 82, z: 82 }), buildings[1]);
  assert.equal(findDeliveryBuilding(buildings, { x: 200, z: 200 }), null);
});

test('courtyards and rotated footprints keep their actual shapes', () => {
  const courtyard = { ...box(0, 0, 100), polygon: { ...box(0, 0, 100).polygon, holes: [box(20, 20, 60).polygon.outer] } };
  const buildings = deliveryBuildingTargets([courtyard, box(45, 45)], () => 0);
  assert.equal(findDeliveryBuilding(buildings, { x: 50, z: 50 }), buildings[1]);
  assert.equal(buildings[0].polygon.holes.length, 1);
  const c = { minX: -10, maxX: 10, minZ: -10, maxZ: 10, maxY: 25, wall: {},
    obb: { cx: 0, cz: 0, hx: 10, hz: 2, cs: Math.SQRT1_2, sn: Math.SQRT1_2 } };
  const rotated = deliveryBuildingTargets([c], () => 7);
  assert.equal(rotated[0].bottom, 7);
  assert.equal(findDeliveryBuilding(rotated, { x: 6, z: -6 }, 0), rotated[0]);
  assert.equal(findDeliveryBuilding(rotated, { x: 6, z: 6 }, 0), null);
});

test('nonbuilding colliders and invalid footprints cannot receive a building highlight', () => {
  const buildings = deliveryBuildingTargets([{ minX: 0, maxX: 1, minZ: 0, maxZ: 1, maxY: 10 },
    { ...box(0, 0), maxY: NaN }, { ...box(0, 0), maxY: 4 }], () => 0);
  assert.deepEqual(buildings, []);
});

test('shop signs use their owning footprint and its actual ground elevation', () => {
  const building = box(500, -120, 20);
  const targets = deliveryShopBuildings([{ sign: 42, own: true, polygon: building.polygon,
    record: { ground: 150, height: 12, cx: 510, cz: -110 } }], () => 0);
  assert.deepEqual(targets.get(42).polygon, building.polygon);
  assert.equal(targets.get(42).bottom, 150);
  assert.equal(targets.get(42).top, 162.22);
});

test('an address without a nearby footprint gets only an exact destination marker', () => {
  const buildings = deliveryBuildingTargets([box(0, 0)], () => 0);
  assert.equal(findDeliveryBuilding(buildings, { x: 45, z: 5 }), null);
});

test('delivery distance measures every building wall and rounded corners rather than the address or bounding box', () => {
  const building = deliveryBuildingTargets([box(100, 100, 80)], () => 0)[0];
  assert.equal(deliveryBuildingDistance(building,{x:192,z:140}),12);
  assert.equal(deliveryBuildingDistance(building,{x:88,z:140}),12);
  assert.equal(deliveryBuildingDistance(building,{x:140,z:88}),12);
  assert.equal(deliveryBuildingDistance(building,{x:140,z:192}),12);
  assert.equal(deliveryBuildingDistance(building,{x:140,z:140}),0);
  assert.ok(deliveryBuildingDistance(building,{x:192,z:192})>12);
  const triangle={...building,polygon:{outer:[{x:100,z:100},{x:180,z:100},{x:100,z:180}],holes:[]}};
  assert.ok(deliveryBuildingDistance(triangle,{x:175,z:175})>12);
});

test('courtyard delivery zones extend from courtyard walls and do not cover a large empty courtyard', () => {
  const c=box(0,0,100);c.polygon.holes=[box(10,10,80).polygon.outer];
  const building=deliveryBuildingTargets([c],()=>0)[0];
  assert.equal(deliveryBuildingDistance(building,{x:22,z:50}),12);
  assert.equal(deliveryBuildingDistance(building,{x:50,z:50}),40);
});
