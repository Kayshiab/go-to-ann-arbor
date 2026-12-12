import test from 'node:test';
import assert from 'node:assert/strict';
import { NPC_CART_CAPACITY, NPC_PICKUP_RADIUS, selectBooberNpcGroup } from '../../Web/js/boober-npc-service.js';

function pedestrian(x, z, overrides = {}) {
  return { placed: true, x, z, route: { edge: {}, block: 'downtown' }, ...overrides };
}

test('selects a nearby walking group and respects the cart capacity', () => {
  const group = Array.from({ length: 10 }, (_, i) => pedestrian(i * 0.2, 0));
  const selected = selectBooberNpcGroup(group, { x: 0, z: 0 });

  assert.equal(NPC_CART_CAPACITY, 8);
  assert.equal(selected.length, 8);
  assert.ok(selected.every((person) => group.includes(person)));
});

test('does not choose pedestrians outside the pickup radius or already occupied', () => {
  const group = [
    pedestrian(NPC_PICKUP_RADIUS + 1, 0),
    pedestrian(1, 0, { seat: {} }),
    pedestrian(2, 0, { booberSeat: {} }),
    pedestrian(3, 0, { ragdoll: true }),
    pedestrian(4, 0, { node: {} }),
    pedestrian(5, 0, { conversation: {} }),
    pedestrian(6, 0, { route: null })
  ];

  assert.deepEqual(selectBooberNpcGroup(group, { x: 0, z: 0 }), []);
});

test('keeps unrelated pedestrian groups separate', () => {
  const group = [
    pedestrian(0, 0, { route: { edge: {}, block: 'first' } }),
    pedestrian(1, 0, { route: { edge: {}, block: 'second' } }),
    pedestrian(2, 0, { route: { edge: {}, block: 'third' } })
  ];

  assert.equal(selectBooberNpcGroup(group, { x: 0, z: 0 }).length, 1);
});
