// A combat quest's fight (docs/quests/combat.md): two students shoving each other with a ring of onlookers round
// them; the player steps in and they turn on them, then their friends from the ring, wave by wave. The fist
// mechanics: a punch (J, F or the controller's X) hits the nearest one in front within reach; before one of them
// punches a red warning shows over their head on screen (at the screen's edge, pointing, when they're off it), and a
// parry (K or the controller's B) while it shows blocks it and staggers them (the next punch does double); a parry
// with nothing coming leaves the player open for a moment, and a punch that isn't parried takes a fifth of the
// player's health. Knocked down, they go limp (the pedestrians' own ragdoll) and stay down until it's over; with no
// health left the player is.
// Every punch is felt: a synthesized thump and slap, a puff of smoke where it lands, the puncher lunging and
// twisting into it, the one hit snapped back, and the camera shaken.

import * as THREE from 'three/webgpu';
import { log, rumble } from '../lamp-game.js';
import { PersonCrowd, PersonRig, PEDESTRIAN_DIVE_DURATION } from './pedestrians.js';

const ONLOOKERS = 5;
const REACH = 1.8; // m a punch reaches, the player's or theirs
const ENGAGE = 1.2; // m an attacker closes to
const CIRCLE = 3.4; // m the others wait at
const AT_ONCE = 3; // attackers at a time; the rest circle and wait
const OUT = 0.07; // s a punch takes to snap out
const HOLD = 0.05; // s it stays out
const BACK = 0.16; // s it takes to come back
const PLAYER_RECOVER = 0.35; // s after the player's punch before the next
const WHIFF_OPEN = 0.5; // s the player is open after a parry at nothing
const STAGGER = 0.9; // s a parried attacker reels
const RECOVER = 0.3; // s an attacker takes after a punch
const AGAIN = [0.35, 0.75]; // s after that before they wind up again
const LUNGE = 4.2; // m/s a puncher steps in while the punch goes out
const ARENA = 40; // m from the middle the player can go before the fight's lost
const SPAWN_RANGE = 140; // m from the middle the scene is set when the quest is followed
const HEAD = 2 * 8; // the head bone's place in a rig's pose (pedestrians.js: quaternion, then translation)

const hash = (n) => { const s = Math.sin(n * 127.1 + 31.7) * 43758.5453; return s - Math.floor(s); };
const ease = (v, to, rate, dt) => v + (to - v) * Math.min(1, rate * dt);
const turnTo = (a, b, rate, dt) => {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * Math.min(1, rate * dt);
};
// a punch's reach t seconds after it was thrown: snapped out, held, drawn back
const reachAt = (t) => (t < 0 ? 0 : t < OUT ? t / OUT : t < OUT + HOLD ? 1 : Math.max(0, 1 - (t - OUT - HOLD) / BACK));

// a soft round puff, white in the middle fading to nothing, for the smoke
function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const div = (cls, parent) => { const e = document.createElement('div'); e.className = cls; parent?.appendChild(e); return e; };

export class FightPlay {
  constructor({ scene, cm, camera, notice, audio, glowColor, onWin, onLose }) {
    this.scene = scene;
    this.cm = cm;
    this.camera = camera; // () => the camera drawn through
    this.notice = notice;
    this.audio = audio || (() => null); // () => the city's audio system (audio-system.js): its context and mix
    this.onWin = onWin;
    this.onLose = onLose;
    this.quest = null;
    this.state = null; // null: nothing set out · 'idle': the fight before the player steps in · 'fight' · 'over'
    this.people = [];
    this.crowd = new PersonCrowd(2 + ONLOOKERS, { farDistance: 45 });
    for (const m of this.crowd.meshes) { m.visible = false; this.scene.add(m); }
    this.ground = (o, x, z) => this.cm.personFloor(x, z);
    this.playerFist = { guard: 0, l: 0, r: 0, block: 0, flinch: 0 };
    this.buildRing(glowColor);
    this.buildSmoke();
    this.buildOverlay();
  }

  // the faint ring round the two before it starts, in the quests' interact colour (docs/quests/README.md)
  buildRing(glowColor) {
    this.ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(glowColor).multiplyScalar(1.15), transparent: true, opacity: 0.4,
      depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(2.55, 2.62, 72), this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.ring.renderOrder = 5;
    this.scene.add(this.ring);
  }

