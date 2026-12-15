// Talking with people on the street: on foot, walk up to someone in the crowd (pedestrian-system.js) and they speak
// up by themselves, no key to press. They stop, turn to face the player and say a few short lines in a speech bubble
// over their head, picked by where they are, what they're doing (out for a run, walking the dog, sitting at a patio table or on a bench, on
// the Border to Border Trail), the hour, the weather and the season (street-life.js LIFE). Each line
// stays up long enough to read and the next follows; walking off ends it, and they go on their way. A runner speaks
// one line going by. So a walk down a busy sidewalk isn't one stop after another: after a talk a moment passes
// (PAUSE) before anyone else speaks up, and someone who has spoken doesn't again for QUIET seconds.
// Nothing new is drawn and nobody new is made: it picks one of the people already out, and the bubble is one HTML
// element, so it costs the same on every tier.
import * as THREE from 'three/webgpu';
import { asset, hot, log } from '../lamp-game.js';
import { districtAt } from './city-config.js';
import { LIFE } from './street-life.js';

// how near the player comes before someone speaks up (m): someone within FRONT right ahead first, else anyone within
// REACH; and how far off the player may wander before it's over
const REACH = 1.4, FRONT = 1.8, LEAVE = 4.5, LEAVE_RUNNER = 12;
// seconds after a talk before anyone else speaks up, and before the same person does again; how often to look; and
// not while the player goes by faster than FAST (m/s: running on foot tops out near 8)
const PAUSE = 4, QUIET = 90, LOOK = 0.25, FAST = 5;
const RUNNER_SPEED = 2.4; // (m/s: pedestrian-system.js gives runners 2.6 and up)
// a line is up long enough to read: a base and a little per character, and never longer than MAX_SECS
const BASE_SECS = 2.2, PER_CHAR = 0.055, MAX_SECS = 7;
const RECENT = 30; // lines not said again until this many others have been
const RECENT_DIALOGUES = 3; // and the file's dialogues until this many others have been
const MADE_UP = 2; // a talk put together from the lists, weighed against the matching dialogues' weights (1 each by default)
const AGAIN_SECS = 600;

// --- what they say -------------------------------------------------------------------------------------------------
// The lines are in data/street-talk.json (its "_how" says how to write them), read as the city opens; until then, or
// if the file can't be read or isn't valid JSON, these few. A list missing or empty in the file falls back the same way.
const FALLBACK = {
  greet: { morning: ['Morning!'], day: ['Hi there!'], evening: ['Evening!'], night: ['Oh, hi.'] },
  again: ['Oh, hi again.'], bye: ['Take care!', 'See you around.'], runner: ['Can\'t stop, on a run!'],
  places: { neighborhood: ['Nice day for a walk.', 'Welcome to Ann Arbor!'] }
};
let TALK = FALLBACK;
// a list of non-empty strings from whatever the file holds there (anything else is skipped), the first of `vs` that has one
const strings = (v) => (Array.isArray(v) ? v.filter((s) => typeof s === 'string' && s.trim()) : []);
const list = (...vs) => { for (const v of vs) { const l = strings(v); if (l.length) return l; } return []; };
async function loadLines() {
  try {
    const data = JSON.parse(new TextDecoder().decode(await asset('data/street-talk.json')));
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('not a { ... } object');
    TALK = data;
    log(`[talk] street-talk.json: ${Array.isArray(data.dialogues) ? data.dialogues.length : 0} dialogues, ${strings(data.anywhere).length} lines for anywhere`);
  } catch (e) {
    log(`[talk] street-talk.json: ${e?.message || e}; using a few built-in lines`);
  }
}
const loaded = loadLines();

const recent = [];
const pickFrom = (lines) => {
  const fresh = lines.filter((s) => !recent.includes(s));
  const s = (fresh.length ? fresh : lines)[Math.floor(Math.random() * (fresh.length || lines.length))];
  recent.push(s);
  if (recent.length > RECENT) recent.shift();
  return s;
};

// what's around them: the kind of person (a dialogue's "who") and the weather (its "weather")
const whoOf = (p) => (p.speed >= RUNNER_SPEED ? 'runner' : p.dog ? 'dog' : p.seat ? (p.seat.y != null ? 'patio' : 'bench')
  : p.trail ? (p.route?.b2b ? 'trail' : 'park') : 'walker');
const weatherNow = () => (LIFE.rain ? 'rain' : LIFE.snow ? 'snow' : LIFE.tempF != null && LIFE.tempF < 32 ? 'cold'
  : LIFE.tempF != null && LIFE.tempF > 84 ? 'hot' : 'clear');
const inHours = (h, [a, b]) => (a <= b ? h >= a && h < b : h >= a || h < b);
const given = (v) => Array.isArray(v) && v.length > 0;

