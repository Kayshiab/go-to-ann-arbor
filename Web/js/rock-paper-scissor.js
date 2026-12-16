const ROUND_DURATION_MS = 5000;
const RESULT_DURATION_MS = 2000;
const BEATS = { rock: 'scissor', paper: 'rock', scissor: 'paper' };
const MOVES = Object.keys(BEATS);

export class RockPaperScissor {
  constructor(random, opponentAvailable) {
    this.random = random;
    this.opponentAvailable = opponentAvailable;
    this.round = null;
  }

  start(opponent, now, placement = opponent?.placement) {
    if (this.round || !this.isOpponentAvailable(opponent, placement)) return false;
    this.round = { phase: 'playing', opponent, placement, choice: null, deadline: now + ROUND_DURATION_MS };
    return true;
  }

  isOpponentAvailable(opponent, placement) {
    return Boolean(opponent && opponent.placement === placement && this.opponentAvailable(opponent));
  }

  cancel() {
    this.round = null;
  }

  validateOpponent() {
    const round = this.round;
    if (round?.phase === 'playing' && !this.isOpponentAvailable(round.opponent, round.placement)) this.cancel();
    return this.round;
  }

  select(move, now) {
    const round = this.validateOpponent();
    if (round?.phase !== 'playing' || now >= round.deadline || round.choice === move || !Object.hasOwn(BEATS, move)) return false;
    round.choice = move;
    return true;
  }

  update(now) {
    const round = this.validateOpponent();
    if (!round) return null;
    if (round.phase === 'result') {
      if (now >= round.resultExpiresAt) this.round = null;
      return this.round;
    }
    if (now < round.deadline) return round;

    round.npcMove = MOVES[Math.floor(this.random() * MOVES.length)];
    if (round.choice === round.npcMove) round.result = 'tie';
    else if (BEATS[round.choice] === round.npcMove) round.result = 'You win';
    else round.result = 'You lose';
    round.phase = 'result';
    round.resultExpiresAt = now + RESULT_DURATION_MS;
    return round;
  }
}