  // puffs of smoke where punches land: a pool of soft round cards turned to the camera, each growing and fading
  buildSmoke() {
    this.puffTex = puffTexture();
    this.puffGeo = new THREE.PlaneGeometry(1, 1);
    this.puffs = Array.from({ length: 24 }, () => {
      const m = new THREE.Mesh(this.puffGeo, new THREE.MeshBasicMaterial({ map: this.puffTex, transparent: true, depthWrite: false, fog: false, opacity: 0 }));
      m.visible = false;
      m.frustumCulled = false;
      m.renderOrder = 8;
      this.scene.add(m);
      return { m, t: 1, life: 0.5, vx: 0, vy: 0, vz: 0, s0: 0.2, s1: 0.8, a: 0.7 };
    });
    this.nextPuff = 0;
  }

  smoke(x, y, z, big = 1, pale = false) {
    for (let k = 0; k < 4; k++) {
      const p = this.puffs[this.nextPuff++ % this.puffs.length], r = hash(this.nextPuff * 3.7);
      p.t = 0;
      p.life = 0.35 + 0.25 * r;
      p.vx = (hash(this.nextPuff * 1.3) - 0.5) * 1.6 * big;
      p.vy = 0.4 + r * 0.6;
      p.vz = (hash(this.nextPuff * 2.9) - 0.5) * 1.6 * big;
      p.s0 = 0.12 * big;
      p.s1 = (0.72 + 0.5 * r) * big;
      p.a = pale ? 0.42 : 0.88;
      p.m.material.color.setScalar(pale ? 0.95 : 0.78 + 0.15 * r);
      p.m.position.set(x, y, z);
      p.m.visible = true;
    }
  }

