// Fight Night layer 4: the player's own bout in the ring at the Big House. On foot by the ring, F (getInNow in
// main.js offers "Fight") steps them through the ropes; the exhibition (fight-night-show.js) stands down while they
// have the ring. The rules are fight-night-rules.js; this draws them: the player's own body posed in `p.fight`
// (controllers.js perches it there), an opponent and a referee as the show's fighters are drawn, a ringside camera
// side-on to the two of them, and the bars, round and clock over the picture.
//
// Layer 5, the event: the evening's schedule (fight-night-schedule.js) opens the doors at dusk (the exhibition and
// warm-up bouts, the fans in) and holds the main event from 9 PM: a fight card of all three opponents in a row, the
// champion last, for a championship belt worn from then on. A "Fight Night tonight" word near the stadium and a mark
// on the maps (city-map.js) say when.
//
// Keys, side-on to the camera: A / D (or the arrows) back off and close in, W / S step round; Space / E punch,
// Q / C kick, Shift blocks (held), X grapples and throws. Into the ropes at a run, the next blow lands harder.
import * as THREE from 'three/webgpu';
import { smoothstep } from 'three/tsl';
import { stadiumGround } from './terrain.js';
import { STADIUM, FIELD_Y } from './stadium-shape.js';
import { PersonRig, PersonCrowd, PERSON_STYLE, PERSON_BONES } from './pedestrians.js';
import { cityUniforms } from './tsl-materials.js';
import { cheer, setCrowdOpen } from './fight-night-crowd.js';
import { gameTime, gameMoment } from './game-clock.js';
import { sunTimes } from './lighting.js';
import { save, load } from '../lamp-game.js';
import { eventPhase, eventWords } from './fight-night-schedule.js';
import { holdShow, guard, strike } from './fight-night-show.js';
import { FIGHTERS } from './fight-night-timeline.js';
import { MOVES, LEVELS, ROUND_SECONDS, newMatch, stepMatch } from './fight-night-rules.js';

const CANVAS_Y = 1.205; // feet on the ring's canvas, over the turf (fight-night-arena.js DECK)
const REACH = 6.5; // how near the middle of the ring (in its own square metres) F offers a fight: the ramp's top too
const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
// the opponent at each level: the two exhibition fighters and one met only here
const OPPONENTS = [
  { ...FIGHTERS[1], short: 'Blue Shift' },
  { ...FIGHTERS[0], short: 'Copper Comet' },
  { name: 'SAGE “NIGHTFALL” HOLLOWAY', short: 'Nightfall', color: '#9b6cff', seed: 57, female: true }
];
const ME = { color: '#ffcb05' };
// The championship belt: a gold band round the waist with a plate at the front, in the rig's own frame (+z forward),
// a little above the pelvis joint
const BELT_AT = new THREE.Vector3(0, 0.07, 0.0);
function makeBelt() {
  const gold = new THREE.MeshStandardNodeMaterial({ color: '#ffcb05', metalness: 0.85, roughness: 0.3 });
  const leather = new THREE.MeshStandardNodeMaterial({ color: '#00274c', roughness: 0.6 });
  const g = new THREE.Group();
  g.name = 'Fight Night championship belt';
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.032, 6, 28), leather);
  band.rotation.x = Math.PI / 2; band.scale.set(1, 0.8, 1);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.025, 20), gold);
  plate.rotation.x = Math.PI / 2; plate.position.set(0, 0, 0.14);
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.02), gold);
  left.position.set(0.11, 0, 0.115); left.rotation.y = 0.6;
  const right = left.clone(); right.position.x = -0.11; right.rotation.y = -0.6;
  g.add(band, plate, left, right);
  g.matrixAutoUpdate = false;
  g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.updateMatrix(); } });
  return g;
}
const TAP_KEYS = { Space: 'punch', KeyE: 'punch', KeyQ: 'kick', KeyC: 'kick', KeyX: 'grapple',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };

