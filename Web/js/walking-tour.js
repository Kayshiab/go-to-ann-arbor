// The campus walking tour (docs/designs/campus-tour.md): the Tour button starts it, the player walks on foot through
// the stops in tour-stops.js in order, and a card at each tells the story behind it.
//
// Modes: idle (no tour), offer (the popup as the game opens, asking to start or resume it), walking (on the way to stop `next`), paused (left foot mode or jumped more than 50 m: walk
// back to where that happened to carry on), card (a stop's card is open), doneCard (the last card, after the final stop).
// Everything that touches the rest of the game comes in through the constructor's tools, as GolfPlay's do, so the
// tour's rules all sit here. Progress is saved by stop id, so editing the stop list can't shift a saved tour.
import { hot } from '../lamp-game.js';

const ARRIVE_M = 12; // a stop counts once the player is this close to its point
const RESUME_M = 25; // a paused tour carries on once the player is back on foot this close to where it paused
const JUMP_M = 50; // moving further than this in one frame is a teleport, not walking: the tour pauses
const ROUTE_M = 25; // the map clears its waypoint inside this (city-map.js update()): keep the two the same
const CARD_GUARD_MS = 300; // a card ignores presses this soon after it opens, so one press can't skip two cards
const FT = 3.281;

const roundFt = (m) => Math.round(m * FT / 10) * 10;

