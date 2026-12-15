// A racing quest's race (docs/quests/racing.md): a time trial in a sports car from a start box along a fixed route
// over the real streets (the map's own route finder, city-map.js findRoute) to the finish, through glowing gates
// spaced along it, against gold, silver and bronze times. One go: inside a medal time wins with that medal; the
// bronze time running out loses it, as does straying more than 40 m off the route for 2 s or getting out of the car.
// The police are held off (traffic.js setPoliceHold) only from GO to the result, and the race can't be started by
// a player they're after, so it's no way out of a chase.

import * as THREE from 'three/webgpu';
import { log } from '../lamp-game.js';
import { findRoute } from './city-map.js';

const STEP = 5; // m between the route's samples
const GATE_EVERY = 280; // m between gates
const OFF_WARN = 25; // m off the line the warning shows
const PAINT = 0xff7a1a; // the race car
const MEDALS = [['gold', 'Gold'], ['silver', 'Silver'], ['bronze', 'Bronze']];
const GATE_HALF = 7.8; // m from the route's line to each post
const POST_H = 6.2, BEAM_H = 40; // m

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const el = (cls, parent, text) => { const e = document.createElement('div'); e.className = cls; if (text != null) e.textContent = text; parent?.appendChild(e); return e; };
export const raceTime = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const clockTime = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export class RacePlay {
  constructor({ scene, cm, notice, audio, glowColor, typeColor, mapSystem, takeCar, giveCar, policeHold, wanted, onWin, onLose }) {
    Object.assign(this, { scene, cm, notice, audio: audio || (() => null), mapSystem, takeCar, giveCar, policeHold, onWin, onLose });
    this.wanted = wanted || (() => 0); // () => the player's stars
    this.typeColor = typeColor;
    this.state = null; // null · 'idle' (set out, waiting at the start) · 'count' · 'race' · 'over'
    this.quest = null;
    this.held = false;
    this.buildMarks(glowColor);
    this.buildHud();
  }

  // the gates' look: bright enough to bloom, additive, in three strengths (the next, the one after, the finish), and
  // the start box outlined in the interact colour (docs/quests/README.md)
  buildMarks(glowColor) {
    const mat = (hex, k, opacity, side = THREE.FrontSide) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), transparent: true,
      opacity, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side });
    const looks = (hex) => ({
      solid: mat(hex, 3, 0.95), beam: mat(hex, 2.2, 0.28, THREE.DoubleSide), curtain: mat(hex, 1.6, 0.1, THREE.DoubleSide), line: mat(hex, 3, 0.8, THREE.DoubleSide)
    });
    this.looks = { next: looks(this.typeColor), later: looks(this.typeColor), finish: looks('#ffcb05') };
    for (const [k, m] of Object.entries(this.looks.later)) m.opacity *= k === 'beam' ? 0.45 : 0.35;
    this.geo = {
      post: new THREE.CylinderGeometry(0.42, 0.42, POST_H, 16),
      beam: new THREE.CylinderGeometry(0.75, 1.1, BEAM_H, 16, 1, true),
      bar: new THREE.BoxGeometry(1, 1.1, 0.3),
      curtain: new THREE.PlaneGeometry(1, 1),
      line: new THREE.PlaneGeometry(1, 1)
    };
    this.gates = [];
    const boxMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(glowColor).multiplyScalar(1.15), transparent: true, opacity: 0.5, depthWrite: false,
      side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.slotMat = boxMat;
    const g = this.slot = new THREE.Group();
    const W = 2.6, L = 5.4, T = 0.12;
    for (const [w, l, x, z] of [[W, T, 0, L / 2], [W, T, 0, -L / 2], [T, L, W / 2, 0], [T, L, -W / 2, 0]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), boxMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.05, z);
      g.add(m);
    }
    g.visible = false;
    this.scene.add(g);
  }

  // one gate: two thick posts, a beam of light up from each, a banner across between them, a faint curtain filling
  // it and a bright line across the road at its foot
  makeGate() {
    const g = new THREE.Group(), parts = {};
    const add = (key, geo) => { const m = new THREE.Mesh(geo, null); m.frustumCulled = false; m.renderOrder = 6; (parts[key] ??= []).push(m); g.add(m); return m; };
    for (const side of [-1, 1]) {
      add('solid', this.geo.post).position.set(side * GATE_HALF, POST_H / 2, 0);
      add('beam', this.geo.beam).position.set(side * GATE_HALF, POST_H + BEAM_H / 2, 0);
    }
    const bar = add('solid', this.geo.bar);
    bar.scale.x = GATE_HALF * 2 + 0.9;
    bar.position.y = POST_H - 0.4;
    const curtain = add('curtain', this.geo.curtain);
    curtain.scale.set(GATE_HALF * 2, POST_H - 1, 1);
    curtain.position.y = (POST_H - 1) / 2;
    const line = add('line', this.geo.line);
    line.scale.set(GATE_HALF * 2, 1.2, 1);
    line.rotation.x = -Math.PI / 2;
    line.position.y = 0.12;
    return { g, parts };
  }
  dress(gate, look) {
    for (const [key, list] of Object.entries(gate.parts)) for (const m of list) m.material = look[key];
  }

  buildHud() {
    const o = this.hud = el('race-hud');
    o.hidden = true;
    document.body.appendChild(o);
    this.hudTime = el('race-hud-time', o);
    this.hudGate = el('race-hud-gate', o);
    this.hudMedal = el('race-hud-medal', o);
    this.count = el('race-count');
    this.count.hidden = true;
    document.body.appendChild(this.count);
    this.warn = el('race-warn', null, 'Back on the route');
    this.warn.hidden = true;
    document.body.appendChild(this.warn);
    window.addEventListener('resize', () => { if (!this.hud.hidden) this.placeHud(); });
  }

  // the HUD at the bottom centre, just above the control hints, as the fight's health bar
  placeHud() {
    const controls = document.querySelector('.hud-bottom-center')?.getBoundingClientRect();
    this.hud.style.bottom = controls?.height ? `${Math.max(16, window.innerHeight - controls.top + 12)}px` : '';
  }

  get racing() { return this.state === 'count' || this.state === 'race'; }
  get player() { return this.cm.getActiveEntity(); }

  // the route, sampled every STEP metres: x, z, its heading and the distance along it
  buildRoute(q) {
    const raw = findRoute(q.start.x, q.start.z, q.finish.x, q.finish.z);
    // (the distance along it at each of its corners, then a sample every STEP metres)
    const cum = [0];
    for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z));
    const s = cum.at(-1), pts = [];
    for (let d = 0, j = 0; d < s; d += STEP) {
      while (j < raw.length - 2 && cum[j + 1] < d) j++;
      const a = raw[j], b = raw[j + 1], L = cum[j + 1] - cum[j], t = L > 0 ? (d - cum[j]) / L : 0;
      pts.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, s: d });
    }
    const end = raw.at(-1);
    pts.push({ x: end.x, z: end.z, s });
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      pts[i].h = Math.atan2(b.x - a.x, b.z - a.z);
    }
    this.route = pts;
    this.length = s;
    this.gateAt = [];
    for (let d = GATE_EVERY; d < s - GATE_EVERY * 0.5; d += GATE_EVERY) this.gateAt.push(d);
    this.gateAt.push(s);
    log(`[race] route ${Math.round(s)} m, ${raw.length} turns of the streets, ${this.gateAt.length} gates`);
  }

  // where along the route `s` is: x, z and heading
  at(s) {
    const r = this.route;
    if (s <= 0) return { x: r[0].x, z: r[0].z, h: r[0].h };
    const i = Math.min(r.length - 2, Math.floor(s / STEP)), a = r[i], b = r[i + 1];
    const t = Math.min(1, Math.max(0, (s - a.s) / Math.max(0.01, b.s - a.s)));
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, h: a.h + wrap(b.h - a.h) * t };
  }

  // the race set out at its start: the route, its gates and the start box outlined
  setOut(quest) {
    if (this.state && this.quest === quest) return;
    this.clearOut();
    this.quest = quest;
    this.buildRoute(quest);
    const ground = (x, z) => this.cm.getGroundHeight(x, z, 'car');
    // the start box: on the right of the route's line, the way it sets off
    const p0 = this.at(0);
    this.grid = { x: p0.x - Math.cos(p0.h) * 2, z: p0.z + Math.sin(p0.h) * 2, h: p0.h };
    this.slot.position.set(this.grid.x, ground(this.grid.x, this.grid.z), this.grid.z);
    this.slot.rotation.set(0, this.grid.h, 0);
    this.slot.visible = true;
    for (const [k, s] of this.gateAt.entries()) {
      const p = this.at(s), gate = this.makeGate();
      gate.s = s;
      gate.finish = k === this.gateAt.length - 1;
      gate.g.position.set(p.x, ground(p.x, p.z), p.z);
      gate.g.rotation.y = p.h;
      gate.g.visible = false;
      this.scene.add(gate.g);
      this.gates.push(gate);
    }
    this.mapSystem.questLine = { pts: this.route.filter((_, i) => i % 4 === 0).concat(this.route.at(-1)), color: this.typeColor };
    this.state = 'idle';
    this.clock = 0;
    log(`[race] set out at ${quest.id}`);
  }

  clearOut() {
    for (const gt of this.gates) gt.g.removeFromParent();
    this.gates = [];
    this.slot.visible = false;
    this.hud.hidden = true;
    this.count.hidden = true;
    this.warn.hidden = true;
    if (this.mapSystem.questLine) this.mapSystem.questLine = null;
    this.hold(false);
    this.state = null;
  }

  // the police held off, or back (only from GO to the result)
  hold(on) {
    if (this.held === on) return;
    this.held = on;
    this.policeHold?.(on);
  }

  // the quest stopped being followed: what's set out goes, unless it's over and being left to wind down
  leave() { if (this.state !== 'over') this.clearOut(); }

  nearStart() {
    if (this.state !== 'idle') return false;
    const p = this.player.position, m = this.cm.activeMode;
    return (m === 'person' || m === 'car') && Math.hypot(p.x - this.grid.x, p.z - this.grid.z) < (this.quest.radius ?? 5);
  }
  // near enough the start box to start, and not wanted by the police
  canStart() { return this.nearStart() && !this.wanted(); }

  // into the race car in the start box, and the countdown (the police still as they are)
  begin() {
    this.prevLook = this.takeCar?.({ kind: this.quest.car || 'sports', hex: PAINT, style: 1, nos: false }, this.grid.x, this.grid.z, this.grid.h);
    this.state = 'count';
    this.clock = 0;
    this.countShown = '';
    this.slot.visible = false;
    this.gateIndex = 0;
    this.idx = 0;
    this.off = 0;
    this.ps = 0;
    this.hud.hidden = false;
    this.placeHud();
    this.hudTime.textContent = raceTime(0);
    this.hudGate.textContent = `Gate 1 / ${this.gates.length}`;
    this.hudMedal.textContent = `Gold in ${clockTime(this.quest.medals.gold)}`;
    this.hudMedal.dataset.medal = 'gold';
    this.mapSystem.waypoint = null;
    this.showGates();
    this.notice('One go, no retries');
    log('[race] countdown');
  }

  showGates() {
    this.gates.forEach((gt, k) => {
      gt.g.visible = k === this.gateIndex || k === this.gateIndex + 1;
      this.dress(gt, gt.finish ? this.looks.finish : k === this.gateIndex ? this.looks.next : this.looks.later);
    });
    const next = this.gates[this.gateIndex];
    if (next) {
      const p = this.at(next.s);
      this.mapSystem.questMark = { x: p.x, z: p.z, color: this.typeColor };
    }
  }

  beep(high) {
    const a = this.audio?.(), ctx = a?.context;
    if (!ctx || !a.enabled || ctx.state !== 'running' || !a.mix) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square';
    o.frequency.value = high ? 880 : 440;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (high ? 0.6 : 0.25));
    o.connect(g).connect(a.mix);
    o.start(t);
    o.stop(t + 0.7);
  }

  // the best medal still in reach at time t: [key, name, seconds] or null
  medalAt(t) {
    const m = this.quest.medals;
    for (const [key, name] of MEDALS) if (t <= m[key]) return [key, name, m[key]];
    return null;
  }

  finish(won, words, medal = null) {
    if (this.state === 'over') return;
    this.state = 'over';
    this.overClock = 0;
    this.hold(false);
    this.warn.hidden = true;
    this.count.hidden = true;
    this.hud.hidden = true;
    this.mapSystem.questLine = null;
    // (the race car back to the player's own once they're done)
    if (this.prevLook) { this.giveCar?.(this.prevLook); this.prevLook = null; }
    log(`[race] ${won ? `won ${medal?.[1]}` : 'lost'} at ${raceTime(this.clock)}`);
    if (won) { this.notice(`${medal[1]} · ${raceTime(this.clock)}`); this.onWin?.({ medal: medal[0], name: medal[1], time: this.clock }); }
    else this.onLose?.(words);
  }

  update(dt) {
    if (!this.state) return;
    if (this.state === 'idle') {
      this.clock += dt;
      this.slotMat.opacity = 0.38 + 0.14 * Math.sin(this.clock * 2.4);
      return;
    }
    if (this.state === 'over') {
      this.overClock += dt;
      if (this.overClock > 4) this.clearOut();
      return;
    }
    // the next gate pulses
    this.pulse = (this.pulse || 0) + dt;
    const k = 0.75 + 0.25 * Math.sin(this.pulse * 5);
    this.looks.next.solid.opacity = 0.95 * k;
    this.looks.next.beam.opacity = 0.28 * k;
    this.looks.next.line.opacity = 0.8 * k;
    this.looks.finish.beam.opacity = 0.28 * k;

    const car = this.cm.entities.car;
    if (this.state === 'count') {
      this.clock += dt;
      // held in the start box until GO
      car.position.x = this.grid.x; car.position.z = this.grid.z; car.heading = this.grid.h;
      car.speed = 0; if ('vx' in car) { car.vx = 0; car.vz = 0; }
      const n = 3 - Math.floor(this.clock);
      const word = n > 0 ? String(n) : 'GO';
      if (word !== this.countShown) {
        this.countShown = word;
        this.count.textContent = word;
        this.count.hidden = false;
        this.count.classList.toggle('go', word === 'GO');
        this.count.style.animation = 'none';
        void this.count.offsetWidth;
        this.count.style.animation = '';
        this.beep(word === 'GO');
      }
      // GO: the race is on, and only now are the police held off
      if (this.clock >= 3) { this.state = 'race'; this.clock = 0; this.goShown = 0.8; this.hold(true); log('[race] go'); }
      return;
    }
    // racing
    this.clock += dt;
    if (this.goShown > 0 && (this.goShown -= dt) <= 0) this.count.hidden = true;
    if (this.cm.activeMode !== 'car') { this.finish(false, 'You got out of the car'); return; }
    const medal = this.medalAt(this.clock);
    if (!medal) { this.finish(false, 'Out of time for a medal'); return; }
    // the player's place along the route: the nearest sample, looked for a little behind and ahead of the last
    const pp = car.position, r = this.route;
    let best = this.idx, bestD = Infinity;
    for (let i = Math.max(0, this.idx - 10); i < Math.min(r.length, this.idx + 60); i++) {
      const d = (r[i].x - pp.x) ** 2 + (r[i].z - pp.z) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    this.idx = best;
    const lateral = Math.sqrt(bestD);
    this.ps = r[best].s;
    // off the route: warned, then lost
    this.warn.hidden = lateral < OFF_WARN;
    this.off = lateral > (this.quest.offRouteMeters ?? 40) ? this.off + dt : 0;
    if (this.off > (this.quest.offRouteSecs ?? 2)) { this.finish(false, 'You left the route'); return; }
    // through the gates in turn
    const gate = this.gates[this.gateIndex];
    if (gate && this.ps >= gate.s - STEP && lateral < 20) {
      if (gate.finish) { this.finish(true, null, medal); return; }
      this.gateIndex++;
      this.showGates();
      this.beep(false);
    }
    // the HUD: time, gates, and the best medal still in reach with the time left for it
    this.hudTime.textContent = raceTime(this.clock);
    this.hudGate.textContent = `Gate ${Math.min(this.gateIndex + 1, this.gates.length)} / ${this.gates.length}`;
    this.hudMedal.textContent = `${medal[1]} in ${clockTime(Math.max(0, medal[2] - this.clock))}`;
    this.hudMedal.dataset.medal = medal[0];
  }

  // where along the race the player is, for the quest card
  words() {
    if (this.state === 'count') return 'Get ready';
    return `Gate ${Math.min(this.gateIndex + 1, this.gates.length)} of ${this.gates.length} · ${raceTime(this.clock)}`;
  }

  dispose() {
    this.clearOut();
    this.slot.removeFromParent();
    this.hud.remove();
    this.count.remove();
    this.warn.remove();
  }
}
