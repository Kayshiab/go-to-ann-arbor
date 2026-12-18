// Fight Night layer 5: the evening's schedule on the game clock (game-clock.js: Ann Arbor's real time under "Now",
// a preset's hour otherwise, the Night button's 23:00 among them). Doors open at dusk (sunset, but by 8:30 PM at the
// latest, so a summer night still has a warm-up before the main event), the main event at 9 PM, and the arena shut
// at 1 AM until the next dusk. Kept free of drawing so tests/fight-night-schedule.test.mjs can walk a whole day.

const MAIN_EVENT = 21 * 3600;
const LAST_DOORS = 20.5 * 3600;
const CLOSE = 1 * 3600;

// the phase at `sec` seconds after local midnight, with sunset at `sunsetSec`:
//   closed (after 1 AM until the doors), doors (exhibition, warm-up bouts), main (the fight card)
function eventPhase(sec, sunsetSec = 18 * 3600) {
  const doors = Math.min(Number.isFinite(sunsetSec) ? sunsetSec : 18 * 3600, LAST_DOORS);
  if (sec >= MAIN_EVENT || sec < CLOSE) return { phase: 'main', doors };
  if (sec >= doors) return { phase: 'doors', doors };
  return { phase: 'closed', doors };
}

// "5:03 PM" from seconds after midnight
function clockWords(sec) {
  const m = Math.round(sec / 60) % 1440, h = Math.floor(m / 60), mm = m % 60;
  return `${(h + 11) % 12 + 1}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

// what the "Fight Night tonight" message says near the stadium in each phase
function eventWords({ phase, doors }) {
  if (phase === 'closed') return `Fight Night tonight at the Big House · doors ${clockWords(doors)}, main event 9:00 PM`;
  if (phase === 'doors') return 'Fight Night at the Big House · doors are open, main event at 9:00 PM';
  return 'Fight Night main event is on · walk up to the ring and press F';
}

export { MAIN_EVENT, CLOSE, eventPhase, eventWords, clockWords };
