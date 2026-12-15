import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseDialogueLine, DEFAULT_DIALOGUE_LINES, findTalkTarget } from './npc-interactions.js';

const pedestrian = (x, z, overrides = {}) => ({ x, z, placed: true, ...overrides });

test('findTalkTarget returns null without a valid crowd or player position', () => {
  assert.equal(findTalkTarget(null, { x: 0, z: 0 }), null);
  assert.equal(findTalkTarget([], null), null);
  assert.equal(findTalkTarget([], { x: NaN, z: 0 }), null);
});

test('findTalkTarget picks the nearest eligible pedestrian', () => {
  const near = pedestrian(0, 1);
  const far = pedestrian(0, 2.5);
  const target = findTalkTarget([far, near], { x: 0, z: 0 });

  assert.equal(target.pedestrian, near);
  assert.equal(target.distance, 1);
});

test('findTalkTarget prefers a pedestrian in front while still allowing one behind', () => {
  const behind = pedestrian(0, -1);
  const ahead = pedestrian(0, 2);
  assert.equal(findTalkTarget([behind, ahead], { x: 0, z: 0, heading: 0 }).pedestrian, ahead);
  assert.equal(findTalkTarget([behind], { x: 0, z: 0, heading: 0 }).pedestrian, behind);
});

test('findTalkTarget breaks equal-distance ties by facing, then stable crowd order', () => {
  const behind = pedestrian(0, -2);
  const ahead = pedestrian(0, 2);
  assert.equal(findTalkTarget([behind, ahead], { x: 0, z: 0, heading: 0 }).pedestrian, ahead);

  const firstSide = pedestrian(-2, 0);
  const secondSide = pedestrian(2, 0);
  assert.equal(findTalkTarget([firstSide, secondSide], { x: 0, z: 0, heading: 0 }).pedestrian, firstSide);
});

test('findTalkTarget ignores inactive, seated, crossing, ragdolled, or already-conversing pedestrians', () => {
  const unavailable = [
    pedestrian(0, 0.2, { placed: false }),
    pedestrian(0, 0.3, { seat: {} }),
    pedestrian(0, 0.4, { node: {} }),
    pedestrian(0, 0.5, { ragdoll: true }),
    pedestrian(0, 0.6, { conversation: {} })
  ];
  const available = pedestrian(0, 1);
  assert.equal(findTalkTarget([...unavailable, available], { x: 0, z: 0 }).pedestrian, available);
});

test('findTalkTarget enforces its distance limit', () => {
  assert.equal(findTalkTarget([pedestrian(0, 3.1)], { x: 0, z: 0 }, { maxDistance: 3 }), null);
  assert.equal(findTalkTarget([pedestrian(0, 3)], { x: 0, z: 0 }, { maxDistance: 3 }).distance, 3);
});

test('chooseDialogueLine selects predictably and avoids the previous line', () => {
  const lines = ['first', 'second', 'third'];
  assert.equal(chooseDialogueLine(lines, null, () => 0), 'first');
  assert.equal(chooseDialogueLine(lines, 'first', () => 0), 'second');
  assert.equal(chooseDialogueLine(lines, 'third', () => 0.99), 'second');
  assert.ok(DEFAULT_DIALOGUE_LINES.includes(chooseDialogueLine(undefined, null, () => 0.5)));
});

test('chooseDialogueLine handles empty pools and a one-line pool', () => {
  assert.equal(chooseDialogueLine([]), null);
  assert.equal(chooseDialogueLine([' ', null]), null);
  assert.equal(chooseDialogueLine(['only line'], 'only line', () => 0.8), 'only line');
});
