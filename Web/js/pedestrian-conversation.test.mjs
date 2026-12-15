import assert from 'node:assert/strict';
import test from 'node:test';
import {
  beginPedestrianConversation,
  canBeginPedestrianConversation,
  endPedestrianConversation,
  holdPedestrianConversation,
  pedestrianConversationHeading
} from './pedestrian-conversation.js';

const walker = (overrides = {}) => ({
  x: 1, z: 1, placed: true, ragdoll: false, seat: null, node: null, conversation: null,
  playerConversation: false, avoidUntil: 0, dodgeTarget: 0, diveStart: -Infinity,
  v: 1.4, pause: 0, socialTime: 0, dir: 1,
  ...overrides
});
const player = (overrides = {}) => ({ active: true, mode: 'person', x: 4, z: 5, entity: { fallen: false }, ...overrides });
const context = (pedestrian, overrides = {}) => ({
  activePedestrian: null, mode: 'person', player: player(), clock: 10, diveDuration: 0.5,
  ...overrides
});

test('conversation can start only for an eligible walker and an on-foot player', () => {
  const target = walker();
  assert.equal(canBeginPedestrianConversation(target, context(target)), true);
  assert.equal(canBeginPedestrianConversation(target, context(target, { mode: 'car' })), false);
  assert.equal(canBeginPedestrianConversation(target, context(target, { activePedestrian: walker() })), false);

  for (const state of [
    { placed: false }, { ragdoll: true }, { seat: {} }, { node: {} }, { conversation: {} },
    { playerConversation: true }, { avoidUntil: 11 }, { dodgeTarget: 0.5 }, { diveStart: 9.8 }
  ]) {
    assert.equal(canBeginPedestrianConversation(walker(state), context(target)), false, JSON.stringify(state));
  }
  assert.equal(canBeginPedestrianConversation(target, context(target, { player: player({ active: false }) })), false);
  assert.equal(canBeginPedestrianConversation(target, context(target, { player: player({ mode: 'car' }) })), false);
  assert.equal(canBeginPedestrianConversation(target, context(target, { player: player({ entity: { fallen: true } }) })), false);
});

test('begin pauses the walker without changing its route direction', () => {
  const target = walker();
  beginPedestrianConversation(target, 10);
  assert.equal(target.playerConversation, true);
  assert.equal(target.v, 0);
  assert.equal(target.pause, 0);
  assert.equal(target.dir, 1);
  assert.equal(target.socialTime, 18);
});

test('the walking update holds velocity at zero for the duration of the conversation', () => {
  const target = walker({ playerConversation: true, v: 2.6 });
  assert.equal(holdPedestrianConversation(target), true);
  assert.equal(target.v, 0);
  assert.equal(holdPedestrianConversation(walker()), false);
});

test('the render heading points the pedestrian toward the active on-foot player', () => {
  const target = walker({ playerConversation: true, x: 1, z: 1 });
  assert.equal(pedestrianConversationHeading(target, player()), Math.atan2(3, 4));
  assert.equal(pedestrianConversationHeading(target, player({ active: false })), null);
  assert.equal(pedestrianConversationHeading(walker(), player()), null);
});

test('end releases the walker to resume its route and rejects a duplicate end', () => {
  const target = walker({ playerConversation: true, v: 0, dir: -1 });
  assert.equal(endPedestrianConversation(target, 12), true);
  assert.equal(target.playerConversation, false);
  assert.equal(target.v, 0);
  assert.equal(target.pause, 0);
  assert.equal(target.dir, -1);
  assert.equal(target.socialTime, 20);
  assert.equal(endPedestrianConversation(target, 12), false);
});
