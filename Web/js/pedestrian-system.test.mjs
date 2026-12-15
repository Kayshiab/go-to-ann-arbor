import assert from 'node:assert/strict';
import test from 'node:test';
import { createPedestrianConversationApi } from './pedestrian-conversation.js';

// API contract tests for the controller instantiated and exposed by pedestrian-system.js. A real crowd instance
// needs Three.js/WebGL, so keep these tests focused on the public begin/end behavior with pedestrian records.
const walker = (overrides = {}) => ({
  placed: true, ragdoll: false, seat: null, node: null, conversation: null, playerConversation: false,
  avoidUntil: 0, dodgeTarget: 0, diveStart: -Infinity,
  v: 1.6, pause: 0.4, socialTime: 0, dir: -1,
  ...overrides
});

function setup() {
  const context = {
    mode: 'person',
    player: { active: true, mode: 'person', entity: { fallen: false } },
    clock: 20,
    diveDuration: 0.5
  };
  return { context, api: createPedestrianConversationApi(() => context) };
}

test('pedestrian-system conversation API begins, pauses and ends a pedestrian conversation', () => {
  const { api } = setup();
  const target = walker();

  assert.equal(api.begin(target), true);
  assert.equal(target.playerConversation, true);
  assert.equal(target.v, 0);
  assert.equal(target.pause, 0);
  assert.equal(target.dir, -1);
  assert.equal(target.socialTime, 28);

  assert.equal(api.end(target), true);
  assert.equal(target.playerConversation, false);
  assert.equal(target.v, 0);
  assert.equal(target.pause, 0);
  assert.equal(target.dir, -1);
  assert.equal(api.end(target), false);
});

test('pedestrian-system conversation API allows only one active pedestrian and unlocks on end', () => {
  const { api } = setup();
  const first = walker(), second = walker();

  assert.equal(api.begin(first), true);
  assert.equal(api.begin(second), false);
  assert.equal(second.playerConversation, false);
  assert.equal(api.end(first), true);
  assert.equal(api.begin(second), true);
});

test('pedestrian-system conversation API uses the current player mode when starting', () => {
  const { api, context } = setup();
  const target = walker();
  context.mode = 'car';
  context.player.mode = 'car';
  assert.equal(api.begin(target), false);
  assert.equal(target.v, 1.6);
  assert.equal(target.playerConversation, false);
});
