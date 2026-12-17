// The gameplay clock advances even when a lighting preset holds the town's hour still.
// Each state has a fixed duration, so a slow frame cannot skip the end of a count or stall the show.
const FIGHTERS = [
  { name: 'MARA “COPPER COMET” VALE', color: '#ef783e', seed: 41, female: true },
  { name: 'ION “BLUE SHIFT” REED', color: '#30bdcf', seed: 82, female: false }
];
const STATES = [
  ['entranceA', 28], ['entranceB', 28], ['circle', 6], ['exchange', 24],
  ['knockdown', 1], ['count', 8], ['recover', 3], ['rally', 18],
  ['finish', 1], ['finalCount', 10], ['winner', 8], ['exit', 28], ['interval', 5]
];
const SHOW_DURATION = STATES.reduce((sum, [, seconds]) => sum + seconds, 0);
function showState(elapsed) {
  const cycle = Math.floor(Math.max(0, elapsed) / SHOW_DURATION);
  let t = Math.max(0, elapsed) % SHOW_DURATION;
  for (const [name, duration] of STATES) {
    if (t < duration) return { name, t, duration, cycle, key: `${cycle}:${name}` };
    t -= duration;
  }
}
export { FIGHTERS, STATES, SHOW_DURATION, showState };
