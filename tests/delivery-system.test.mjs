import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeliverySystem } from '../Web/js/delivery-system.js';

function fixture() {
  let clock = 0;
  const pickup = { id: 'pickup', name: 'Pickup', x: 0, y: 10, z: 0, radius: 12 };
  const destination = { id: 'library', name: 'Library', x: 100, y: 12, z: 50, radius: 12 };
  const player = { x: 0, y: 10, z: 0, horizontalSpeed: 0, supported: true, grounded: true, interactionBlocked: false };
  return { system: createDeliverySystem({ pickup, destinations: [destination], now: () => clock }), player, destination,
    advance: ms => { clock += ms; } };
}
test('pickup, explicit drop-off, frozen result, and a second order', () => {
  const { system: s, player: p, destination: d, advance } = fixture();
  assert.equal(s.start(p), true); assert.equal(s.start(p), false);
  advance(12500); Object.assign(p, { x: d.x, y: d.y, z: d.z }); s.update(p);
  assert.equal(s.snapshot().status, 'active'); // Arrival alone is insufficient.
  assert.equal(s.deliver(p), true); assert.equal(s.deliver(p), false);
  advance(5000); assert.equal(s.snapshot().result.elapsedSeconds, 12.5);
  s.dismiss(); Object.assign(p, { x: 0, y: 10, z: 0 }); assert.equal(s.start(p), true);
});
test('pickup rejects distance, wrong floor, airborne, fast, blocked, unsupported, and missing motion', () => {
  for (const invalid of [{ x: 13 }, { y: 14 }, { grounded: false }, { horizontalSpeed: 1 }, { horizontalSpeed: 8 },
    { horizontalSpeed: -8 }, { horizontalSpeed: NaN }, { interactionBlocked: true }, { supported: false }]) {
    const { system: s, player: p } = fixture(); assert.equal(s.start({ ...p, ...invalid }), false, JSON.stringify(invalid));
  }
});
test('the same arrival guards apply to delivery and cannot be bypassed by an action source', () => {
  const { system, player, destination } = fixture();
  system.start(player);
  assert.equal(system.eligibility({ ...player, y: 30 }), 'Approach Library');
  assert.match(system.eligibility({ ...player, x: destination.x, z: destination.z, y: 30 }), /ground level/);
  for (const invalid of [{ x: 114 }, { y: 16 }, { grounded: false }, { horizontalSpeed: 1 }, { horizontalSpeed: 10 },
    { horizontalSpeed: NaN }, { interactionBlocked: true }, { supported: false }]) {
    const { system: s, player: p, destination: d } = fixture(); s.start(p);
    assert.equal(s.deliver({ ...p, x: d.x, y: d.y, z: d.z, ...invalid }), false, JSON.stringify(invalid));
    assert.equal(s.snapshot().status, 'active');
  }
});
test('exact radius/height boundaries and a speed below the threshold are allowed', () => {
  const { system: s, player: p } = fixture();
  assert.equal(s.start({ ...p, x: 12, y: 13, horizontalSpeed: 0.99 }), true);
});
test('visibility pauses elapsed time while foreground map/interaction blocks do not', () => {
  const { system: s, player: p, advance } = fixture(); s.start(p);
  advance(2000); s.setVisible(false); advance(60000); s.setVisible(true);
  advance(3000); s.update({ ...p, interactionBlocked: true });
  assert.equal(s.snapshot().elapsedSeconds, 5);
});
test('cancellation retains its reason until dismissal and cannot produce a completion', () => {
  const { system: s, player: p, destination: d } = fixture(); s.start(p);
  assert.equal(s.cancel('You teleported'), true); assert.equal(s.cancel('Other reason'), false);
  assert.equal(s.snapshot().result.reason, 'You teleported');
  assert.equal(s.deliver({ ...p, ...d }), false);
  s.dismiss(); assert.equal(s.snapshot().status, 'idle'); assert.equal(s.snapshot().result, null);
});
test('unsupported transport cancels an order; temporary interaction blocks preserve it', () => {
  const { system: s, player: p } = fixture(); s.start(p); s.update({ ...p, interactionBlocked: true });
  assert.equal(s.snapshot().status, 'active'); s.update({ ...p, supported: false });
  assert.equal(s.snapshot().result.outcome, 'canceled');
});
test('reset and a new session clear orders and results', () => {
  const { system: s, player: p } = fixture(); s.start(p); s.reset();
  assert.equal(s.snapshot().status, 'idle'); assert.equal(s.snapshot().order, null);
  s.start(p); s.cancel(); s.reset(); assert.equal(s.snapshot().result, null);
  assert.equal(fixture().system.snapshot().status, 'idle');
});

test('a hidden session cannot start or complete an order', () => {
  const { system: s, player: p, destination: d } = fixture();
  s.setVisible(false); assert.equal(s.start(p), false);
  s.setVisible(true); assert.equal(s.start(p), true); s.setVisible(false);
  assert.equal(s.deliver({ ...p, x: d.x, y: d.y, z: d.z }), false);
  s.setVisible(true); assert.equal(s.deliver({ ...p, x: d.x, y: d.y, z: d.z }), true);
});

test('default rotation visits every configured destination before repeating', () => {
  const { player } = fixture();
  const pickup = { id: 'pickup', name: 'Pickup', x: 0, y: 10, z: 0, radius: 12 };
  const destinations = Array.from({ length: 5 }, (_, i) => ({ ...pickup, id: `drop-${i}`, name: `Drop ${i}` }));
  const s = createDeliverySystem({ pickup, destinations, now: () => 0 }), visited = [];
  for (let i = 0; i < 10; i++) {
    assert.equal(s.start(player), true); visited.push(s.snapshot().order.destination.id);
    s.cancel(); s.dismiss();
  }
  assert.equal(new Set(visited.slice(0, 5)).size, 5);
  assert.deepEqual(visited.slice(0, 5), visited.slice(5));
  for (let i = 1; i < visited.length; i++) assert.notEqual(visited[i], visited[i - 1]);
});

test('rejected actions preserve an active order, its timer, and its destination', () => {
  const { system: s, player: p, advance } = fixture(); s.start(p);
  const id = s.snapshot().order.id; advance(2300);
  assert.equal(s.start(p), false); assert.equal(s.deliver(p), false);
  assert.equal(s.snapshot().order.id, id); assert.equal(s.snapshot().elapsedSeconds, 2.3);
  s.cancel('Canceled'); assert.equal(s.start(p), false); assert.equal(s.snapshot().result.reason, 'Canceled');
});

test('repeated visibility events neither count hidden time nor lose foreground time', () => {
  const { system: s, player: p, advance } = fixture(); s.start(p);
  advance(1000); s.setVisible(true); advance(1500); s.setVisible(false);
  advance(10000); s.setVisible(false); advance(10000); s.setVisible(true);
  advance(2500); s.update(p); assert.equal(s.snapshot().elapsedSeconds, 5);
});