export class CampusTour {
  constructor({ stops, start, doneCard, cm, teleport, toFoot, waypoint, freezeInput, ui, save, load }) {
    this.stops = stops;
    this.start0 = start;
    this.doneCard = doneCard;
    this.cm = cm;
    this.teleport = teleport;
    this.toFoot = toFoot;
    this.waypoint = waypoint;
    this.freezeInput = freezeInput;
    this.ui = ui;
    this.save = save;
    this.load = load;
    this.mode = 'idle';
    this.next = 0;
    this.done = false;
    this.lastCard = false;
    this.pausePoint = null;
    this.lastOk = null;
    this.cardAt = 0;
    this.myWaypoint = null; // the waypoint object the tour last set, to tell it from the player's own
    this.frozen = false;
    // the card's keys: every key is the card's while it's open (Enter and Space press its button), except those held
    // with Ctrl, Cmd or Alt, which stay the browser's
    this.onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      if (e.type !== 'keydown' || e.repeat) return;
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') this.continue();
      else if (e.code === 'Escape') this.dismiss();
    };
  }

  get running() { return this.mode !== 'idle'; }
  get cardOpen() { return this.mode === 'card' || this.mode === 'doneCard' || this.mode === 'offer'; }

  /** The Tour button: start (or resume) the tour, or stop it. Ignored while a card is open. */
  toggle() {
    if (this.cardOpen) return;
    if (this.running) this.stop();
    else this.start();
  }

  /** The popup as the game opens: start the tour, or pick it up where it was left. Not once it's been walked. */
  offer() {
    if (this.running || this.done) return;
    const resuming = this.next > 0;
    this.mode = 'offer';
    this.openCard('Walking tour', resuming ? 'Pick up the walking tour?' : 'Take the walking tour?',
      resuming
        ? `You were on your way to stop ${this.next + 1} of ${this.stops.length}, ${this.stops[this.next].title}. Walk on from where you left off.`
        : `Walk ${this.stops.length} stops from the Michigan Union to the Michigan Theater, on foot, with the story behind each. ` +
          'You can start or stop it any time from the Walking tour button at the top right.',
      resuming ? 'Resume tour' : 'Start tour', 'Not now');
  }

  /** The popup's Not now (or Escape, or the pad's B): back to free play */
  dismiss() {
    if (this.mode !== 'offer') return;
    this.closeCard();
    this.mode = 'idle';
    this.updateButton();
  }

  start() {
    if (!this.toFoot()) return;
    const stop = this.stops[this.next];
    // the drop-off: the previous stop's drop point (open ground on the way here), or the start across State St
    const drop = this.next > 0 ? this.stops[this.next - 1].drop : this.start0;
    // (the heading convention of city-config.js's view(): 0 faces +z)
    const at = this.teleport(drop.x, drop.z, Math.atan2(stop.x - drop.x, stop.z - drop.z));
    const landed = at && Number.isFinite(at.x) ? at : drop;
    this.lastOk = { x: landed.x, z: landed.z };
    this.pausePoint = null;
    this.lastCard = false;
    this.myWaypoint = null; // (the teleport has cleared any waypoint)
    this.mode = 'walking';
    this.updateButton();
  }

  stop() {
    if (this.cardOpen) this.closeCard();
    if (this.myWaypoint && this.waypoint.get() === this.myWaypoint) this.waypoint.set(null);
    this.myWaypoint = null;
    this.ui.line('');
    this.mode = 'idle';
    this.persist();
    this.updateButton();
  }

  /** On foot and walking: the person, not on a bus */
  onFoot() {
    return this.cm.activeMode === 'person' && !this.cm.entities.person.onBus;
  }

  /** Each frame (main.js, for the first player only) */
  tick() {
    if (this.mode !== 'walking' && this.mode !== 'paused') return;
    const p = this.cm.entities.person.position;
    if (this.mode === 'walking') {
      // left the walk: in a vehicle or on a bus, or a jump no walk could make (Teleport, a tap on the map)
      if (!this.onFoot() || Math.hypot(p.x - this.lastOk.x, p.z - this.lastOk.z) > JUMP_M) {
        this.pause(this.lastOk);
        return;
      }
      this.lastOk = { x: p.x, z: p.z };
      const stop = this.stops[this.next];
      const d = Math.hypot(p.x - stop.x, p.z - stop.z);
      this.ensureWaypoint(stop);
      this.ui.line(`Next: ${stop.title} · ${roundFt(d)} ft`);
      if (d < ARRIVE_M) this.arrive();
      return;
    }
    // paused: the route points back to where the walk was left, and the tour carries on from there
    const back = this.pausePoint;
    this.ensureWaypoint(back);
    this.ui.line(`Tour paused: walk back to the route marker · ${roundFt(Math.hypot(p.x - back.x, p.z - back.z))} ft`);
    if (this.onFoot() && Math.hypot(p.x - back.x, p.z - back.z) < RESUME_M) {
      this.lastOk = { x: p.x, z: p.z };
      this.mode = 'walking';
    }
  }

  /** The map's waypoint on `t`, unless the player has set one of their own or is already close (the map would clear it) */
  ensureWaypoint(t) {
    const w = this.waypoint.get();
    if (w && w !== this.myWaypoint) return;
    const p = this.cm.entities.person.position;
    if (Math.hypot(p.x - t.x, p.z - t.z) < ROUTE_M) return;
    if (!w || w.x !== t.x || w.z !== t.z) {
      this.myWaypoint = { x: t.x, z: t.z, name: t.title || 'Tour' };
      this.waypoint.set(this.myWaypoint);
    }
  }

  // (the tour's own waypoint is kept: the next ensureWaypoint moves it to the pause point)
  pause(at) {
    this.mode = 'paused';
    this.pausePoint = { x: at.x, z: at.z };
  }

  arrive() {
    const stop = this.stops[this.next];
    this.mode = 'card';
    this.openCard(`Stop ${this.next + 1} of ${this.stops.length}`, stop.title, stop.text);
    // saved as the card opens, so a reload on a card loses nothing
    if (this.next === this.stops.length - 1) {
      this.lastCard = true;
      this.done = true;
      this.next = 0;
    } else {
      this.lastCard = false;
      this.next += 1;
    }
    this.persist();
  }

  openCard(step, title, text, buttonText = 'Continue', secondText = null) {
    this.cardAt = performance.now();
    this.ui.showCard(step, title, text, buttonText, secondText);
    if (!this.frozen) {
      this.frozen = true;
      window.addEventListener('keydown', this.onKey, true);
      window.addEventListener('keyup', this.onKey, true);
      this.freezeInput(true);
    }
  }

  closeCard() {
    this.ui.hideCard();
    if (this.frozen) {
      this.frozen = false;
      window.removeEventListener('keydown', this.onKey, true);
      window.removeEventListener('keyup', this.onKey, true);
      this.freezeInput(false);
    }
  }

  /** The card's button (a click, Enter or Space, the pad's A) */
  continue() {
    if (!this.cardOpen || performance.now() - this.cardAt < CARD_GUARD_MS) return;
    if (this.mode === 'offer') { this.closeCard(); this.mode = 'idle'; this.start(); return; }
    if (this.mode === 'doneCard') { this.stop(); return; }
    if (this.lastCard) {
      this.mode = 'doneCard';
      const n = this.stops.length;
      this.openCard(`${n} of ${n} stops`, this.doneCard.title, this.doneCard.text, 'Finish');
      this.updateButton();
      return;
    }
    this.closeCard();
    this.mode = 'walking';
  }

  onReset() {
    if (this.running) this.stop();
  }

  dispose() {
    if (this.frozen) this.closeCard();
    this.ui.line('');
  }

  persist() {
    try { this.save('tour', { v: 1, nextId: this.stops[this.next].id, done: this.done }); } catch { /* storage may be off */ }
  }

  restore() {
    let saved = null;
    try { saved = this.load('tour'); } catch { /* storage may be off */ }
    const i = saved && saved.v === 1 && typeof saved.done === 'boolean' ? this.stops.findIndex((s) => s.id === saved.nextId) : -1;
    if (i >= 0) { this.next = i; this.done = saved.done; } else { this.next = 0; this.done = false; }
    this.updateButton();
  }

  buttonLabel() {
    if (this.running) return 'Stop walking tour';
    return this.next > 0 ? 'Resume walking tour' : 'Walking tour';
  }

  updateButton() {
    this.ui.button(this.buttonLabel(), this.done);
  }
}

hot(import.meta).accept();