  updateSmoke(dt) {
    const cam = this.camera?.();
    for (const p of this.puffs) {
      if (!p.m.visible) continue;
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) { p.m.visible = false; continue; }
      p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
      p.vx *= 1 - 4 * dt; p.vz *= 1 - 4 * dt;
      p.m.scale.setScalar(p.s0 + (p.s1 - p.s0) * (1 - (1 - k) ** 3));
      p.m.material.opacity = p.a * (1 - k) ** 1.5;
      if (cam) p.m.quaternion.copy(cam.quaternion);
    }
  }

  // what's drawn over the screen in a fight: the player's health bar at the top, and over each attacker their health
  // and, while a punch of theirs winds up, the red warning
  buildOverlay() {
    const o = this.overlay = div('qf-overlay');
    o.hidden = true;
    document.body.appendChild(o);
    const bar = this.healthBar = div('qf-health', o);
    div('qf-health-label', bar).textContent = 'Health';
    this.healthSegs = div('qf-health-segs', bar);
    this.flash = div('qf-flash', o);
    this.v = new THREE.Vector3();
    window.addEventListener('resize', () => { if (!this.overlay.hidden) this.placeHealth(); });
  }

  // the health bar at the bottom centre, just above the control hints and mode switch, wherever this layout has them
  placeHealth() {
    const controls = document.querySelector('.hud-bottom-center')?.getBoundingClientRect();
    this.healthBar.style.bottom = controls?.height ? `${Math.max(16, window.innerHeight - controls.top + 12)}px` : '';
  }

  drawHealth() {
    const of = this.quest?.playerHealth ?? 5;
    if (this.healthSegs.childElementCount !== of) this.healthSegs.replaceChildren(...Array.from({ length: of }, () => div('qf-seg')));
    [...this.healthSegs.children].forEach((s, i) => s.classList.toggle('lost', i >= this.health));
  }

  // where a point in the city is on the screen: { x, y } in pixels, `off` when it's off the screen or behind the
  // camera (then x, y are held at the screen's edge in its direction, and `angle` points to it)
  toScreen(x, y, z) {
    const cam = this.camera?.();
    if (!cam) return null;
    const v = this.v.set(x, y, z).project(cam);
    const W = window.innerWidth, H = window.innerHeight;
    let sx = v.x, sy = v.y;
    const behind = v.z > 1;
    if (behind) { sx = -sx; sy = -sy; }
    const off = behind || Math.abs(sx) > 0.94 || Math.abs(sy) > 0.9;
    if (off) {
      const k = Math.max(Math.abs(sx) / 0.88, Math.abs(sy) / 0.8, 1e-3);
      sx /= k; sy /= k;
      if (behind && Math.abs(sx) < 0.2 && Math.abs(sy) < 0.2) sy = -0.8; // (right behind: at the foot of the screen)
    }
    return { x: (sx + 1) * 0.5 * W, y: (1 - sy) * 0.5 * H, off, angle: Math.atan2(-sy, sx) };
  }

  // a synthesized punch: a low thump falling in pitch under a short slap of noise (`kind`: 'hit', 'heavy', 'block',
  // 'whoosh')
  sound(kind, at) {
    const a = this.audio?.(), ctx = a?.context;
    if (!ctx || !a.enabled || ctx.state !== 'running' || !a.mix) return;
    const pp = this.player.position, far = at ? Math.hypot(at.x - pp.x, at.z - pp.z) : 0;
    const vol = Math.max(0.15, 1 - far / 25);
    const t = ctx.currentTime;
    if (!this.noise) {
      const b = ctx.createBuffer(1, ctx.sampleRate * 0.4, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noise = b;
    }
    const out = ctx.createGain();
    out.gain.value = vol;
    out.connect(a.mix);
    const env = (node, peak, attack, decay) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
      node.connect(g).connect(out);
      return g;
    };
    const noise = (type, freq, q, peak, attack, decay, sweepTo) => {
      const n = ctx.createBufferSource();
      n.buffer = this.noise;
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
      if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + attack + decay);
      env(n.connect(f), peak, attack, decay);
      n.start(t); n.stop(t + attack + decay + 0.05);
    };
    if (kind === 'whoosh') { noise('bandpass', 600, 1.2, 0.25, 0.04, 0.14, 2400); return; }
    if (kind === 'block') {
      noise('bandpass', 2600, 3, 0.7, 0.002, 0.07);
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(260, t + 0.08);
      env(o, 0.35, 0.002, 0.09); o.start(t); o.stop(t + 0.15);
      return;
    }
    const heavy = kind === 'heavy';
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(heavy ? 130 : 160, t); o.frequency.exponentialRampToValueAtTime(heavy ? 38 : 50, t + 0.14);
    env(o, heavy ? 1.0 : 0.8, 0.003, heavy ? 0.24 : 0.17); o.start(t); o.stop(t + 0.32);
    noise('bandpass', heavy ? 1400 : 1900, 0.9, heavy ? 0.9 : 0.7, 0.002, 0.06);
    noise('lowpass', 500, 0.7, 0.5, 0.004, heavy ? 0.12 : 0.08);
  }

  get fighting() { return this.state === 'fight'; }
  get player() { return this.cm.entities.person; }
  waveWords() {
    const w = this.quest?.waves, left = this.people.filter((p) => p.hostile && !p.down).length;
    return w ? `Wave ${this.wave + 1} of ${w.length} · ${left} left` : '';
  }

  // the two at it and the ring round them, set out at the quest's spot
  setOut(quest) {
    if (this.state && this.quest === quest) return;
    this.clearOut();
    this.quest = quest;
    const { x, z } = quest.at;
    const base = 900 + Math.floor(hash(x) * 50) * 17;
    const make = (i) => new PersonRig({ seed: base + i * 13.7, scale: 0.93 + hash(base + i) * 0.12, female: hash(base + i * 3.3) < 0.4,
      girth: 0.92 + hash(base + i * 5.1) * 0.22, hair: hash(base + i * 7.9) * 0.6 });
    const person = (i, px, pz, heading, role) => ({
      i, role, rig: make(i), x: px, z: pz, heading, hostile: false, down: false, health: 0, maxHealth: 0, telegraph: 0.5,
      state: 'move', t: 0, punchT: -1, cooldown: 0.5 + hash(i * 9.7) * 0.6, arm: 0, parried: false, staggered: 0, kx: 0, kz: 0,
      getUp: -1, leaving: false, flash: 0, fist: { guard: 0, l: 0, r: 0, block: 0, flinch: 0 }, tag: null
    });
    // the two shoving each other a step either side of the spot, facing each other
    this.people.push(person(0, x - 0.6, z, Math.PI / 2, 'brawler'), person(1, x + 0.6, z, -Math.PI / 2, 'brawler'));
    // the ring watching them
    for (let k = 0; k < ONLOOKERS; k++) {
      const a = 0.5 + (k / ONLOOKERS) * Math.PI * 2 + (hash(k + 4) - 0.5) * 0.5, r = 5 + hash(k + 9) * 1.2;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      this.people.push(person(2 + k, px, pz, Math.atan2(x - px, z - pz), 'onlooker'));
    }
    // each one's tag over their head: their health, and the warning
    for (const p of this.people) {
      p.tag = div('qf-tag', this.overlay);
      p.bar = div('qf-tag-bar', p.tag);
      p.barFill = div('qf-tag-fill', p.bar);
      p.warn = div('qf-warn', this.overlay);
      div('qf-warn-ring', p.warn);
      div('qf-warn-mark', p.warn).textContent = '!';
    }
    this.ring.position.set(x, this.cm.personFloor(x, z) + 0.03, z);
    this.state = 'idle';
    this.idleClock = 0;
    for (const m of this.crowd.meshes) m.visible = true;
    log(`[fight] set out at ${quest.id}`);
  }

  clearOut() {
    for (const p of this.people) { p.tag?.remove(); p.warn?.remove(); }
    this.people = [];
    this.state = null;
    this.ring.visible = false;
    this.overlay.hidden = true;
    this.crowd.begin();
    this.crowd.end();
    for (const m of this.crowd.meshes) m.visible = false;
    this.releasePlayer();
  }

  releasePlayer() {
    if (this.player?.rig?.fist === this.playerFist) this.player.rig.fist = null;
    this.cm.fightShake = false;
  }

  // the quest stopped being followed: what's set out goes, unless it's over and being left to wind down
  leave() { if (this.state !== 'over') this.clearOut(); }

  // the player steps in: the two turn on them
  begin() {
    const q = this.quest;
    this.state = 'fight';
    this.wave = 0;
    this.health = q.playerHealth;
    this.busy = 0; // s until the player can punch or parry again
    this.blockShow = 0;
    this.armNext = 1;
    this.punchT = 9;
    this.lunge = 0;
    this.ring.visible = false;
    this.player.rig.fist = this.playerFist;
    this.cm.fightShake = true;
    this.overlay.hidden = false;
    this.drawHealth();
    this.placeHealth();
    this.rouse(this.people.filter((p) => p.role === 'brawler'), q.waves[0]);
    this.notice('They turned on you', 1.6);
    log('[fight] begun');
  }

  rouse(list, wave) {
    for (const p of list) {
      p.hostile = true;
      p.health = p.maxHealth = wave.health;
      p.telegraph = wave.telegraph;
      p.state = 'move';
      p.cooldown = 0.3 + hash(p.i * 2.3) * 0.5;
    }
  }

  jolt(k) { this.cm.jolt = Math.max(this.cm.jolt || 0, k); }

  // a punch: the nearest of them in front of the player within reach, double on one reeling from a parry
  attack() {
    if (!this.fighting || this.busy > 0 || this.player.fallen) return;
    this.busy = PLAYER_RECOVER;
    this.armNext = 1 - this.armNext;
    this.punchT = 0;
    const pp = this.player.position, h = this.player.heading, fx = Math.sin(h), fz = Math.cos(h);
    let best = null, bestD = Infinity;
    for (const p of this.people) {
      if (!p.hostile || p.down) continue;
      const dx = p.x - pp.x, dz = p.z - pp.z, d = Math.hypot(dx, dz);
      // in front (within about 70 degrees either side), or so close it can't miss
      if (d > REACH || (d > 0.8 && (dx * fx + dz * fz) / d < 0.34)) continue;
      if (d < bestD) { best = p; bestD = d; }
    }
    // (a step into the punch, unless someone's already in the way)
    this.lunge = best && bestD < 0.95 ? 0 : 1;
    if (!best) { this.sound('whoosh', pp); return; }
    // it lands as the fist gets there
    this.pending = { p: best, at: OUT * 0.85 };
  }

  land(best) {
    if (best.down || !best.hostile || !this.fighting) return;
    const pp = this.player.position, dx = best.x - pp.x, dz = best.z - pp.z, d = Math.hypot(dx, dz) || 1;
    if (d > REACH + 0.4) { this.sound('whoosh', pp); return; }
    const dmg = best.staggered > 0 ? 2 : 1;
    best.health -= dmg;
    best.staggered = 0;
    const nx = dx / d, nz = dz / d;
    best.kx += nx * (dmg > 1 ? 4.5 : 3.2); best.kz += nz * (dmg > 1 ? 4.5 : 3.2);
    best.fist.flinch = 1;
    best.flash = 0.18;
    // (if they were winding up, that's knocked out of them)
    if (best.state === 'telegraph') { best.state = 'recover'; best.t = 0.25; }
    const head = best.rig.pose;
    this.smoke(head[HEAD + 4] - nx * 0.15, head[HEAD + 5] - 0.05, head[HEAD + 6] - nz * 0.15, dmg > 1 ? 1.4 : 1);
    this.sound(dmg > 1 ? 'heavy' : 'hit', best);
    this.jolt(dmg > 1 ? 1.15 : 0.7);
    rumble(0, 0.35, 0.6, 0.1);
    if (best.health <= 0) this.knockOut(best, nx, nz);
  }

  // a parry: whoever's warning is up is blocked; with none up the player's left open a moment
  parry() {
    if (!this.fighting || this.player.fallen) return;
    if (this.busy > 0) return;
    const pp = this.player.position;
    const coming = this.people.filter((p) => p.hostile && !p.down && p.state === 'telegraph' && Math.hypot(p.x - pp.x, p.z - pp.z) < REACH + 0.8);
    this.blockShow = 0.35;
    if (coming.length) {
      for (const p of coming) p.parried = true;
    } else {
      this.busy = WHIFF_OPEN;
      this.sound('whoosh', pp);
    }
  }

  knockOut(p, nx, nz) {
    p.down = true;
    p.state = 'down';
    p.fist.guard = 0;
    p.rig.fist = null;
    p.rig.startRagdoll(nx * 4, 2.2, nz * 4, (hash(p.i + this.wave) - 0.5) * 5, 1);
    this.sound('heavy', p);
    log(`[fight] knocked down #${p.i}`);
  }

  // a punch of theirs landing on the player: a fifth of their health gone, and with none left they're down and
  // it's lost
  hurt(p) {
    this.health--;
    this.drawHealth();
    const pp = this.player.position, dx = pp.x - p.x, dz = pp.z - p.z, d = Math.hypot(dx, dz) || 1;
    this.playerFist.flinch = 1;
    const head = this.player.rig.pose;
    this.smoke(head[HEAD + 4] - (dx / d) * 0.15, head[HEAD + 5] - 0.05, head[HEAD + 6] - (dz / d) * 0.15, 1.1);
    this.sound('heavy', pp);
    this.jolt(1.45);
    rumble(0, 0.8, 0.5, 0.22);
    this.flash.classList.remove('on');
    void this.flash.offsetWidth; // (restarts its animation)
    this.flash.classList.add('on');
    log(`[fight] hit, ${this.health} left`);
    if (this.health <= 0) {
      this.releasePlayer();
      this.cm.knockDown((dx / d) * 3.5, 2.4, (dz / d) * 3.5, (hash(this.health + p.i) - 0.5) * 3, 1);
      this.finish(false, 'You got knocked out');
    }
  }

  finish(won, words) {
    this.state = 'over';
    this.overClock = 0;
    this.won = won;
    this.pending = null;
    for (const p of this.people) { if (!p.down) { p.state = 'move'; p.leaving = won; } }
    this.releasePlayer();
    this.overlay.hidden = true;
    log(`[fight] ${won ? 'won' : 'lost'}`);
    if (won) this.onWin?.(); else this.onLose?.(words);
  }

  nextWave() {
    const q = this.quest;
    if (this.wave + 1 >= q.waves.length) { this.notice('Fight broken up', 2.2); this.finish(true); return; }
    this.wave++;
    const wave = q.waves[this.wave];
    const pp = this.player.position;
    const free = this.people.filter((p) => !p.hostile && !p.down).sort((a, b) => Math.hypot(a.x - pp.x, a.z - pp.z) - Math.hypot(b.x - pp.x, b.z - pp.z));
    this.rouse(free.slice(0, wave.count), wave);
    this.notice(this.wave === q.waves.length - 1 ? 'One more steps up' : 'Their friends jumped in', 1.8);
  }

  update(dt) {
    this.updateSmoke(dt);
    if (!this.state) return;
    const q = this.quest, pp = this.player.position;
    const fromMiddle = Math.hypot(pp.x - q.at.x, pp.z - q.at.z);
    // set out only near; gone once the player's well away from one that's over
    if (this.state === 'over') {
      this.overClock += dt;
      if (fromMiddle > SPAWN_RANGE * 0.6 || this.overClock > 40) { this.clearOut(); return; }
    }
    if (this.state === 'fight') {
      if (this.cm.activeMode !== 'person') { this.finish(false, 'You left the fight'); }
      else if (fromMiddle > ARENA) { this.finish(false, 'You walked away from the fight'); }
    }
    if (this.state === 'fight') this.updatePlayer(dt);
    if (this.state === 'idle') {
      this.idleClock += dt;
      this.ring.visible = fromMiddle < 60;
      this.ringMat.opacity = 0.3 + 0.12 * Math.sin(this.idleClock * 2.4);
    }

    // who attacks: the nearest AT_ONCE of those still up
    const hostiles = this.people.filter((p) => p.hostile && !p.down);
    hostiles.sort((a, b) => Math.hypot(a.x - pp.x, a.z - pp.z) - Math.hypot(b.x - pp.x, b.z - pp.z));
    hostiles.forEach((p, k) => { p.engaged = k < AT_ONCE; });

    this.crowd.begin();
    for (const p of this.people) {
      this.updatePerson(p, dt, pp);
      this.crowd.add(p.rig, Math.hypot(p.x - pp.x, p.z - pp.z));
      this.drawTag(p);
    }
    this.crowd.end();

    if (this.state === 'fight' && !hostiles.length) this.nextWave();
  }

  updatePlayer(dt) {
    this.busy = Math.max(0, this.busy - dt);
    this.blockShow = Math.max(0, this.blockShow - dt);
    const f = this.playerFist;
    f.guard = ease(f.guard, 1, 10, dt);
    f.block = ease(f.block, this.blockShow > 0 ? 1 : 0, 22, dt);
    f.flinch = ease(f.flinch, 0, 7, dt);
    this.punchT += dt;
    const reach = reachAt(this.punchT);
    f.l = this.armNext === 0 ? reach : ease(f.l, 0, 16, dt);
    f.r = this.armNext === 1 ? reach : ease(f.r, 0, 16, dt);
    // the step into it while the fist goes out
    if (this.lunge && this.punchT < OUT + HOLD) {
      const p = this.player, h = p.heading;
      p.position.x += Math.sin(h) * LUNGE * 0.6 * dt;
      p.position.z += Math.cos(h) * LUNGE * 0.6 * dt;
    }
    if (this.pending && this.punchT >= this.pending.at) { const p = this.pending.p; this.pending = null; this.land(p); }
  }

  updatePerson(p, dt, pp) {
    const rig = p.rig;
    // down: limp until it lies still; once a won fight's over, up again through the dive's push-up
    if (p.down) {
      if (p.getUp >= 0) {
        p.getUp += dt;
        rig.update(dt, p.x, p.z, p.heading, this.ground, p, 0, true, p.getUp);
        if (p.getUp >= PEDESTRIAN_DIVE_DURATION) { p.down = false; p.getUp = -1; p.leaving = true; p.state = 'move'; }
        return;
      }
      if (!rig.rag.done) rig.rag.done = rig.stepRagdoll(dt, this.ground, p, true);
      else rig.rag.time += dt;
      p.x = rig.x; p.z = rig.z;
      if (this.state === 'over' && this.won && rig.rag.done && this.overClock > 2.5 + p.i * 0.4) {
        rig.ragdolling = false;
        rig.rag.done = false;
        p.heading = rig.yaw = rig.ragdollHeading();
        p.getUp = 1.15; // (where a dive's prone pause begins: pedestrian-system.js gets up from there)
      }
      return;
    }

    const dx = pp.x - p.x, dz = pp.z - p.z, d = Math.hypot(dx, dz) || 1e-3;
    let face = p.heading, mx = 0, mz = 0;
    p.staggered = Math.max(0, p.staggered - dt);
    p.cooldown -= dt;
    p.flash = Math.max(0, p.flash - dt);
    const fist = p.fist;
    fist.flinch = ease(fist.flinch, 0, 7, dt);

    if (p.leaving) {
      // walking off, away from where it happened
      const ax = p.x - this.quest.at.x, az = p.z - this.quest.at.z, a = Math.hypot(ax, az) || 1;
      mx = (ax / a) * 1.3; mz = (az / a) * 1.3;
      face = Math.atan2(mx, mz);
      fist.guard = ease(fist.guard, 0, 3, dt);
    } else if (this.state === 'idle' && p.role === 'brawler') {
      // the two at it: squared up, swinging at each other, no harm done
      const o = this.people[1 - p.i];
      face = Math.atan2(o.x - p.x, o.z - p.z);
      fist.guard = ease(fist.guard, 1, 4, dt);
      const beat = ((this.idleClock * 0.85 + p.i * 0.5) % 1) * 1.1;
      const swing = reachAt(beat - 0.05);
      if (p.i) { fist.r = swing; fist.l = ease(fist.l, 0, 10, dt); } else { fist.l = swing; fist.r = ease(fist.r, 0, 10, dt); }
      // (and flinching from the other's)
      const theirs = reachAt(((this.idleClock * 0.85 + (1 - p.i) * 0.5) % 1) * 1.1 - 0.05);
      if (theirs > 0.95) fist.flinch = Math.max(fist.flinch, 0.6);
    } else if (!p.hostile) {
      // watching: facing whoever's fighting
      const tx = this.state === 'fight' ? pp.x : this.quest.at.x, tz = this.state === 'fight' ? pp.z : this.quest.at.z;
      face = Math.atan2(tx - p.x, tz - p.z);
      fist.guard = ease(fist.guard, 0, 4, dt);
    } else if (this.state === 'over') {
      // the player down: they stand over them, guard dropping
      face = Math.atan2(dx, dz);
      fist.guard = ease(fist.guard, 0.4, 2, dt);
      fist.l = ease(fist.l, 0, 10, dt); fist.r = ease(fist.r, 0, 10, dt);
    } else {
      face = Math.atan2(dx, dz);
      fist.guard = ease(fist.guard, p.state === 'stagger' ? 0.35 : 1, 8, dt);
      fist.block = ease(fist.block, 0, 10, dt);
      const punching = p.arm ? 'r' : 'l', other = p.arm ? 'l' : 'r';
      if (p.state === 'move') {
        const want = p.engaged ? ENGAGE : CIRCLE;
        const sp = Math.max(-1.5, Math.min(3, (d - want) * 3));
        mx = (dx / d) * sp; mz = (dz / d) * sp;
        // those waiting circle round
        if (!p.engaged) { const side = p.i % 2 ? 1 : -1; mx += (-dz / d) * 0.8 * side; mz += (dx / d) * 0.8 * side; }
        if (p.engaged && d < ENGAGE + 0.45 && p.cooldown <= 0 && !this.player.fallen) {
          p.state = 'telegraph'; p.t = p.telegraph; p.parried = false; p.landed = false; p.arm = 1 - p.arm;
        }
        fist.l = ease(fist.l, 0, 12, dt); fist.r = ease(fist.r, 0, 12, dt);
      } else if (p.state === 'telegraph') {
        // winding up while the warning shows: the punching arm drawn back, the chest turned away
        p.t -= dt;
        const k = 1 - p.t / p.telegraph;
        fist[p.arm ? 'r' : 'l'] = -0.4 * Math.min(1, k * 3);
        if (p.t <= 0) { p.state = 'punch'; p.punchT = 0; }
      } else if (p.state === 'punch') {
        p.punchT += dt;
        fist[punching] = reachAt(p.punchT);
        fist[other] = ease(fist[other], 0, 12, dt);
        if (p.punchT < OUT + HOLD) { mx += (dx / d) * LUNGE; mz += (dz / d) * LUNGE; }
        // it lands as the fist gets there
        if (p.punchT >= OUT * 0.85 && p.state === 'punch' && !p.landed) {
          p.landed = true;
          const head = this.player.rig.pose;
          if (p.parried) {
            p.staggered = STAGGER + 0.6;
            p.kx -= (dx / d) * 2.5; p.kz -= (dz / d) * 2.5;
            fist.flinch = 0.7;
            this.blockShow = 0.25;
            this.smoke((p.x + pp.x) / 2, head[HEAD + 5] - 0.2, (p.z + pp.z) / 2, 0.7, true);
            this.sound('block', p);
            this.jolt(0.45);
            rumble(0, 0.1, 0.4, 0.08);
          } else {
            p.warnHit = 0.25;
            if (d < REACH + 0.3 && this.state === 'fight' && !this.player.fallen) this.hurt(p);
            else this.sound('whoosh', p);
          }
        }
        if (p.punchT >= OUT + HOLD + BACK) {
          p.landed = false;
          if (p.parried) { p.state = 'stagger'; p.t = STAGGER; } else { p.state = 'recover'; p.t = RECOVER; }
          p.cooldown = AGAIN[0] + hash(p.i * 7.1 + this.health * 1.3 + p.health + this.wave) * (AGAIN[1] - AGAIN[0]);
        }
      } else if (p.state === 'recover' || p.state === 'stagger') {
        p.t -= dt;
        fist.l = ease(fist.l, 0, 12, dt); fist.r = ease(fist.r, 0, 12, dt);
        if (p.state === 'stagger') { mx -= (dx / d) * 0.7; mz -= (dz / d) * 0.7; }
        if (p.t <= 0) p.state = 'move';
      }
    }

    // kept a body's width from the player and from each other
    if (!p.leaving) {
      if (d < 0.8) { mx -= (dx / d) * (0.8 - d) * 8; mz -= (dz / d) * (0.8 - d) * 8; }
      for (const o of this.people) {
        if (o === p || o.down) continue;
        const ox = p.x - o.x, oz = p.z - o.z, od = Math.hypot(ox, oz);
        if (od > 0 && od < 0.9) { mx += (ox / od) * (0.9 - od) * 5; mz += (oz / od) * (0.9 - od) * 5; }
      }
    }
    // knocked back by a punch, easing off
    mx += p.kx; mz += p.kz;
    p.kx = ease(p.kx, 0, 6, dt); p.kz = ease(p.kz, 0, 6, dt);
    p.x += mx * dt; p.z += mz * dt;
    p.heading = turnTo(p.heading, face, 12, dt);
    rig.fist = fist;
    rig.update(dt, p.x, p.z, p.heading, this.ground, p);
  }

  // over a hostile one's head on screen: their health, and while a punch of theirs winds up the red warning, filling
  // to the moment it lands (at the screen's edge, pointing, when they're off it)
  drawTag(p) {
    const fighting = this.state === 'fight' && p.hostile && !p.down;
    p.warnHit = Math.max(0, (p.warnHit || 0) - 1 / 60);
    const warning = fighting && (p.state === 'telegraph' || (p.state === 'punch' && p.punchT < OUT + HOLD) || p.warnHit > 0);
    if (!fighting) { if (!p.tag.hidden) p.tag.hidden = true; if (!p.warn.hidden) p.warn.hidden = true; return; }
    const pose = p.rig.pose, at = this.toScreen(pose[HEAD + 4], pose[HEAD + 5] + 0.38, pose[HEAD + 6]);
    if (!at) return;
    p.tag.hidden = at.off;
    if (!at.off) {
      p.tag.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%)`;
      p.barFill.style.width = `${Math.max(0, (p.health / p.maxHealth) * 100).toFixed(0)}%`;
      p.tag.classList.toggle('hit', p.flash > 0);
    }
    p.warn.hidden = !warning;
    if (warning) {
      const k = p.state === 'telegraph' ? 1 - p.t / p.telegraph : 1;
      const y = at.off ? at.y : at.y - 22;
      p.warn.style.transform = `translate(${at.x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${(0.85 + 0.35 * k).toFixed(3)})`;
      p.warn.style.setProperty('--fill', `${Math.round(k * 360)}deg`);
      p.warn.style.setProperty('--angle', `${at.angle.toFixed(3)}rad`);
      p.warn.classList.toggle('edge', at.off);
      p.warn.classList.toggle('landing', p.state !== 'telegraph');
    }
  }

  dispose() {
    this.clearOut();
    for (const m of this.crowd.meshes) m.removeFromParent();
    this.ring.removeFromParent();
    this.ring.geometry.dispose();
    this.ringMat.dispose();
    for (const p of this.puffs) { p.m.removeFromParent(); p.m.material.dispose(); }
    this.puffGeo.dispose();
    this.puffTex.dispose();
    this.overlay.remove();
  }
}

export const FIGHT_SPAWN_RANGE = SPAWN_RANGE;
