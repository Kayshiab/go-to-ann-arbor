import test from 'node:test';
import assert from 'node:assert/strict';
import { GEO } from '../Web/js/city-geodata.js';
import { polygonContains } from '../Web/js/building-collision.js';
import { deliveryStores, customers } from '../Web/js/delivery-locations.js';
import { DeliveryQuest } from '../Web/js/delivery-quest.js';

test('the order list pairs 10 real storefronts with 10 outdoor landmark stops', () => {
  const stores = deliveryStores();
  assert.equal(stores.length, 10);
  assert.equal(customers.length, 10);
  for (const store of stores) {
    assert.ok(GEO.signs.names.includes(store.name));
    assert.ok(Number.isFinite(store.x) && Number.isFinite(store.z));
  }
  for (const stop of customers) {
    const { ring } = GEO.landmarks[stop.name];
    const outer = [];
    for (let i = 0; i < ring.length; i += 2) outer.push({ x: ring[i], z: ring[i + 1] });
    assert.equal(polygonContains({ outer, holes: [] }, stop.x, stop.z), false, stop.name);
    assert.ok(outer.some(p => Math.hypot(stop.x - p.x, stop.z - p.z) < 42), stop.name);
  }
  const quest = new DeliveryQuest(stores, customers);
  const before = quest.orders.slice();
  assert.equal(before.length, 10);
  assert.equal(new Set(before.map(o => o.store.name)).size, 10);
  assert.equal(new Set(before.map(o => o.customer.name)).size, 10);
  const chosen = before[3];
  quest.accept(chosen);
  assert.equal(quest.orders.length, 10);
  assert.equal(new Set(quest.orders.map(o => o.store.name)).size, 10);
  assert.equal(new Set(quest.orders.map(o => o.customer.name)).size, 10);
  assert.equal(quest.orders.filter(o => before.includes(o)).length, 8);
  assert.ok(!quest.orders.some(o => o.store === chosen.store && o.customer === chosen.customer));
});

test('a downtown delivery retains its quest destination until the player interacts', () => {
  const quest = new DeliveryQuest(deliveryStores().filter(s => s.name === 'Palio'),
    customers.filter(c => c.name === 'Ann Arbor District Library'));
  const [order] = quest.orders;
  quest.accept(order);
  assert.equal(quest.actionNear({ x: -23, z: 169 }), '');
  assert.equal(quest.destination.name, 'Palio');
  assert.equal(quest.interact({ x: -15, z: 152 }), 'delivery');
  assert.equal(quest.destination.name, 'Ann Arbor District Library');
  assert.equal(quest.actionNear({ x: 180, z: 162 }), '');
  assert.equal(quest.interact({ x: 189, z: 160 }), 'delivered');
  assert.equal(quest.destination, null);
  assert.equal(order.state, 'delivered');
});

test('when the city places a sign over a different bay, pickup follows that bay', () => {
  const stores = deliveryStores(() => ({ x: 101, z: 55 }));
  const cafe = stores.find(store => store.name === 'Tios Mexican Cafe');
  assert.ok(Math.abs(cafe.x - 101) < 0.1);
  assert.ok(Math.abs(cafe.z - 57) < 0.1);
});
