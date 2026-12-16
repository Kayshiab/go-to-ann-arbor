import assert from 'node:assert/strict';
import { RockPaperScissor } from '../Web/js/rock-paper-scissor.js';

const opponent = {};

Deno.test('a selected move resolves once at the five-second deadline', () => {
  let draws = 0;
  const game = new RockPaperScissor(() => { draws++; return 0.9; }, () => true);

  assert.equal(game.start(opponent, 100), true);
  assert.equal(game.round.opponent, opponent);
  assert.equal(game.select('rock', 400), true);
  assert.equal(game.update(5099).phase, 'playing');
  assert.equal(draws, 0);
  assert.equal(game.update(5100).result, 'You win');
  assert.equal(game.update(7099).result, 'You win');
  assert.equal(game.start({}, 7099), false);
  assert.equal(game.update(7100), null);
  const nextOpponent = {};
  assert.equal(game.start(nextOpponent, 7100), true);
  assert.equal(game.round.opponent, nextOpponent);
  assert.equal(game.round.choice, null);
  assert.equal(draws, 1);
});

Deno.test('each move pairing produces the expected result', () => {
  const expectations = {
    rock: ['tie', 'You lose', 'You win'],
    paper: ['You win', 'tie', 'You lose'],
    scissor: ['You lose', 'You win', 'tie'],
  };
  for (const [move, results] of Object.entries(expectations)) {
    for (const [index, result] of results.entries()) {
      const game = new RockPaperScissor(() => (index + 0.5) / results.length, () => true);
      game.start(opponent, 0);
      game.select(move, 10);
      const round = game.update(5000);
      assert.equal(round.result, result, `${move} vs NPC move ${index}`);
      assert.equal(round.npcMove, ['rock', 'paper', 'scissor'][index]);
    }
  }
});

Deno.test('the latest valid move counts and duplicate clicks are ignored', () => {
  const game = new RockPaperScissor(() => 0, () => true);

  assert.equal(game.select('rock', 0), false);
  assert.equal(game.start(null, 0), false);
  assert.equal(game.start(opponent, 0), true);
  assert.equal(game.start({}, 100), false);
  assert.equal(game.select('unknown', 100), false);
  assert.equal(game.select('constructor', 100), false);
  assert.equal(game.select('scissor', 100), true);
  assert.equal(game.select('paper', 4998), true);
  assert.equal(game.select('paper', 4999), false);
  assert.equal(game.select('rock', 5000), false);
  assert.equal(game.update(5010).result, 'You win');
  assert.equal(game.select('rock', 5100), false);
});

Deno.test('a timeout reveals the NPC move and displays a loss for two seconds', () => {
  const game = new RockPaperScissor(() => 0, () => true);
  assert.equal(game.start(opponent, 0), true);
  assert.equal(game.select('paper', 5000), false);
  const round = game.update(5200);
  assert.equal(round.result, 'You lose');
  assert.equal(round.npcMove, 'rock');
  assert.equal(game.update(7199), round);
  assert.equal(game.update(7200), null);
});

Deno.test('unavailable and recycled pedestrian prompts cannot start a round', () => {
  const game = new RockPaperScissor(() => 0, pedestrian => pedestrian.placed);
  const pedestrian = { placed: false, placement: 1 };

  assert.equal(game.start(pedestrian, 0, 1), false);
  pedestrian.placed = true;
  pedestrian.placement++;
  assert.equal(game.start(pedestrian, 0, 1), false);
  assert.equal(game.start(pedestrian, 0, 2), true);
});

Deno.test('opponent removal or reuse cancels a round before scoring', () => {
  for (const invalidate of [
    pedestrian => { pedestrian.placed = false; },
    pedestrian => { pedestrian.placement++; },
  ]) {
    const game = new RockPaperScissor(() => assert.fail('Interrupted round drew a move'), pedestrian => pedestrian.placed);
    const pedestrian = { placed: true, placement: 1 };

    game.start(pedestrian, 0);
    game.select('rock', 100);
    invalidate(pedestrian);
    assert.equal(game.update(5000), null);
    assert.equal(game.start({ placed: true, placement: 1 }, 5001), true);
  }
});

Deno.test('reset clears both a countdown and a displayed result', () => {
  const game = new RockPaperScissor(() => 0, () => true);

  game.start(opponent, 0);
  game.cancel();
  assert.equal(game.update(100), null);
  assert.equal(game.start(opponent, 100), true);
  assert.equal(game.update(5100).phase, 'result');
  game.cancel();
  assert.equal(game.update(5101), null);
  assert.equal(game.start(opponent, 5101), true);
});

Deno.test('exiting after choosing clears the move and deadline before a rematch', () => {
  const game = new RockPaperScissor(() => assert.fail('Canceled round drew a move'), () => true);

  assert.equal(game.start(opponent, 0), true);
  assert.equal(game.select('paper', 100), true);
  game.cancel();
  assert.equal(game.start(opponent, 200), true);
  assert.equal(game.update(5000).phase, 'playing');
  assert.equal(game.round.choice, null);
  assert.equal(game.round.deadline, 5200);
});
