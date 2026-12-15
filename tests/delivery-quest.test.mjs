import test from 'node:test';
import assert from 'node:assert/strict';
import { DeliveryQuest } from '../Web/js/delivery-quest.js';

const cafe = { name: 'Cafe', x: 10, z: 10 };
const market = { name: 'Market', x: 45, z: 70 };
const library = { name: 'Library', x: 110, z: -40 };
const hotel = { name: 'Hotel', x: -60, z: 80 };
const start = () => new DeliveryQuest([cafe, market], [library, hotel]);

test('a new player can choose a queued order immediately', () => {
  const quest = start();
  assert.equal(quest.orders.length, 2);
  assert.ok(quest.orders.every(order => order.state === 'queue'));
  assert.equal(quest.active, null);
  assert.equal(quest.destination, null);
  assert.equal(quest.actionNear(cafe), '');
  assert.equal(quest.accept(quest.orders[0]), true);
});

test('acceptance selects the store and locks out another order through both legs', () => {
  const quest = start();
  const [first] = quest.orders;
  quest.accept(first);
  const [second] = quest.orders;
  assert.equal(first.state, 'picking_up');
  assert.equal(quest.destination, first.store);
  assert.equal(quest.accept(second), false);
  quest.interact(first.store);
  assert.equal(first.state, 'delivery');
  assert.equal(quest.accept(second), false);
  assert.equal(second.state, 'queue');
  assert.equal(quest.active, first);
  assert.equal(quest.destination, first.customer);
});

test('approaching or interacting at the wrong stop never advances an order', () => {
  const quest = start();
  const order = quest.orders.find(o => o.store === cafe);
  quest.accept(order);
  quest.interact(order.customer);
  quest.interact(market);
  quest.interact({ x: 20, z: 10 });
  assert.equal(quest.actionNear(cafe), 'Pick up order');
  assert.equal(order.state, 'picking_up');
  quest.interact(cafe);
  quest.interact(cafe);
  quest.interact(order.customer === hotel ? library : hotel);
  assert.equal(quest.actionNear(order.customer), 'Drop off order');
  assert.equal(order.state, 'delivery');
});

test('drop-off clears navigation exactly once and unlocks the remaining orders', () => {
  const quest = start();
  const [first] = quest.orders;
  quest.accept(first);
  quest.interact(first.store);
  assert.equal(quest.interact(first.customer), 'delivered');
  assert.equal(first.state, 'delivered');
  assert.equal(quest.active, null);
  assert.equal(quest.destination, null);
  assert.equal(quest.interact(first.customer), null);
  assert.equal(quest.accept(first), false);
  assert.equal(quest.accept(quest.orders[0]), true);
});

test('reset returns both finished and active deliveries to the queue', () => {
  const quest = start();
  const [first] = quest.orders;
  quest.accept(first);
  quest.interact(first.store);
  quest.interact(first.customer);
  quest.accept(quest.orders[0]);
  quest.reset();
  assert.equal(quest.active, null);
  assert.equal(quest.destination, null);
  assert.equal(quest.orders.filter(order => order.state === 'queue').length, 2);
});

test('acceptance replaces the chosen pairing immediately without changing the active trip', () => {
  const quest = start();
  const [chosen, other] = quest.orders;
  const customer = chosen.customer;
  quest.accept(chosen);
  assert.equal(quest.orders.length, 2);
  assert.ok(quest.orders.every(order => order.state === 'queue'));
  assert.ok(quest.orders.some(o => o.store === chosen.store && o.customer === other.customer));
  assert.ok(quest.orders.some(o => o.store === other.store && o.customer === customer));
  assert.equal(quest.active.customer, customer);
  quest.interact(chosen.store);
  assert.equal(quest.destination, customer);
});
