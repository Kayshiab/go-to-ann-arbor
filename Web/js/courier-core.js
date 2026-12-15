// Campus Courier's rules (docs/campus-courier-design.md), with no three.js and no page: the round's five stops in
// their order, arrival within 12 m on the ground plane (any mode, so a helicopter overhead counts), the round's time
// counted only from the game's own update(dt), par and stars, and the plain data a round is kept as across a change
// of code. courier-play.js puts it in the city; Node can run it as it stands.
// Each stop stands at its building's front, a few metres off its footprint (GEO.landmarks' rings in city-geodata.js),
// at least 6 m from any road's edge and any parking lot: get-in's reach for a car is 4.2 m (5 m for one going by),
// and the courier only takes the button when nothing else is in reach, so a stop by the street could never be
// started or stopped at. (The Teleport menu's arrivals are viewpoints 45 to 90 m off, out on State St and Thayer St:
// tests/courier-core.test.mjs checks the clearance.)

export const ARRIVE_RADIUS = 12; // metres, on the ground plane: inside it (or on it) the parcel is delivered
export const DISPATCH_RADIUS = 9; // metres from the dispatch point where get-in offers "Start deliveries" (a golf tee's reach)
export const MAX_STEP = 0.25; // seconds: the most one update counts, so a hitch or a frame after a pause costs nothing
// Par for a leg: the straight line at a brisk walk, plus a little to get going. A bike or a car beats it; walking
// round buildings doesn't. (The design left fixed par times or distance-based ones open: these two numbers set it.)
export const PAR_PACE = 1.6; // m/s
export const PAR_LEG_EXTRA = 15; // seconds a leg
export const SNAPSHOT_VERSION = 1;

// Where a round starts: where the Teleport menu's Michigan Union lands the player (TELEPORT_LOCATIONS.union in
// city-config.js), across State St from the Union, 9 m back from the street's edge
export const DISPATCH = Object.freeze({ id: 'union', name: 'Michigan Union', x: 648, z: 470 });

// The five deliveries, in order: out along State St, up to North University, across the Diag and back by the museum
export const STOPS = Object.freeze([
  // inside the arcade's passage (walkable: more-landmarks.js), 18 m in from its State St arch
  { id: 'nickels', name: 'Nickels Arcade', x: 598, z: 140.2, fact: 'A glass-roofed shopping arcade from the 1910s, running from State St through to Maynard St.' },
  { id: 'hill', name: 'Hill Auditorium', x: 746, z: 28, fact: 'Opened in 1913 and designed by Albert Kahn, it is known for its acoustics.' },
  { id: 'burton', name: 'Burton Memorial Tower', x: 807, z: 16.5, fact: 'Its tower holds the Charles Baird Carillon, played from a room near the top.' },
  // the Teleport menu's own spot on the Diag, well inside the campus walks
  { id: 'diag', name: 'The Diag', x: 846, z: 284, fact: 'Students walk round the brass block M: stepping on it is said to mean failing your first exam.' },
  { id: 'umma', name: 'Museum of Art', x: 673.5, z: 424.5, fact: 'UMMA fills Alumni Memorial Hall and the glass Frankel Wing added beside it in 2009.' }
].map(Object.freeze));

// Distance on the ground plane (x, z), height left out
export function groundDistance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function hasArrived(pos, stop, radius = ARRIVE_RADIUS) {
  return !!pos && Number.isFinite(pos.x) && Number.isFinite(pos.z) && groundDistance(pos, stop) <= radius;
}

export function nearDispatch(x, z, radius = DISPATCH_RADIUS) {
  return Number.isFinite(x) && Number.isFinite(z) && groundDistance({ x, z }, DISPATCH) <= radius;
}

// Where leg i starts: the dispatch point for the first, the last stop after that
export function legStart(i) {
  return i === 0 ? DISPATCH : STOPS[i - 1];
}

export function legPar(i) {
  return groundDistance(legStart(i), STOPS[i]) / PAR_PACE + PAR_LEG_EXTRA;
}

export const ROUND_PAR = STOPS.reduce((sum, _, i) => sum + legPar(i), 0);

// 3 stars at or under par, 2 within half again as long, 1 for finishing at all
export function starsFor(total, par = ROUND_PAR) {
  if (!Number.isFinite(total) || total < 0) return 0;
  if (total <= par) return 3;
  if (total <= par * 1.5) return 2;
  return 1;
}

// One round: 'idle' until start(), 'running' through the five legs, 'finished' with its total and stars.
// update(dt, pos) is the only clock; it answers what happened this frame (null, 'delivered' or 'finished').
export class CourierRound {
  constructor() {
    this.reset();
  }

  reset() {
    this.phase = 'idle';
    this.leg = 0; // index into STOPS of the parcel being carried
    this.elapsed = 0; // seconds the round has run
    this.legElapsed = 0; // seconds this leg has run
    this.legTimes = []; // seconds each finished leg took
  }

  get running() { return this.phase === 'running'; }

  get target() { return this.running ? STOPS[this.leg] : null; }

  // Seconds under par left on this leg (below zero once it's over par; nothing fails)
  get timeLeft() { return this.running ? legPar(this.leg) - this.legElapsed : 0; }

  get total() { return this.legTimes.reduce((a, b) => a + b, 0); }

  get stars() { return this.phase === 'finished' ? starsFor(this.total) : 0; }

  start() {
    this.reset();
    this.phase = 'running';
    return this.target;
  }

  quit() {
    this.reset();
  }

  update(dt, pos) {
    if (!this.running) return null;
    if (Number.isFinite(dt) && dt > 0) {
      const step = Math.min(dt, MAX_STEP);
      this.elapsed += step;
      this.legElapsed += step;
    }
    const stop = STOPS[this.leg];
    if (!hasArrived(pos, stop)) return null;
    const legTime = this.legElapsed;
    this.legTimes.push(legTime);
    const leg = this.leg;
    if (leg === STOPS.length - 1) {
      this.phase = 'finished';
      return { type: 'finished', leg, stop, legTime, total: this.total, par: ROUND_PAR, stars: this.stars, legTimes: [...this.legTimes] };
    }
    this.leg++;
    this.legElapsed = 0;
    return { type: 'delivered', leg, stop, legTime, next: STOPS[this.leg] };
  }

  snapshot() {
    if (this.phase === 'idle') return null;
    return { version: SNAPSHOT_VERSION, phase: this.phase, leg: this.leg, elapsed: this.elapsed, legElapsed: this.legElapsed, legTimes: [...this.legTimes] };
  }

  // A round as snapshot() kept it, or null (and this round idle) when it doesn't read as one
  restore(s) {
    this.reset();
    const ok = s && s.version === SNAPSHOT_VERSION && (s.phase === 'running' || s.phase === 'finished')
      && Number.isInteger(s.leg) && s.leg >= 0 && s.leg < STOPS.length
      && [s.elapsed, s.legElapsed].every((n) => Number.isFinite(n) && n >= 0)
      && Array.isArray(s.legTimes) && s.legTimes.every((n) => Number.isFinite(n) && n >= 0)
      && s.legTimes.length === (s.phase === 'finished' ? STOPS.length : s.leg);
    if (!ok) return null;
    Object.assign(this, { phase: s.phase, leg: s.leg, elapsed: s.elapsed, legElapsed: s.legElapsed, legTimes: [...s.legTimes] });
    return this;
  }
}