// one of the file's dialogues whose filters all match, or null: each by its weight against MADE_UP for a talk put
// together from the lists; a runner only gets those that name "runner"; the last few told left out while another
// matches
const recentDialogues = [];
function dialogueFor(district, who) {
  const h = LIFE.hour, weather = weatherNow();
  let matches = [];
  for (const d of Array.isArray(TALK.dialogues) ? TALK.dialogues : []) {
    const lines = strings(d?.lines);
    if (!lines.length) continue;
    if (given(d.places) && !d.places.includes(district)) continue;
    if (given(d.who) ? !d.who.includes(who) : who === 'runner') continue;
    if (Array.isArray(d.hours) && d.hours.length === 2 && d.hours.every(Number.isFinite) && !inHours(h, d.hours)) continue;
    if (given(d.months) && !d.months.includes(LIFE.month)) continue;
    if (given(d.weather) && !d.weather.includes(weather)) continue;
    const weight = Number.isFinite(d.weight) ? Math.max(0, d.weight) : 1;
    if (weight > 0) matches.push([d, lines, weight]);
  }
  if (matches.some(([d]) => !recentDialogues.includes(d))) matches = matches.filter(([d]) => !recentDialogues.includes(d));
  let roll = Math.random() * matches.reduce((sum, [, , weight]) => sum + weight, MADE_UP);
  for (const [d, lines, weight] of matches) {
    if ((roll -= weight) >= 0) continue;
    recentDialogues.push(d);
    if (recentDialogues.length > RECENT_DIALOGUES) recentDialogues.shift();
    return lines;
  }
  return null;
}

// The lines for this person here and now: one of the file's dialogues, or put together: a greeting with one line
// about what they're doing or where (or one of "anywhere"), perhaps a second about the weather, the season, where
// they are or "anywhere", and goodbye. A runner says one line, going by.
function scriptFor(p, x, z, again) {
  const district = districtAt(x, z), who = whoOf(p);
  const told = dialogueFor(district, who);
  if (told) return told;
  if (who === 'runner') return [pickFrom(list(TALK.runner, FALLBACK.runner))];
  const h = LIFE.hour, m = LIFE.month;
  const part = h >= 5 && h < 11 ? 'morning' : h >= 11 && h < 17 ? 'day' : h >= 17 && h < 21.5 ? 'evening' : 'night';
  const own = strings(TALK[who]);
  const place = list(TALK.places?.[district], TALK.places?.neighborhood, FALLBACK.places.neighborhood);
  const anywhere = strings(TALK.anywhere);
  const first = anywhere.length && Math.random() < 0.3 ? anywhere : own.length && Math.random() < 0.7 ? own : place;
  const weather = weatherNow();
  const extra = [weather === 'clear' ? [] : strings(TALK.weather?.[weather])];
  if (LIFE.weekday === 6 && m >= 9 && m <= 11) extra.push(strings(TALK.season?.football));
  extra.push(strings(TALK.season?.[m >= 9 && m <= 11 ? 'fall' : m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'spring' : 'summer']));
  extra.push(first === place ? (own.length ? own : place) : place, anywhere);
  const pools = extra.filter((l) => l.length && l !== first);
  const greet = again ? list(TALK.again, TALK.greet?.[part], FALLBACK.again) : list(TALK.greet?.[part], FALLBACK.greet[part]);
  const lines = [`${pickFrom(greet)} ${pickFrom(first)}`];
  if (pools.length && Math.random() < 0.75) lines.push(pickFrom(pools[Math.floor(Math.random() * pools.length)]));
  lines.push(pickFrom(list(TALK.bye, FALLBACK.bye)));
  return lines;
}
const secsFor = (line) => Math.min(MAX_SECS, BASE_SECS + line.length * PER_CHAR);

// --- the talk ------------------------------------------------------------------------------------------------------
class StreetTalk {
  /**
   * @param {object} o - cm (controllers.js ControllerManager), traffic (traffic.js: its pedTalk), camera() (the view
   *   drawn), canvas (the renderer's), split() (split screen drawn: player one's view is the left half), busy() (golf
   *   or fishing under way)
   */
  constructor({ cm, traffic, camera, canvas, split = () => false, busy = () => false }) {
    Object.assign(this, { cm, traffic, camera, canvas, split, busy });
    this.who = null;
    this.lines = [];
    this.line = -1;
    this.left = 0;
    // when each of the crowd was last talked to: within AGAIN_SECS it's 'hi again' (the crowd is a pool, and one gone
    // home and out again is someone else, so it's forgotten after that)
    this.met = new WeakMap();
    this.wait = 0; // seconds till anyone may speak up (PAUSE after a talk), and till the next look for someone (LOOK)
    this.look = 0;
    this.at = new THREE.Vector3();
    this.el = document.getElementById('talk-bubble');
    if (!this.el) {
      this.el = document.createElement('div');
      this.el.id = 'talk-bubble';
      this.el.className = 'talk-bubble';
      this.el.setAttribute('role', 'status');
      document.body.appendChild(this.el);
    }
    this.el.classList.remove('show');
  }