// the fight card, one line a bout: won, this one, or to come; the champion last
function cardLines(card, afterWin = false) {
  return OPPONENTS.map((f, i) => {
    const done = i < card.bout || (afterWin && i === card.bout);
    const mark = done ? '✓' : i === card.bout ? '▶' : ' ';
    return `${mark} ${i + 1}. ${f.short}${i === 2 ? ' (champion)' : ''}`;
  }).join('\n');
}

const CSS = `
.fn-hud{position:fixed;left:50%;top:112px;transform:translateX(-50%);display:none;gap:18px;align-items:flex-start;z-index:30;
  font:600 13px/1.2 system-ui,sans-serif;color:#fff;pointer-events:none;text-shadow:0 1px 2px #000a}
.fn-hud.show{display:flex}
.fn-side{width:min(34vw,300px)}
.fn-them{text-align:right}
.fn-name{letter-spacing:.06em;margin-bottom:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fn-bar{height:12px;background:#0009;border-radius:3px;overflow:hidden;margin-bottom:3px;border:1px solid #fff3}
.fn-bar.st{height:6px}
.fn-bar i{display:block;height:100%;width:100%;transition:width .12s}
.fn-them .fn-bar i{margin-left:auto}
.fn-bar.hp i{background:linear-gradient(90deg,#ffcb05,#ff8a3d)}
.fn-them .fn-bar.hp i{background:linear-gradient(270deg,var(--them,#30bdcf),#00274c)}
.fn-bar.st i{background:#8fd3ff}
.fn-mid{text-align:center;min-width:96px;white-space:nowrap;background:#00274ccc;border:1px solid #ffcb05;border-radius:6px;padding:4px 8px}
.fn-clock{font-size:22px;font-variant-numeric:tabular-nums}
.fn-call{position:fixed;left:50%;top:38%;transform:translate(-50%,-50%);display:none;z-index:30;pointer-events:none;
  text-align:center;color:#ffcb05;font:800 46px/1.1 system-ui,sans-serif;text-shadow:0 2px 10px #000c;white-space:pre-line}
.fn-call small{display:block;font-size:18px;font-weight:600;color:#fff;margin-top:8px}
.fn-call.show{display:block}`;

export class FightNightPlay {
  constructor({ scene, cm, cameraSystem, notice, onChange, cue, bell }) {
    this.scene = scene;
    this.cm = cm;
    this.cameraSystem = cameraSystem;
    this.notice = notice;
    this.onChange = onChange;
    this.cue = cue;
    this.bell = bell;
    this.on = null;
    this.frame = null; // built the first time it's needed (the ground has to be there to find the turf)
    this.camHook = (dt, pos, look) => this.camera(dt, pos, look);
    this.tmpBelt = new THREE.Vector3();
    // presses caught as they happen, so a tap shorter than a frame still counts (the controller's are read each frame)
    this.taps = {};
    this.event = { phase: 'closed', doors: 18 * 3600 };
    this.eventT = 0;
    this.told = ''; // the schedule's word given near the stadium (again once they've been away)
    this.champion = !!load('fightBelt');
    this.map = null; // the maps (main.js sets it once they're made): marked while the arena's open
    this.onKeyDown = (e) => {
      const action = this.on && e.isTrusted && !e.repeat && TAP_KEYS[e.code];
      if (action) this.taps[action] = true;
    };
    window.addEventListener('keydown', this.onKeyDown);
    this.buildHud();
  }

  get active() { return !!this.on; }

