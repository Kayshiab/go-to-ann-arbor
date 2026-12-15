// A small procedural animation set: keyed gathers, weight shifts and foot plants.
// Targets are metres in the player's +Z-forward space; the rig keeps its walking foot IK.
export const MOVE_DURATION = { crossover: 0.62, spin: 0.9, stepback: 0.86 };
const clamp = x => Math.max(0, Math.min(1, x));
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a + (b - a) * t;
function keys(time, frames) {
  let i = 0;
  while (i < frames.length - 2 && time > frames[i + 1][0]) i++;
  const a = frames[i], b = frames[i + 1], t = smooth((time - a[0]) / (b[0] - a[0]));
  return a.slice(1).map((v, k) => mix(v, b[k + 1], t));
}
export function moveEnvelope(move) {
  if (!move) return 0;
  const t = move.t / MOVE_DURATION[move.kind];
  if (move.kind === 'stepback') return t <= 0.2 || t >= 0.64 ? 0 : Math.sin(Math.PI * (t - 0.2) / 0.44) ** 2;
  return Math.sin(Math.PI * smooth((t - 0.08) / 0.82)) ** 2;
}
export function basketballPose(state, time, speed) {
  const hand = state.hand, moving = Math.min(1, Math.abs(speed) / 3.6);
  // Ballistic-looking down/up dribble with a crisp floor contact, even when stationary.
  const phase = ((state.dribbleTime ?? time) * (1.55 + moving * 0.35)) % 1;
  const bounce = 4 * phase * (1 - phase);
  let ball = [hand * (0.43 + moving * 0.06), 0.16 + bounce * (0.83 - moving * 0.1), 0.43 + moving * 0.1];
  const body = { crouch: 0.13 + moving * 0.04, lean: 0.10 + moving * 0.06, hipX: hand * 0.025, turn: 0, twist: hand * 0.045, spread: 0.055, stagger: 0.045, feet: [[0, 0, 0], [0, 0, 0]] };
  let contact = smooth((bounce - 0.62) / 0.3), twoHands = false;
  const move = state.move;
  if (move) {
    const t = clamp(move.t / MOVE_DURATION[move.kind]);
    const envelope = Math.sin(Math.PI * t);
    if (move.kind === 'crossover') {
      const [x, y, z, crouch, shift, twist] = keys(t, [
        [0, hand * 0.43, 0.96, 0.43, 0.13, 0, 0],
        [0.22, hand * 0.56, 0.72, 0.47, 0.22, hand * 0.09, hand * 0.16],
        [0.50, 0, 0.16, 0.58, 0.24, -hand * 0.035, -hand * 0.12],
        [0.78, -hand * 0.48, 0.80, 0.44, 0.17, -hand * 0.10, -hand * 0.14],
        [1, -hand * 0.43, 0.96, 0.43, 0.13, 0, 0]
      ]);
      ball = [x, y, z]; body.crouch = crouch; body.hipX = shift; body.twist = twist;
      body.feet[hand > 0 ? 0 : 1] = [hand * envelope * 0.08, Math.sin(Math.PI * clamp((t - 0.5) / 0.45)) * 0.055, -envelope * 0.06];
      contact = smooth((y - 0.6) / 0.3);
    } else if (move.kind === 'spin') {
      const [turn, y, z, crouch] = keys(t, [[0, 0, 0.96, 0.43, 0.13], [0.18, -0.12, 0.82, 0.16, 0.23], [0.53, Math.PI, 0.83, 0.12, 0.19], [0.86, Math.PI * 2, 0.94, 0.3, 0.17], [1, Math.PI * 2, 0.96, 0.43, 0.13]]);
      body.turn = turn; body.twist = -hand * envelope * 0.18; body.crouch = crouch;
      ball = [hand * 0.44, y, z]; contact = 1;
      // Alternating steps around a planted pivot, rather than rotating straight legs as a unit.
      body.feet[0][1] = Math.sin(Math.PI * clamp((t - 0.12) / 0.4)) * 0.11;
      body.feet[1][1] = Math.sin(Math.PI * clamp((t - 0.52) / 0.4)) * 0.11;
    } else {
      // Load the front leg, push away, then absorb the landing before resetting the dribble.
      const [y, z, crouch, lean] = keys(t, [
        [0, 0.96, 0.43, 0.13, 0.10], [0.2, 0.66, 0.50, 0.29, 0.19],
        [0.4, 1.04, 0.32, 0.08, -0.10], [0.62, 1.12, 0.28, 0.10, -0.05],
        [0.78, 1.00, 0.35, 0.26, 0.12], [1, 0.96, 0.43, 0.13, 0.10]
      ]);
      const protect = smooth((t - 0.12) / 0.16) * (1 - smooth((t - 0.78) / 0.2));
      ball = [hand * mix(0.36, 0.18, protect), y, z];
      body.crouch = crouch; body.lean = lean; body.hipX = hand * envelope * 0.035;
      body.hop = Math.sin(Math.PI * clamp((t - 0.3) / 0.38)) * 0.065;
      body.stepBack = t; body.leadFoot = hand > 0 ? 1 : 0;
      body.feet[body.leadFoot] = [0.02 * envelope, 0, -0.14 * envelope];
      body.feet[1 - body.leadFoot] = [-0.02 * envelope, 0, 0.08 * envelope];
      twoHands = t > 0.18 && t < 0.88; contact = 1;
    }
    // Start from the current bounce; no one-frame hand/ball teleport into a move.
    if (move.fromBall) {
      const blend = smooth(t / 0.16);
      ball = ball.map((v, i) => mix(move.fromBall[i], v, blend));
    }
  }
  if (state.phase === 'charging' || state.follow > 0) {
    twoHands = true; contact = 1;
    const release = state.phase !== 'charging';
    const t = release ? 0.7 + (0.6 - state.follow) : state.charge;
    const [x, y, z, crouch] = keys(t, [[0, hand * 0.36, 0.9, 0.43, 0.15], [0.18, 0.12, 1.02, 0.48, 0.25], [0.4, 0.08, 1.56, 0.34, 0.18], [0.65, 0.07, 2.02, 0.28, 0.01], [0.9, 0.07, 2.02, 0.3, 0.02], [1.3, hand * 0.35, 1.0, 0.43, 0.13]]);
    ball = [x, y, z]; body.crouch = crouch; body.lean = release ? -0.025 : 0.06; body.twist = 0;
    body.stagger = 0.07;
    if (!release && state.gatherFrom) {
      const blend = smooth(state.charge / 0.18);
      ball = ball.map((v, i) => mix(state.gatherFrom[i], v, blend));
    }
  }
  state.localBall = ball; state.body = body; state.contact = contact; state.twoHands = twoHands;
  const activeHand = ball[0] >= 0 ? 0 : 1;
  const guide = [-Math.sign(ball[0] || hand) * 0.31, 0.98 - body.crouch * 0.2, 0.34];
  state.hands = [guide.slice(), guide.slice()];
  if (twoHands) state.hands = [[ball[0] + 0.10, ball[1] - 0.06, ball[2]], [ball[0] - 0.10, ball[1] - 0.06, ball[2]]];
  else state.hands[activeHand] = [ball[0], Math.max(0.64, ball[1] + 0.11), ball[2]];
  state.activeHand = activeHand; state.spin = body.turn;
}