  get active() { return !!this.who; }

  // who speaks up to the player now (or null): the one right ahead within FRONT, else anyone within REACH; not someone
  // who has spoken in the last QUIET seconds
  find(person) {
    const api = this.traffic.pedTalk;
    if (!api) return null;
    const pos = person.position, fx = Math.sin(person.heading), fz = Math.cos(person.heading);
    const now = performance.now() / 1000;
    const quiet = (p) => now - (this.met.get(p) ?? -Infinity) < QUIET;
    return api.find(pos.x, pos.z, fx, fz, FRONT, true, quiet) || api.find(pos.x, pos.z, fx, fz, REACH, false, quiet);
  }

  // the player on foot and free to be spoken to (not golfing, fishing, on the full map, sitting, swinging, on a bus,
  // swimming, down or falling)
  free(person) {
    return this.cm.activeMode === 'person' && !this.busy() && !person.fallen && !person.chute && !person.sitting
      && !person.swing && !person.onBus && !person.swimming;
  }

  inReach(person) {
    const p = this.who;
    if (!p || !p.placed || p.ragdoll) return false;
    const pos = person.position;
    return Math.hypot(p.x - pos.x, p.z - pos.z) < (p.speed >= RUNNER_SPEED ? LEAVE_RUNNER : LEAVE);
  }

  // someone speaks up: a new talk (or, the same one, its next line)
  talkTo(p) {
    if (p === this.who) { this.next(); return; }
    this.stop();
    const pos = this.cm.entities.person.position;
    const now = performance.now() / 1000;
    const again = now - (this.met.get(p) ?? -Infinity) < AGAIN_SECS;
    this.met.set(p, now);
    this.who = p;
    this.lines = scriptFor(p, pos.x, pos.z, again);
    this.line = -1;
    log(`[talk] ${p.speed >= RUNNER_SPEED ? 'a runner' : p.dog ? 'a dog walker' : p.seat ? 'someone sitting' : 'a passerby'} in ${districtAt(p.x, p.z)}`);
    this.next();
  }

  next() {
    if (!this.who) return;
    this.line++;
    if (this.line >= this.lines.length) { this.stop(); return; }
    const text = this.lines[this.line];
    this.el.textContent = text;
    this.el.classList.add('show');
    this.left = secsFor(text);
  }

  stop() {
    if (this.who) { this.traffic.pedTalk?.release(this.who); this.wait = PAUSE; }
    this.who = null;
    this.lines = [];
    this.line = -1;
    this.el.classList.remove('show');
  }

  update(dt) {
    const p = this.who;
    const cm = this.cm, person = cm.entities.person;
    if (!p) {
      // a quarter second at a time, once the pause after the last talk is over: anyone near enough speaks up
      this.wait = Math.max(0, this.wait - dt);
      this.look -= dt;
      if (this.wait > 0 || this.look > 0) return;
      this.look = LOOK;
      if (!this.free(person) || Math.abs(person.speed ?? 0) > FAST) return;
      const who = this.find(person);
      if (who) this.talkTo(who);
      return;
    }
    if (!this.free(person) || !this.inReach(person)) {
      if (!p.placed) this.met.delete(p);
      this.stop();
      return;
    }
    this.left -= dt;
    if (this.left <= 0) { this.next(); if (!this.who) return; }
    // still stopped and facing the player while the talk lasts
    this.traffic.pedTalk.hold(p, person.position.x, person.position.z, this.left + 0.6);
    this.place(p);
  }

  // the bubble over their head, where the view (player one's half in split screen) shows it
  place(p) {
    const cam = this.camera();
    const rig = p.rig;
    this.at.set(p.x, (rig.pelvisY || 0) + 0.95 * (rig.s || 1), p.z).project(cam);
    const box = this.canvas.getBoundingClientRect();
    const w = this.split() ? box.width / 2 : box.width;
    const behind = this.at.z > 1 || Math.abs(this.at.x) > 1.2 || Math.abs(this.at.y) > 1.2;
    const x = box.left + (this.at.x * 0.5 + 0.5) * w;
    const y = box.top + (0.5 - this.at.y * 0.5) * box.height;
    const margin = Math.min(180, w * 0.3);
    this.el.style.left = `${Math.max(box.left + margin, Math.min(box.left + w - margin, x)).toFixed(1)}px`;
    this.el.style.top = `${Math.max(box.top + 120, y - 10).toFixed(1)}px`;
    this.el.style.visibility = behind ? 'hidden' : '';
  }
}

export { StreetTalk, scriptFor, loaded };

hot(import.meta).accept();
