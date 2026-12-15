import test from 'node:test';
import assert from 'node:assert/strict';
import { createNpcInteractionRuntime } from './npc-interaction-runtime.js';

function createFixture({ target = null, canTalk = true, beginResult = true } = {}) {
  const pedestrian = { x: 1, z: 0, placed: true, playerConversation: false, ...target };
  const player = { position: { x: 0, z: 0 } };
  const events = [];
  let talkAllowed = canTalk;
  let currentTarget = target ? { pedestrian, distance: 1, score: 1 } : null;
  const runtime = createNpcInteractionRuntime({
    getPedestrians: () => [pedestrian],
    getPlayer: () => player,
    canPlayerTalk: () => talkAllowed,
    findTalkTarget: () => currentTarget,
    chooseDialogueLine: (previous) => previous === 'Hello there.' ? 'Nice weather.' : 'Hello there.',
    beginPlayerConversation: (ped) => {
      events.push(['begin', ped]);
      if (beginResult) ped.playerConversation = true;
      return beginResult;
    },
    endPlayerConversation: (ped) => {
      events.push(['end', ped]);
      ped.playerConversation = false;
    },
    showDialogue: (notice, conversation) => events.push(['show', notice, conversation?.line]),
    hideDialogue: (notice) => events.push(['hide', notice])
  });

  return {
    runtime,
    pedestrian,
    player,
    events,
    setTalkAllowed(value) { talkAllowed = value; },
    setTarget(value) { currentTarget = value; }
  };
}

test('no talk target lets the existing get-in/out action run', () => {
  const { runtime, events } = createFixture();
  let legacyGetInCalls = 0;
  runtime.update();
  assert.equal(runtime.actionLabel, '');
  if (!runtime.handleAction()) legacyGetInCalls++;
  assert.equal(legacyGetInCalls, 1);
  assert.equal(events.length, 0);
});
test('a valid talk target starts one conversation and displays its dialogue', () => {
  const { runtime, pedestrian, events } = createFixture({ target: {} });
  runtime.update();
  assert.equal(runtime.actionLabel, 'Talk');
  assert.equal(runtime.handleAction(), true);
  assert.equal(runtime.actionLabel, 'Stop talking');
  assert.equal(runtime.activeConversation.pedestrian, pedestrian);
  assert.equal(runtime.activeConversation.line, 'Hello there.');
  assert.equal(pedestrian.playerConversation, true);
  assert.deepEqual(events.map(([kind]) => kind), ['begin', 'show']);
  assert.equal(events.at(-1)[2], runtime.activeConversation.line);
});

test('the shared action ends an active conversation and hides its matching dialogue', () => {
  const { runtime, pedestrian, events } = createFixture({ target: {} });
  runtime.update();
  runtime.handleAction();
  const notice = runtime.activeConversation.notice;
  assert.equal(runtime.handleAction(), true);
  assert.equal(runtime.activeConversation, null);
  assert.equal(pedestrian.playerConversation, false);
  assert.deepEqual(events.map(([kind]) => kind), ['begin', 'show', 'end', 'hide']);
  assert.equal(events.at(-1)[1], notice);
});

test('a rejected pedestrian start falls through to legacy get-in/out behavior', () => {
  const { runtime, events } = createFixture({ target: {}, beginResult: false });
  let legacyGetInCalls = 0;
  runtime.update();
  if (!runtime.handleAction()) legacyGetInCalls++;
  assert.equal(legacyGetInCalls, 1);
  assert.equal(runtime.activeConversation, null);
  assert.deepEqual(events.map(([kind]) => kind), ['begin']);
});

test('leaving talk range or becoming unable to talk ends the pedestrian pause', () => {
  const { runtime, pedestrian, player, events, setTalkAllowed } = createFixture({ target: {} });
  runtime.update();
  runtime.handleAction();
  player.position.x = 6;
  runtime.update();
  assert.equal(runtime.activeConversation, null);
  assert.equal(pedestrian.playerConversation, false);
  assert.deepEqual(events.map(([kind]) => kind), ['begin', 'show', 'end', 'hide']);

  const next = createFixture({ target: {} });
  next.runtime.update();
  next.runtime.handleAction();
  next.setTalkAllowed(false);
  next.runtime.update();
  assert.equal(next.runtime.activeConversation, null);
  assert.equal(next.pedestrian.playerConversation, false);
});
