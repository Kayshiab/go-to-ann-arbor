import * as THREE from 'three/webgpu';
import { sound, rumble, input, label, BUTTON, TRIGGER } from '../lamp-game.js';
import { groundHeight } from './terrain.js';
import { basketballCourts, containsCourt, COURT_LIFT } from './basketball-courts.js';
import { BALL_RADIUS, launchVelocity, stepBall } from './basketball-physics.js';
import { basketballPose, MOVE_DURATION, moveEnvelope } from './basketball-poses.js';

const KEYS = { Space: 'shoot', KeyQ: 'crossover', KeyE: 'spin', ShiftLeft: 'stepback', ShiftRight: 'stepback', Tab: 'target', KeyR: 'recall' };
const possession = s => s && (s.phase === 'holding' || s.phase === 'charging');
export class BasketballPlay {
  constructor({ scene, cm, furniture, notice, soundOn, onChange, blocked, unavailable, cameraSystem }) {
    Object.assign(this, { scene, cm, notice, soundOn, onChange, blocked, unavailable, cameraSystem });
    this.courts = basketballCourts(furniture, groundHeight);
    this.collisionOwner = { type: 'basketball' };
    this.pickupPoint = new THREE.Vector3();
    this.palm = new THREE.Vector3(); this.guidePalm = new THREE.Vector3();
    this.on = null; this.time = 0; this.entry = 0; this.held = new Set(); this.padHeld = false;
    this.listening = new AbortController();
    this.group = new THREE.Group(); this.group.name = 'BasketballPlay'; this.group.visible = false;
    const material = new THREE.MeshStandardNodeMaterial({ color: 0xe67e30, roughness: 0.82, emissive: 0x3b1504, emissiveIntensity: 0.25 });
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 20, 14), material);
    this.ball.name = 'Basketball'; this.ball.frustumCulled = false;
    this.ball.castShadow = true;
    const seam = new THREE.MeshBasicNodeMaterial({ color: 0x271b14 });
    for (const axis of ['x', 'y', 'z']) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(BALL_RADIUS + 0.001, 0.002, 4, 48), seam);
      ring.rotation[axis] = Math.PI / 2; this.ball.add(ring);
    }
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.37, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicNodeMaterial({ color: 0xffdc62, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    this.net = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.12, 0.42, 12, 3, true),
      new THREE.MeshBasicNodeMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.7, depthWrite: false }));
    this.net.visible = false;
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.16, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicNodeMaterial({ color: 0x11100d, transparent: true, opacity: 0.35, depthWrite: false }));
    this.group.add(this.ball, this.marker, this.net, this.shadow); scene.add(this.group);
    this.hud = document.createElement('section'); this.hud.className = 'basketball-hud'; this.hud.hidden = true;
    this.hud.setAttribute('aria-label', 'Basketball shootaround');
    this.hud.innerHTML = `<div class="basketball-heading">BASKETBALL <button type="button" data-action="stop" aria-label="Stop basketball">Stop · F</button></div>
      <div class="basketball-stats" aria-live="polite"></div><div class="basketball-message" aria-live="polite"></div>
      <div class="basketball-meter" role="meter" aria-label="Shot release timing" aria-valuemin="0" aria-valuemax="100"><span></span><i></i></div>
      <div class="basketball-actions"><button type="button" data-action="shoot">Hold to shoot · Space</button><button type="button" data-action="recall">Recall · R</button><button type="button" data-action="target">Target · Tab</button>
      <details><summary>Moves</summary><button type="button" data-action="crossover">Crossover · Q</button><button type="button" data-action="spin">Spin · E</button><button type="button" data-action="stepback">Step-back · Shift</button></details></div>`;
    document.body.append(this.hud);
    this.stats = this.hud.querySelector('.basketball-stats'); this.message = this.hud.querySelector('.basketball-message');
    this.meter = this.hud.querySelector('.basketball-meter'); this.needle = this.meter.querySelector('i');
    const opts = { signal: this.listening.signal };
    this.hud.addEventListener('pointerdown', e => {
      e.stopPropagation(); const b = e.target.closest('button'); if (!b || this.blocked()) return;
      e.preventDefault(); b.setPointerCapture?.(e.pointerId);
      if (b.dataset.action === 'shoot') { this.touchHeld = true; this.syncShoot(); }
    }, opts);
    const up = e => {
      e.stopPropagation(); this.touchHeld = false;
      if (e.type === 'pointercancel') this.cancelCharge(); else this.syncShoot();
    };
    this.hud.addEventListener('pointerup', up, opts); this.hud.addEventListener('pointercancel', up, opts);
    this.hud.addEventListener('click', e => { e.stopPropagation(); const action = e.target.closest('button')?.dataset.action; if (action && action !== 'shoot' && !this.blocked()) this.action(action); }, opts);
    const key = (e, down) => {
      if (!this.active || !KEYS[e.code] || e.metaKey || e.ctrlKey || e.altKey) return;
      // The map, forms, and menus own their keys. Keyup still clears a prior press.
      if (down && this.blocked()) { this.cancelInput(); return; }
      if (!down && !this.held.has(e.code)) return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (down) { if (e.repeat) return; this.held.add(e.code); if (KEYS[e.code] !== 'shoot') this.action(KEYS[e.code]); }
      else this.held.delete(e.code);
      this.syncShoot();
    };
    window.addEventListener('keydown', e => key(e, true), { ...opts, capture: true });
    window.addEventListener('keyup', e => key(e, false), { ...opts, capture: true });
    window.addEventListener('blur', () => this.cancelInput(), opts);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.cancelInput(); }, opts);
    this.makeSounds();
  }
  makeSounds() {
    const make = (name, frequency, decay) => {
      const rate = 24000, samples = new Float32Array(rate / 4);
      for (let i = 0; i < samples.length; i++) { const t = i / rate; samples[i] = Math.sin(2 * Math.PI * frequency * t * Math.exp(-t * 3)) * Math.exp(-t * decay) * 0.45; }
      return sound.samples(samples, rate, name);
    };
    this.sounds = { ground: make('basketball-bounce', 120, 23), rim: make('basketball-rim', 560, 18), board: make('basketball-board', 180, 18), score: make('basketball-score', 880, 12) };
  }
  cue(kind, volume = 0.4) { if (this.soundOn()) sound.play(this.sounds[kind], { volume }); }
  get active() { return !!this.on; }
  eligible() {
    const p = this.cm.entities.person;
    return this.cm.activeMode === 'person' && !this.unavailable() && !p.fallen && !p.sitting && !p.swing && !p.chute && !p.onBus && !p.riding && !p.golf && !p.fishing && !p.swimming;
  }
  start(court) {
    if (!this.eligible()) return;
    this.cm.resetInput();
    this.on = { court, phase: 'holding', target: 0, hand: -1, dribbleTime: 0.22, charge: 0, follow: 0, cooldown: 0, makes: 0, attempts: 0, resolved: 0, streak: 0, outside: 0, age: 0 };
    this.cm.entities.person.basketball = this;
    this.lastPosition = this.cm.entities.person.position.clone();
    this.group.visible = true; this.hud.hidden = false; this.positionHeldBall(); this.group.updateMatrixWorld(true); this.selectTarget(); this.refreshStats();
    this.message.textContent = 'Hold Shoot · release in the green window';
    this.notice('Basketball · Shoot around', 2);
    if (this.cameraSystem) {
      this.previousCamera = this.cameraSystem.override;
      this.cameraHook ??= (dt, position, look) => this.camera(dt, position, look);
      this.cameraSystem.override = this.cameraHook;
    }
    this.onChange?.();
  }
  camera(dt, position, look) {
    const p = this.cm.entities.person, s = this.on, camera = this.cameraSystem;
    if (!s) return false;
    const angle = p.heading + camera.orbitYawOffset;
    const zoom = Math.max(0.65, Math.min(1.8, camera.zoomMultiplier));
    const distance = 6 * zoom, side = 0.8;
    position.set(p.position.x - Math.sin(angle) * distance + Math.cos(angle) * side,
      p.position.y + 3.3 * zoom + Math.sin(camera.orbitPitchOffset) * 3,
      p.position.z - Math.cos(angle) * distance - Math.sin(angle) * side);
    position.y = Math.max(position.y, groundHeight(position.x, position.z) + 1.3);
    look.set(p.position.x + Math.sin(angle) * 2.4, p.position.y + 1.3, p.position.z + Math.cos(angle) * 2.4);
    if (s.phase === 'flight' && s.ball && !s.shotResolved) {
      look.y = Math.max(look.y, p.position.y * 0.6 + s.ball.y * 0.4);
    }
    return camera.isDragging || performance.now() - (camera.pointerInputAt || -Infinity) < 180 ? 18 : 7;
  }
  quit(suppress = true) {
    if (!this.on) return;
    if (suppress) this.suppressed = this.on.court.id;
    this.cancelInput(); this.on = null; this.entry = 0;
    if (this.cameraSystem?.override === this.cameraHook) {
      this.cameraSystem.override = this.previousCamera || null; this.cameraSystem.followEntity = null;
    }
    const p = this.cm.entities.person; delete p.basketball; p.basketballTurnVelocity = 0;
    this.cm._lastInTown?.delete(this.collisionOwner);
    this.cm.resetInput(); this.group.visible = false; this.hud.hidden = true; this.onChange?.();
  }
  cancelCharge() { if (this.on?.phase === 'charging') { this.on.phase = 'holding'; this.on.charge = 0; } this.shooting = false; }
  cancelInput() { this.held.clear(); this.padHeld = this.touchHeld = false; this.cancelCharge(); }
  syncShoot() {
    if (!this.active || this.blocked()) { this.cancelCharge(); return; }
    const down = this.held.has('Space') || this.padHeld || this.touchHeld;
    if (down && !this.shooting && this.on.phase === 'holding' && !this.on.move && this.on.follow <= 0) {
      this.on.phase = 'charging'; this.on.charge = 0; this.on.shotSpeed = this.movementSpeed; this.on.gatherFrom = this.on.localBall?.slice(); this.on.jumpStarted = false; this.selectTarget();
    }
    if (!down && this.shooting && this.on.phase === 'charging') this.release();
    this.shooting = down;
  }
  gamepad({ shoot, crossover, spin, stepback, recall, target }) {
    this.padHeld = shoot;
    for (const [action, pressed] of Object.entries({ crossover, spin, stepback, recall, target })) if (pressed) this.action(action);
    this.syncShoot();
  }
  selectTarget(manual = false) {
    const s = this.on, p = this.cm.entities.person;
    if (manual) { s.target = (s.target + 1) % s.court.hoops.length; s.manualTarget = true; return; }
    if (s.manualTarget || s.court.hoops.length === 1) return;
    let best = -Infinity;
    s.court.hoops.forEach((h, i) => {
      const dx = h.x - p.position.x, dz = h.z - p.position.z, d = Math.hypot(dx, dz) || 1;
      const score = (dx * Math.sin(p.heading) + dz * Math.cos(p.heading)) / d;
      if (score > best) { best = score; s.target = i; }
    });
  }
  action(action) {
    const s = this.on; if (!s || this.blocked()) return;
    if (action === 'stop') { this.quit(); return; }
    if (action === 'recall') { if (!possession(s)) this.collect(); return; }
    if (action === 'target' && s.phase === 'holding') { this.selectTarget(true); return; }
    if (['crossover', 'spin', 'stepback'].includes(action) && s.phase === 'holding' && !s.move && s.cooldown <= 0 && s.follow <= 0) {
      const p = this.cm.entities.person;
      const facing = p.heading, side = -s.hand;
      const vx = action === 'stepback' ? -Math.sin(facing) * 4.8 : action === 'spin' ? Math.sin(facing) * 1.9 : Math.cos(facing) * side * 1.7;
      const vz = action === 'stepback' ? -Math.cos(facing) * 4.8 : action === 'spin' ? Math.cos(facing) * 1.9 : -Math.sin(facing) * side * 1.7;
      s.move = { kind: action, t: 0, vx, vz, fromBall: s.localBall?.slice() }; s.cooldown = MOVE_DURATION[action] + 0.08;
      this.message.textContent = { crossover: 'Crossover', spin: 'Spin move', stepback: 'Step-back' }[action];
    }
  }
  releaseWindow() {
    const s = this.on, p = this.cm.entities.person, target = s.court.hoops[s.target];
    return Math.max(0.07, 0.16 - Math.hypot(target.x - p.position.x, target.z - p.position.z) * 0.004 - (s.shotSpeed || 0) * 0.008);
  }
  release() {
    const s = this.on, p = this.cm.entities.person, target = s.court.hoops[s.target];
    const ideal = 0.7, window = this.releaseWindow();
    const delta = s.charge - ideal, error = Math.abs(delta) <= window ? 0 : Math.sign(delta) * Math.min(1.8, (Math.abs(delta) - window) * 2.5);
    this.afterCharacter();
    s.ball = { x: this.ball.position.x, y: this.ball.position.y, z: this.ball.position.z, ...launchVelocity(this.ball.position, target, error), resolved: false };
    s.phase = 'flight'; s.age = 0; s.follow = 0.6; s.attempts++;
    if (!s.jumpStarted && !p.jumping) { p.jumping = true; p.jumpPrep = 0; p.verticalVel = 2.7; }
    this.message.textContent = !error ? 'Great release!' : delta < 0 ? 'Early release' : 'Late release';
    this.refreshStats(); this.updateButtons(); rumble(0, 0.1, 0.15, 0.08);
  }
  resolve(made) {
    const s = this.on; if (!s.ball || s.shotResolved) return;
    s.shotResolved = true; s.resolved++;
    if (made) { s.makes++; s.streak++; this.message.textContent = 'Made it!'; this.cue('score', 0.5); rumble(0, 0.2, 0.3, 0.12); s.net = 0.45; }
    else { s.streak = 0; this.message.textContent = 'Grab the rebound or recall the ball'; }
    this.refreshStats();
  }
  collect() {
    const s = this.on; if (!s) return;
    this.resolve(false); s.phase = 'holding'; s.ball = null; s.shotResolved = false; s.age = 0; s.follow = 0;
    this.cancelInput(); this.updateButtons(); this.message.textContent = 'Hold Shoot · release in the green window';
  }
  refreshStats() {
    const s = this.on;
    this.stats.textContent = `${s.makes} / ${s.attempts} made · ${s.resolved ? Math.round(s.makes / s.resolved * 100) : 0}% · Streak ${s.streak}`;
  }
  positionHeldBall() {
    const s = this.on, p = this.cm.entities.person;
    basketballPose(s, this.time, this.movementSpeed);
    const [x, y, z] = s.localBall, heading = p.heading + (s.spin || 0);
    this.ball.position.set(p.position.x + (Math.cos(heading) * x + Math.sin(heading) * z) * (p.rig?.s || 1),
      p.position.y + y * (p.rig?.s || 1), p.position.z + (-Math.sin(heading) * x + Math.cos(heading) * z) * (p.rig?.s || 1));
  }
  // scene.matrixWorldAutoUpdate is off: render transforms must be finalized explicitly.
  afterCharacter() {
    if (!this.on) return;
    const s = this.on, p = this.cm.entities.person;
    if (possession(s)) {
      this.positionHeldBall();
      if (p.rig?.placed && p.rig.handAt) {
        p.rig.handAt(s.activeHand, this.palm);
        if (s.twoHands) {
          p.rig.handAt(1 - s.activeHand, this.guidePalm);
          this.palm.add(this.guidePalm).multiplyScalar(0.5); this.palm.y += BALL_RADIUS * 0.65;
          this.ball.position.copy(this.palm);
        } else {
          this.palm.y -= BALL_RADIUS * 0.8;
          this.ball.position.lerp(this.palm, s.contact * 0.8);
        }
      }
      this.ball.rotation.set(0.25, this.time * 1.7, s.hand * Math.sin(s.dribbleTime * 5) * 0.4);
    }
    const floor = groundHeight(this.ball.position.x, this.ball.position.z) + COURT_LIFT + 0.025;
    this.ball.position.y = Math.max(floor + BALL_RADIUS, this.ball.position.y);
    const height = Math.max(0, this.ball.position.y - floor);
    this.shadow.position.set(this.ball.position.x, floor, this.ball.position.z);
    this.shadow.scale.setScalar(1 + Math.min(3, height) * 0.2);
    this.shadow.material.opacity = Math.max(0.1, 0.36 - height * 0.045);
    this.group.updateMatrixWorld(true);
  }
  get movementSpeed() { const p = this.cm.entities.person; return Math.abs(p.speed || 0); }
  get facing() { const s = this.on, p = this.cm.entities.person, h = s?.court.hoops[s.target]; return h ? Math.atan2(h.x - p.position.x, h.z - p.position.z) : p.heading; }
  get body() { return this.on?.body; }
  update(dt) {
    dt = Math.min(0.1, Math.max(0, dt)); this.time += dt;
    const p = this.cm.entities.person;
    if (!this.active) {
      if (!this.eligible() || this.blocked()) { this.entry = 0; return; }
      if (this.suppressed && !this.courts.some(c => c.id === this.suppressed && containsCourt(c, p.position.x, p.position.z, 1.5))) this.suppressed = null;
      let nearest = null, distance = Infinity;
      for (const c of this.courts) {
        if (c.id === this.suppressed || !containsCourt(c, p.position.x, p.position.z) || Math.abs(p.position.y - groundHeight(p.position.x, p.position.z) - COURT_LIFT) > 0.7) continue;
        const d = Math.hypot(p.position.x - c.cx, p.position.z - c.cz);
        if (d < distance) { nearest = c; distance = d; }
      }
      if (nearest?.id !== this.candidate) this.entry = 0;
      this.candidate = nearest?.id; this.entry = nearest ? this.entry + dt : 0;
      if (this.entry >= 0.25) this.start(nearest);
      return;
    }
    const s = this.on;
    if (!this.eligible() || p.position.distanceTo(this.lastPosition) > 15) { this.quit(); return; }
    this.lastPosition.copy(p.position);
    s.outside = containsCourt(s.court, p.position.x, p.position.z, 1.5) ? 0 : s.outside + dt;
    if (s.outside > 1) { this.quit(false); return; }
    if (this.blocked() || document.hidden) { this.cancelInput(); return; }
    s.cooldown = Math.max(0, s.cooldown - dt); s.follow = Math.max(0, s.follow - dt); s.net = Math.max(0, (s.net || 0) - dt);
    if (s.move) {
      s.move.t += dt;
      if (s.move.t >= MOVE_DURATION[s.move.kind]) { if (s.move.kind === 'crossover') s.hand *= -1; s.move = null; s.dribbleTime = 0.5 / 1.55; }
    }
    if (!s.move && s.phase === 'holding') s.dribbleTime += dt;
    if (s.phase === 'charging') {
      s.charge = Math.min(1.4, s.charge + dt);
      if (s.charge >= 0.48 && !s.jumpStarted && !p.jumping) { p.jumping = true; p.jumpPrep = 0; p.verticalVel = 3; s.jumpStarted = true; }
    }
    if (s.phase === 'holding') this.selectTarget();
    basketballPose(s, this.time, this.movementSpeed);
    const h = s.court.hoops[s.target];
    this.marker.position.set(h.x, h.y + 0.035, h.z);
    this.marker.scale.setScalar(1 + (s.net ? Math.sin(s.net * 35) * 0.16 : 0));
    this.net.visible = s.net > 0;
    this.net.position.set(h.x, h.y - 0.21, h.z);
    this.net.scale.set(1, 1 + Math.sin(s.net * 35) * 0.18, 1);
    if (possession(s)) {
      this.positionHeldBall();
      const bounce = Math.floor(s.dribbleTime * (1.55 + Math.min(1, this.movementSpeed / 3.6) * 0.35));
      if (!s.move && s.phase === 'holding' && bounce > (s.lastBounce ?? bounce)) this.cue('ground', 0.22);
      s.lastBounce = bounce;
    } else {
      s.age += dt;
      stepBall(s.ball, dt, s.court.hoops, (x, z) => groundHeight(x, z) + COURT_LIFT + 0.02,
        () => this.resolve(true), (speed, kind) => this.cue(kind, Math.min(0.5, speed * 0.04)));
      // Reuse the game's nearby world collision query for a loose ball; court hardware is handled above.
      const beforeX = s.ball.x, beforeZ = s.ball.z;
      this.cm.resolveHorizontalCollision(s.ball, BALL_RADIUS, null, this.collisionOwner);
      if (Math.abs(s.ball.x - beforeX) > 0.001) s.ball.vx *= -0.65;
      if (Math.abs(s.ball.z - beforeZ) > 0.001) s.ball.vz *= -0.65;
      this.ball.position.set(s.ball.x, s.ball.y, s.ball.z); this.ball.rotation.x += dt * 4;
      if (!s.shotResolved && s.age > 0.4 && s.ball.y < Math.min(...s.court.hoops.map(h => h.y)) - 0.5) this.resolve(false);
      const speed = Math.hypot(s.ball.vx, s.ball.vy, s.ball.vz);
      this.pickupPoint.copy(p.position); this.pickupPoint.y += 0.6;
      if (s.age > 0.8 && speed < 4 && this.ball.position.distanceTo(this.pickupPoint) < 1.15) this.collect();
      else if (s.age > 16 || !containsCourt(s.court, s.ball.x, s.ball.z, 8) || ![s.ball.x, s.ball.y, s.ball.z].every(Number.isFinite)) this.collect();
    }
    this.meter.hidden = s.phase !== 'charging';
    const progress = Math.min(1, s.charge / 1.4);
    this.needle.style.left = `${progress * 100}%`; this.meter.setAttribute('aria-valuenow', Math.round(progress * 100));
    const window = this.releaseWindow(), band = this.meter.querySelector('span');
    band.style.left = `${(0.7 - window) / 1.4 * 100}%`; band.style.width = `${window / 1.4 * 200}%`;
    if (s.phase === 'charging') this.message.textContent = s.charge < 0.7 - window ? 'Gather…' : s.charge <= 0.7 + window ? 'Release!' : 'Late — release to shoot';
    this.updateButtons();
  }
  updateButtons() {
    const s = this.on, kind = input().kind;
    const bindings = { shoot: ['Hold to shoot', 'Space', BUTTON.A], recall: ['Recall', 'KeyR', BUTTON.LB], target: ['Target', 'Tab', BUTTON.RB],
      crossover: ['Crossover', 'KeyQ', BUTTON.B], spin: ['Spin', 'KeyE', BUTTON.Y], stepback: ['Step-back', 'ShiftLeft', TRIGGER.LT], stop: ['Stop', 'KeyF', BUTTON.X] };
    for (const button of this.hud.querySelectorAll('button')) {
      const action = button.dataset.action;
      if (kind !== this.inputKind) {
        const [words, key, pad] = bindings[action];
        button.textContent = `${words}${kind === 'touch' ? '' : ` · ${label(kind === 'controller' ? pad : key)}`}`;
      }
      button.disabled = action === 'shoot' ? !possession(s) || !!s.move || s.follow > 0 : action === 'target' ? s.phase !== 'holding' || s.court.hoops.length < 2 :
        ['crossover', 'spin', 'stepback'].includes(action) ? s.phase !== 'holding' || !!s.move || s.cooldown > 0 || s.follow > 0 : action === 'recall' ? possession(s) : false;
    }
    this.inputKind = kind;
  }
  get hands() { return possession(this.on) || this.on?.follow > 0 ? this.on.hands : null; }
  get spin() { return this.on?.spin || 0; }
  get charging() { return this.on?.phase === 'charging'; }
  get stepVelocity() { const m = this.on?.move; return m ? { vx: m.vx * moveEnvelope(m), vz: m.vz * moveEnvelope(m) } : null; }
  snapshot() { const s = this.on; return s ? { version: 1, court: s.court.id, makes: s.makes, attempts: s.attempts, resolved: s.resolved, streak: s.streak } : null; }
  restore(data) {
    const p = this.cm.entities.person, c = this.courts.find(c => c.id === data?.court && containsCourt(c, p.position.x, p.position.z, 1.5));
    if (data?.version !== 1 || !c || !this.eligible()) return;
    this.start(c);
    if (['makes', 'attempts', 'resolved', 'streak'].every(k => Number.isSafeInteger(data[k]) && data[k] >= 0) && data.makes <= data.resolved && data.resolved <= data.attempts) {
      Object.assign(this.on, { makes: data.makes, attempts: data.attempts, resolved: data.attempts, streak: data.resolved < data.attempts ? 0 : data.streak }); this.refreshStats();
    }
  }
  dispose() {
    this.quit(); this.listening.abort(); this.hud.remove(); this.group.removeFromParent();
    const materials = new Set(); this.group.traverse(o => { o.geometry?.dispose(); if (o.material) materials.add(o.material); }); materials.forEach(m => m.dispose());
  }
}