  build() {
    if (this.frame) return;
    const P = STADIUM.pitch;
    this.yaw = Math.PI / 2 - P.angle;
    this.turf = stadiumGround() + FIELD_Y + 0.03;
    const g = this.group = new THREE.Group();
    g.name = 'FightNightPlay';
    g.visible = false;
    this.scene.add(g);
    const frame = this.frame = new THREE.Group();
    frame.position.set(P.cx, this.turf, P.cz);
    frame.rotation.y = this.yaw;
    g.add(frame);
    frame.updateMatrixWorld(true);
    const night = smoothstep(0.7, 1.45, cityUniforms.uInteriorGlow);
    const glove = (color) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 6), new THREE.MeshStandardNodeMaterial({ color, roughness: 0.7 }));
      m.matrixAutoUpdate = false; g.add(m); return m;
    };
    const actor = (f, gloves) => {
      const root = new THREE.Object3D(); root.rotation.order = 'YXZ'; frame.add(root);
      const rig = new PersonRig({ seed: f.seed, female: f.female, girth: gloves ? 1.08 : 0.95, hair: 0.12 });
      rig.setStyle(PERSON_STYLE.CASUAL);
      const people = new PersonCrowd(1, { farDistance: Infinity, castShadow: false, outfit: f.color, backpack: false });
      for (const mesh of people.meshes) {
        mesh.name = `Fight Night ${f.short || 'referee'}`;
        mesh.material.emissiveNode = mesh.material.colorNode.mul(night.mul(0.45));
        g.add(mesh);
      }
      return { root, rig, people, gloves: gloves ? [glove(f.color), glove(f.color)] : [] };
    };
    this.opponents = OPPONENTS.map((f) => actor(f, true));
    this.referee = actor({ seed: 113, color: '#eeeeee' }, false);
    // the player's own body is theirs (controllers.js draws it); only its root and gloves are ours
    this.meRoot = new THREE.Object3D(); this.meRoot.rotation.order = 'YXZ'; frame.add(this.meRoot);
    this.myGloves = [glove(ME.color), glove(ME.color)];
    this.tmp = new THREE.Vector3();
  }

  buildHud() {
    const style = this.style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    const hud = this.hud = document.createElement('div');
    hud.className = 'fn-hud';
    hud.innerHTML = `<div class="fn-side fn-you"><div class="fn-name">YOU</div><div class="fn-bar hp"><i></i></div><div class="fn-bar st"><i></i></div></div>
      <div class="fn-mid"><div class="fn-round"></div><div class="fn-clock"></div></div>
      <div class="fn-side fn-them"><div class="fn-name"></div><div class="fn-bar hp"><i></i></div><div class="fn-bar st"><i></i></div></div>`;
    const call = this.callEl = document.createElement('div');
    call.className = 'fn-call';
    document.body.append(hud, call);
    const q = (s) => hud.querySelector(s);
    this.els = { myHp: q('.fn-you .hp i'), mySt: q('.fn-you .st i'), themHp: q('.fn-them .hp i'), themSt: q('.fn-them .st i'),
      themName: q('.fn-them .fn-name'), round: q('.fn-round'), clock: q('.fn-clock') };
    this.shown = {};
  }

  // set an element's text or width only when it changes
  put(key, el, value, width) {
    if (this.shown[key] === value) return;
    this.shown[key] = value;
    if (width) el.style.width = `${value}%`; else el.textContent = value;
  }

  say(big, small = '') {
    const key = big + '|' + small;
    if (this.shown.call === key) return;
    this.shown.call = key;
    this.callEl.classList.toggle('show', !!(big || small));
    this.callEl.innerHTML = '';
    this.callEl.append(big);
    if (small) { const s = document.createElement('small'); s.textContent = small; this.callEl.append(s); }
  }

  // ring-square metres of a world point: where it is from the middle of the ring
  toRing(x, z) {
    const dx = x - this.frame.position.x, dz = z - this.frame.position.z, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return { x: dx * c - dz * s, z: dx * s + dz * c };
  }

  // on foot by the ring (on the ramp's last steps, the apron or the floor round it): F offers a fight
  ringNear(p) {
    if (this.on || !STADIUM?.pitch) return false;
    const P = STADIUM.pitch;
    if (Math.abs(p.position.x - P.cx) > 12 || Math.abs(p.position.z - P.cz) > 12) return false;
    this.build();
    const r = this.toRing(p.position.x, p.position.z);
    return Math.max(Math.abs(r.x), Math.abs(r.z)) < REACH && Math.abs(p.position.y - this.turf - 0.6) < 2.5;
  }

  // what F offers by the ring: a warm-up bout once the doors are open, the fight card in the main event, nothing shut
  offer() { return this.event.phase === 'main' ? 'Main event' : this.event.phase === 'doors' ? 'Fight' : ''; }

  start() {
    this.build();
    this.tickEvent(1);
    if (!this.offer()) { this.notice(eventWords(this.event), 4); return; }
    const p = this.cm.entities.person;
    this.camSide = 1;
    const card = this.event.phase === 'main' ? { bout: 0 } : null;
    this.on = { m: newMatch(card ? 0 : 1), card, t: 0, prev: {}, callT: 0, callBig: '', callSmall: '', overT: 0, level: -1 };
    p.speed = p.verticalVel = 0;
    p.fight = { root: this.meRoot, pose: guard() };
    holdShow(true);
    this.group.visible = true;
    this.hud.classList.add('show');
    this.cameraSystem.override = this.camHook;
    this.cm.resetInput?.();
    this.update(0);
    this.onChange?.();
  }

  quit(words) {
    if (!this.on) return;
    const p = this.cm.entities.person;
    p.fight = null;
    if (p.rig) p.rig.placed = false;
    // back out through the ropes onto the ramp, facing up it
    const at = this.frame.localToWorld(this.tmp.set(0, 0.45, -5.6));
    p.position.copy(at);
    p.heading = this.yaw + Math.PI;
    p.speed = p.verticalVel = 0;
    this.on = null;
    holdShow(this.event.phase === 'closed');
    this.group.visible = false;
    for (const a of this.opponents) { a.people.begin(); a.people.end(); }
    this.referee.people.begin(); this.referee.people.end();
    this.hud.classList.remove('show');
    this.say('');
    if (this.cameraSystem.override === this.camHook) { this.cameraSystem.override = null; this.cameraSystem.followEntity = null; }
    if (words) this.notice(words, 3);
    this.onChange?.();
  }

  dispose() {
    if (this.on) this.quit();
    this.group?.removeFromParent();
    this.group?.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    this.hud.remove(); this.callEl.remove(); this.style.remove();
    window.removeEventListener('keydown', this.onKeyDown);
  }

  // the keys this frame: what's held, and what was pressed since the last frame
  input() {
    const k = this.cm.keys, o = this.on, prev = o.prev;
    const held = { punch: !!k.up, kick: !!k.down, grapple: !!k.lookBack, left: !!k.left, right: !!k.right };
    // side-on to the camera: toward the opponent's side of the picture closes in, forward steps away from the camera
    // (camSide -1: the camera's on the other side of the two, the opponent on the left)
    const side = this.camSide || 1;
    const inp = {
      mz: ((Number(k.right) || 0) - (Number(k.left) || 0)) * side,
      mx: ((Number(k.backward) || 0) - (Number(k.forward) || 0)) * side,
      block: !!k.boost
    };
    for (const key of Object.keys(held)) { inp[key] = (held[key] && !prev[key]) || !!this.taps[key]; prev[key] = held[key]; }
    this.taps = {};
    return inp;
  }

  update(dt) {
    this.tickEvent(dt);
    const o = this.on;
    if (!o) return;
    const cm = this.cm, p = cm.entities.person;
    if (cm.activeMode !== 'person' || p.fallen || p.onBus || p.chute) return this.quit();
    let m = o.m;
    const inp = this.input();
    // the card's opponents come in order: no choosing
    if (o.card && m.phase === 'select') inp.left = inp.right = false;
    stepMatch(m, Math.min(dt, 0.05), inp);
    o.t += dt;
    this.react(m);
    if (m.phase === 'over') {
      const card = o.card, won = m.winner === 0;
      if (card && won && card.bout < 2) {
        // a bout of the card won: Space brings on the next opponent, fresh
        if (inp.punch && o.overT > 1) { this.nextBout(); m = o.m; }
        else o.overT += dt;
      } else {
        if (card && won && !card.champion) this.crown();
        if ((o.overT += dt) > 12) return this.quit(card ? (won ? 'The Fight Night champion!' : 'Back to the ramp') : won ? 'You won at the Big House!' : 'Back to the ramp');
      }
    }
    this.draw(m, dt);
    this.hudUpdate(m, dt);
  }

  nextBout() {
    const o = this.on;
    o.card.bout++;
    o.m = newMatch(o.card.bout);
    o.m.phase = 'intro';
    o.overT = 0; o.callT = 0;
    this.bell?.(this.frame.position);
    cheer(0.8, 3);
  }

  // the card won: the belt, kept (save) and worn from now on
  crown() {
    this.on.card.champion = true;
    this.champion = true;
    save('fightBelt', { won: Date.now() });
    cheer(1, 12);
  }

  // Each half second: where the evening's schedule is (the fans in or not, the exhibition on or not, the maps'
  // mark), and the word about it once when the player comes near the stadium
  tickEvent(dt) {
    if ((this.eventT -= dt) > 0) return;
    this.eventT = 0.5;
    const { sec } = gameTime(), moment = gameMoment();
    const day = Math.floor((moment - sec * 1000) / 864e5);
    if (this.sunDay !== day) {
      this.sunDay = day;
      const set = sunTimes(moment).set;
      this.sunsetSec = set ? (set - (moment - sec * 1000)) / 1000 : undefined;
    }
    this.event = eventPhase(sec, this.sunsetSec);
    const open = this.event.phase !== 'closed';
    setCrowdOpen(open);
    if (!this.on) holdShow(!open);
    if (this.map) this.map.fightNight = open ? { main: this.event.phase === 'main' } : null;
    const cm = this.cm, at = cm.entities[cm.activeMode]?.position;
    if (!at) return;
    const d = Math.hypot(at.x - STADIUM.cx, at.z - STADIUM.cz);
    if (d > 520) this.told = '';
    else if (d < 330 && this.told !== this.event.phase && !this.on) {
      this.told = this.event.phase;
      this.notice(eventWords(this.event), 5);
    }
  }

  // After the player is drawn this frame (main.js, after controllers.js): the belt round their waist, if they've
  // won it and are on their feet out and about
  afterPlayer() {
    if (!this.champion) return;
    const cm = this.cm, p = cm.entities.person, rig = p.rig;
    const show = !!(rig?.pose && cm.activeMode === 'person' && !p.riding && !p.onBus);
    if (!this.belt) {
      if (!show) return;
      this.belt = makeBelt();
      this.scene.add(this.belt);
    }
    this.belt.visible = show;
    if (!show) return;
    const o = PERSON_BONES.PELVIS * 8, a = rig.pose, b = this.belt;
    b.quaternion.set(a[o], a[o + 1], a[o + 2], a[o + 3]);
    const s = a[o + 7];
    b.position.copy(rig.bind[PERSON_BONES.PELVIS]).add(BELT_AT).applyQuaternion(b.quaternion).multiplyScalar(s).add(this.tmpBelt.set(a[o + 4], a[o + 5], a[o + 6]));
    b.scale.setScalar(s);
    b.updateMatrix(); b.updateMatrixWorld(true);
  }

  // what this frame's events sound and look like: thuds, the bell, the crowd, and a word in the middle of the picture
  react(m) {
    const o = this.on;
    for (const e of m.events) {
      const at = this.worldOf(m.f[e.who >= 0 ? 1 - e.who : 0]);
      switch (e.kind) {
        case 'hit': this.cue?.('thud', at, e.move === 'kick' ? 0.8 : 0.5); if (e.damage >= 9 || e.boosted) cheer(0.5, 1.2); break;
        case 'block': this.cue?.('thud', at, 0.25); if (e.who === 0) this.flash('', 'Blocked, and you\u2019re off balance: don\u2019t just keep swinging'); break;
        case 'throw': this.cue?.('thud', at, 1); cheer(0.7, 2); this.flash(e.who === 0 ? 'THROWN!' : 'TAKEN DOWN!'); break;
        case 'rope': if (e.who === 0) this.flash('OFF THE ROPES!', 'Your next blow lands harder'); cheer(0.4, 1); break;
        case 'stuffed': this.flash(e.who === 0 ? 'STUFFED!' : 'COUNTERED!'); break;
        case 'tired': if (e.who === 0) this.flash('', 'Too tired: block or back off to get your breath'); break;
        case 'knockdown': this.cue?.('thud', this.worldOf(m.f[e.who]), 1); cheer(1, 4); break;
        case 'bell': this.bell?.(this.frame.position); break;
        case 'fight': this.flash('FIGHT!'); cheer(0.6, 1.5); break;
        case 'up': this.flash(e.who === 0 ? 'BACK ON YOUR FEET!' : `${OPPONENTS[m.level].short.toUpperCase()} IS UP!`); break;
        case 'over': cheer(1, 8); break;
      }
    }
    if (o.level !== m.level) { o.level = m.level; this.els.themName.textContent = OPPONENTS[m.level].name; this.hud.style.setProperty('--them', OPPONENTS[m.level].color); }
  }

  flash(big, small = '') { const o = this.on; o.callBig = big; o.callSmall = small; o.callT = 1.4; }

  worldOf(f) { return this.frame.localToWorld(new THREE.Vector3(f.x, CANVAS_Y + 1, f.z)); }

  hudUpdate(m, dt) {
    const o = this.on, [me, them] = m.f, e = this.els;
    this.put('myHp', e.myHp, Math.round(me.hp), true);
    this.put('mySt', e.mySt, Math.round(me.st), true);
    this.put('themHp', e.themHp, Math.round(them.hp), true);
    this.put('themSt', e.themSt, Math.round(them.st), true);
    const card = o.card;
    this.put('round', e.round, m.phase === 'select' ? (card ? 'MAIN EVENT' : 'FIGHT NIGHT') : card ? `BOUT ${card.bout + 1}/3 · R${m.round}` : `ROUND ${m.round} / 3`);
    const secs = Math.ceil(m.phase === 'select' ? ROUND_SECONDS : m.clock);
    this.put('clock', e.clock, `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`);
    const L = LEVELS[m.level], who = OPPONENTS[m.level];
    if (m.phase === 'select' && card) return this.say('MAIN EVENT', `${cardLines(card)}\nSpace to start  ·  F to leave`);
    if (m.phase === 'select') return this.say(`◀  ${L.name}  ▶`, `Warm-up bout vs ${who.short}  ·  A / D to choose  ·  Space to start  ·  F to leave\nThe main event is at 9 PM`);
    if (m.phase === 'intro') return this.say(`ROUND ${m.round}`, m.round === 1 ? 'Space punch · Q kick · Shift block · X throw · A/D in and out · W/S round' : '');
    if (m.phase === 'count') {
      const mine = m.down === 0;
      return this.say(String(m.count), mine ? (m.f[0].knockdowns >= 3 ? 'Three knockdowns: you can’t get up' : `Press Space again and again to get up  ${'▮'.repeat(Math.round(clamp01(m.f[0].getUp) * 10))}`) : `${who.short} is down`);
    }
    if (m.phase === 'rest') return this.say(`END OF ROUND ${m.round}`, 'Catch your breath');
    if (m.phase === 'over' && card) {
      const how = m.method === 'KO' ? 'by knockout' : 'on points';
      if (m.winner === 0 && card.bout < 2) return this.say('YOU WIN!', `Bout ${card.bout + 1} of 3: ${who.short} beaten ${how}\n${cardLines(card, true)}\nSpace for the next bout  ·  F to leave`);
      if (m.winner === 0) return this.say('CHAMPION!', `You beat all three and won the Fight Night belt\nIt's yours to wear around Ann Arbor  ·  F to leave`);
      return this.say(m.winner === 1 ? 'YOU LOSE' : 'DRAW', `The card ends at bout ${card.bout + 1}: ${m.winner === 1 ? `${who.short} wins ${how}` : 'even on points'}  ·  F to leave`);
    }
    if (m.phase === 'over') {
      const big = m.winner === 0 ? 'YOU WIN!' : m.winner === 1 ? 'YOU LOSE' : 'DRAW';
      const how = m.method === 'KO' ? 'by knockout' : 'on points';
      return this.say(big, m.winner === -1 ? `Even on points after three rounds  ·  F to leave` : `${m.winner === 0 ? 'You beat' : 'Beaten by'} ${who.short} ${how} (${L.name})  ·  F to leave`);
    }
    if (o.callT > 0) { o.callT -= dt; return this.say(o.callBig, o.callSmall); }
    this.say('');
  }

  // each fighter's pose from what they're doing in the rules
  poseOf(f, m, i, t) {
    const p = guard();
    if (m.phase === 'over' && m.winner === i) { p.hands = [[0.3, 1.95, 0], [-0.3, 1.95, 0]]; return p; }
    if (f.moving > 0.2 && !f.act) {
      const s = Math.sin(t * 11 + i);
      p.feet[0][2] += s * 0.08; p.feet[1][2] -= s * 0.08;
      p.feet[0][1] += Math.max(0, s) * 0.05; p.feet[1][1] += Math.max(0, -s) * 0.05;
    }
    if (f.act) {
      const mv = MOVES[f.act.move], a = f.act.t;
      const amt = a < mv.wind ? 0.35 * a / mv.wind : a < mv.wind + mv.active ? mix(0.35, 1, (a - mv.wind) / mv.active) : 1 - (a - mv.wind - mv.active) / mv.recover;
      if (f.act.move === 'punch') strike(p, f.act.alt, clamp01(amt));
      else if (f.act.move === 'kick') strike(p, 2, clamp01(amt));
      else {
        const u = clamp01(amt), lift = f.act.landed ? clamp01((a - mv.wind) / 0.3) : 0;
        p.hands = [[0.2, 1.2 + lift * 0.5, mix(0.3, 0.72, u)], [-0.2, 1.2 + lift * 0.5, mix(0.3, 0.72, u)]];
        p.shoulder[2] += u * 0.15;
      }
    } else if (f.block) {
      p.hands = [[0.1, 1.6, 0.16], [-0.1, 1.58, 0.16]];
      p.shoulder[2] -= 0.04;
    }
    if (f.stun > 0) p.shoulder[2] -= 0.22 * clamp01(f.stun / 0.3);
    if (f.st < 20 && !f.act) { p.hip[1] -= 0.05; p.shoulder[2] += 0.1; p.hands = p.hands.map((h) => [h[0], h[1] - 0.2, h[2]]); }
    return p;
  }

  // how far over on the canvas: 1 lying flat
  tiltOf(f, m, i) {
    if (m.phase === 'count' && m.down === i) return clamp01(m.t / 0.5);
    if (m.phase === 'over' && m.method === 'KO' && m.winner !== i) return 1; // counted out: stays down
    if (f.thrown > 0) return f.thrown > 0.3 ? 1 : f.thrown / 0.3;
    return 0;
  }

  place(root, f, tilt) {
    root.position.set(f.x, CANVAS_Y + tilt * 0.15, f.z);
    root.rotation.set(-tilt * Math.PI / 2, f.face, 0);
    root.updateMatrixWorld(true);
  }

  layDown(pose, tilt) {
    if (tilt < 0.5) return pose;
    pose.hands = [[0.55, 0.95, -0.1], [-0.55, 0.95, -0.1]];
    pose.feet = [[0.2, 0.07, 0.1], [-0.2, 0.07, -0.05]];
    return pose;
  }

  draw(m, dt) {
    const o = this.on, p = this.cm.entities.person, [me, them] = m.f;
    // the player: their own body, posed here and drawn by controllers.js
    const myTilt = this.tiltOf(me, m, 0);
    this.place(this.meRoot, me, myTilt);
    p.fight.pose = this.layDown(this.poseOf(me, m, 0, o.t), myTilt);
    this.frame.localToWorld(p.position.set(me.x, CANVAS_Y, me.z));
    p.heading = this.yaw + me.face;
    p.speed = p.verticalVel = 0;
    if (p.rig) {
      p.rig.perch(this.meRoot, p.fight.pose); // (now, so the gloves can be put on the hands this frame)
      this.myGloves.forEach((g, h) => { p.rig.handAt(h, g.position); g.updateMatrix(); g.updateMatrixWorld(true); });
    }
    // the opponent at this level (the others not drawn)
    this.opponents.forEach((a, i) => {
      a.people.begin();
      const on = i === m.level;
      if (on) {
        const tilt = this.tiltOf(them, m, 1);
        this.place(a.root, them, tilt);
        a.rig.perch(a.root, this.layDown(this.poseOf(them, m, 1, o.t), tilt));
        a.people.add(a.rig);
      }
      a.people.end();
      a.gloves.forEach((g, h) => {
        g.visible = on;
        if (on) { a.rig.handAt(h, g.position); g.updateMatrix(); g.updateMatrixWorld(true); }
      });
    });
    // the referee: off to one side of the two, or over whoever's down, counting
    const ref = this.referee, mx = (me.x + them.x) / 2, mz = (me.z + them.z) / 2;
    let ux = them.x - me.x, uz = them.z - me.z; const d = Math.hypot(ux, uz) || 1; ux /= d; uz /= d;
    const side = this.refSide ?? 1;
    // (the far side of the two from the camera, so as not to stand in its way)
    let rx = mx + uz * 1.7 * side, rz = mz - ux * 1.7 * side;
    if (Math.max(Math.abs(rx), Math.abs(rz)) > 2.6) { rx = mx + uz * 0.6; rz = mz - ux * 0.6; }
    const pose = guard();
    pose.hands = [[0.22, 0.95, 0.1], [-0.22, 0.95, 0.1]];
    if (m.phase === 'count') {
      const down = m.f[m.down];
      rx = down.x + (down.x > 0 ? -1 : 1) * 1.1; rz = down.z;
      pose.hands[0] = [0.35, 1.2 + Math.sin(m.t * Math.PI * 2) * 0.35, 0.4];
    }
    const rf = this.refPos || (this.refPos = { x: rx, z: rz });
    const k = 1 - Math.exp(-dt * 3);
    rf.x += (Math.max(-2.6, Math.min(2.6, rx)) - rf.x) * k; rf.z += (Math.max(-2.6, Math.min(2.6, rz)) - rf.z) * k;
    rf.face = Math.atan2((m.phase === 'count' ? m.f[m.down].x : mx) - rf.x, (m.phase === 'count' ? m.f[m.down].z : mz) - rf.z);
    this.place(ref.root, rf, 0);
    ref.people.begin(); ref.rig.perch(ref.root, pose); ref.people.add(ref.rig); ref.people.end();
    this.frame.updateMatrixWorld(true);
  }

  // side-on to the two fighters, from above the ring posts' tops so none stands in the way: on whichever side of them
  // it already is, so it doesn't swing round the ring each time they change places (the keys follow it: input)
  camera(dt, pos, look) {
    const o = this.on;
    if (!o) return false;
    const [me, them] = o.m.f;
    let ux = them.x - me.x, uz = them.z - me.z; const d = Math.hypot(ux, uz) || 1; ux /= d; uz /= d;
    const mx = (me.x + them.x) / 2, mz = (me.z + them.z) / 2, back = 4.4 + d * 0.8;
    const now = this.toRing(this.cameraSystem.currentPos.x, this.cameraSystem.currentPos.z);
    const lean = (now.x - mx) * -uz + (now.z - mz) * ux; // + on the player-left side, - on the other
    // the fighters turned round so the camera is now well on the other side of them: stay there
    if (lean * this.camSide < -1.5) this.camSide = -this.camSide;
    const sd = this.camSide;
    this.frame.localToWorld(pos.set(mx - uz * back * sd, CANVAS_Y + 3.1, mz + ux * back * sd));
    this.frame.localToWorld(look.set(mx, CANVAS_Y + 0.9, mz));
    return 3;
  }
}
