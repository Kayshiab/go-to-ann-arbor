// A small, opt-in paintball match at West Park. Paint can tag only match participants; the field is
// deliberately separate from the city's pedestrian, traffic and collision systems.
import * as THREE from 'three/webgpu';
import { BUTTON, hot, log, load, save } from '../lamp-game.js';
import { groundHeight } from './terrain.js';

const FIELD = { x: -700, z: -500, halfX: 25, halfZ: 18 };
const BLUE = 0x27a8ff, ORANGE = 0xff6848;
const LOADOUT_KEY = 'paintballLoadout';
const MASKS = ['Blue thermal mask', 'Amber lens mask', 'Forest mask'];
const MASK_COLORS = [0x125482, 0xb57625, 0x315f43];
const _v = new THREE.Vector3();

function material(color, roughness = 0.85) {
  return new THREE.MeshStandardNodeMaterial({ color, roughness });
}

function makeBot(team, index) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.72, 4, 8), material(team === 'blue' ? BLUE : ORANGE));
  body.position.y = 0.86;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8), material(0xe4bd9c));
  head.position.y = 1.58;
  const mask = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.24), material(team === 'blue' ? 0x125482 : 0x852d20));
  mask.position.set(0, 1.55, 0.18);
  const marker = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.7, 8), material(0x20252d));
  marker.rotation.x = Math.PI / 2;
  marker.position.set(0.3, 1.04, 0.22);
  group.add(body, head, mask, marker);
  group.userData.index = index;
  return group;
}

export class PaintballPlay {
  constructor({ scene, notice, onChange }) {
    this.scene = scene;
    this.notice = notice;
    this.onChange = onChange;
    this.group = new THREE.Group();
    this.group.name = 'West Park Paintball Field';
    this.scene.add(this.group);
    this.players = new Map();
    this.bots = [];
    this.pickups = [];
    this.tracers = [];
    this.splats = [];
    this.score = 0;
    this.hits = 0;
    this.phase = 'free';
    this.loadout = { marker: 'Rental marker', mask: 'Blue thermal mask', utility: 'Paint pods ×2', ...load(`${LOADOUT_KEY}P1`), ...load(LOADOUT_KEY) };
    this.inventoryPlayer = null;
    this.buildField();
    this.buildUI();
  }

  buildField() {
    const g = this.group;
    const box = (w, h, d, color, x, z, y = groundHeight(x, z)) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material(color));
      m.position.set(x, y + h / 2, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
    };
    const post = (x, z) => box(0.18, 2.15, 0.18, 0x394b43, x, z);
    const rail = (ax, az, bx, bz, y, height = 0.09) => {
      const length = Math.hypot(bx - ax, bz - az), m = new THREE.Mesh(new THREE.BoxGeometry(length, height, 0.1), material(0x53645a));
      m.position.set((ax + bx) / 2, y, (az + bz) / 2); m.rotation.y = Math.atan2(bz - az, bx - ax); g.add(m);
    };
    // A conspicuous, low-cost boundary with a wide entry gap at the staging side.
    for (const side of [-1, 1]) {
      const x = FIELD.x + side * FIELD.halfX;
      for (let z = FIELD.z - FIELD.halfZ; z <= FIELD.z + FIELD.halfZ + 0.1; z += 4) post(x, z);
      rail(x, FIELD.z - FIELD.halfZ, x, FIELD.z + FIELD.halfZ, groundHeight(x, FIELD.z) + 2.1);
      rail(x, FIELD.z - FIELD.halfZ, x, FIELD.z + FIELD.halfZ, groundHeight(x, FIELD.z) + 0.2, 0.07);
    }
    for (const side of [-1, 1]) {
      const z = FIELD.z + side * FIELD.halfZ;
      for (let x = FIELD.x - FIELD.halfX; x <= FIELD.x + FIELD.halfX + 0.1; x += 4) {
        if (side === 1 && Math.abs(x - FIELD.x) < 4) continue;
        post(x, z);
      }
      if (side === -1) {
        rail(FIELD.x - FIELD.halfX, z, FIELD.x + FIELD.halfX, z, groundHeight(FIELD.x, z) + 2.1);
        rail(FIELD.x - FIELD.halfX, z, FIELD.x + FIELD.halfX, z, groundHeight(FIELD.x, z) + 0.2, 0.07);
      } else {
        rail(FIELD.x - FIELD.halfX, z, FIELD.x - 3, z, groundHeight(FIELD.x, z) + 2.1);
        rail(FIELD.x + 3, z, FIELD.x + FIELD.halfX, z, groundHeight(FIELD.x, z) + 2.1);
        rail(FIELD.x - FIELD.halfX, z, FIELD.x - 3, z, groundHeight(FIELD.x, z) + 0.2, 0.07);
        rail(FIELD.x + 3, z, FIELD.x + FIELD.halfX, z, groundHeight(FIELD.x, z) + 0.2, 0.07);
      }
    }
    // A clear staging gate and painted safe starts, plus simple field cover.
    const gateZ = FIELD.z + FIELD.halfZ;
    for (const side of [-1, 1]) box(0.18, 2.4, 0.18, 0x394b43, FIELD.x + side * 3, gateZ);
    box(5.4, 0.25, 0.24, 0x254334, FIELD.x, gateZ, groundHeight(FIELD.x, gateZ) + 2.35);
    this.addLabel('WEST PARK  •  PAINTBALL', FIELD.x, gateZ - 0.35, groundHeight(FIELD.x, gateZ) + 2.35);
    box(7.5, 0.25, 3.4, 0x1c5c91, FIELD.x - 17, FIELD.z - 13);
    box(7.5, 0.25, 3.4, 0x913b2b, FIELD.x + 17, FIELD.z - 13);
    box(5.4, 2.0, 2.8, 0x7c633f, FIELD.x - 8, FIELD.z - 2);
    box(5.2, 2.3, 2.8, 0x66705d, FIELD.x + 8, FIELD.z + 3);
    box(4.2, 1.6, 2.7, 0x735f4b, FIELD.x, FIELD.z + 10);
    for (const [x, z] of [[FIELD.x - 19, FIELD.z + 9], [FIELD.x + 19, FIELD.z - 3]]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.1, 12), material(0xe9bd36));
      barrel.position.set(x, groundHeight(x, z) + 0.55, z); barrel.castShadow = true; g.add(barrel);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.06, 6, 16), material(0x38332a));
      ring.rotation.x = Math.PI / 2; ring.position.set(x, groundHeight(x, z) + 0.55, z); g.add(ring);
      this.pickups.push({ x, z, mesh: barrel, available: true });
    }
    // The outside sign is readable from the footpath and faces the approach to the gate.
    const sx = FIELD.x, sz = FIELD.z + FIELD.halfZ + 4.2, sy = groundHeight(sx, sz);
    box(2.8, 1.7, 0.18, 0x183b30, sx, sz, sy);
    this.addLabel('PAINTBALL', sx, sz, sy + 1.05);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.5, 0.18), material(0x394b43));
    sign.position.set(sx, sy + 1.25, sz); g.add(sign);
  }

  addLabel(text, x, z, y) {
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#153a2c'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#d9e2bf'; ctx.lineWidth = 8; ctx.strokeRect(5, 5, 502, 118);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 46px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 256, 64);
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), new THREE.MeshBasicNodeMaterial({ map: tex, side: THREE.DoubleSide }));
    sign.position.set(x, y, z); sign.rotation.y = Math.PI; this.group.add(sign);
  }

  buildUI() {
    this.hud = document.createElement('section'); this.hud.className = 'paintball-hud'; this.hud.hidden = true; this.hud.setAttribute('aria-live', 'polite');
    this.hud.innerHTML = '<strong>PAINTBALL</strong><span class="paintball-marker"></span><span class="paintball-score"></span><span class="paintball-ammo"></span><span class="paintball-status"></span><button class="paintball-inventory-btn" type="button">Gear</button><button class="paintball-fire-btn" type="button">Fire</button>';
    document.body.append(this.hud);
    this.stageGear = document.createElement('button'); this.stageGear.className = 'paintball-stage-gear'; this.stageGear.type = 'button';
    this.stageGear.textContent = 'Choose paintball gear'; this.stageGear.hidden = true;
    this.stageGear.addEventListener('click', () => this.toggleInventory(true)); document.body.append(this.stageGear);
    this.inventory = document.createElement('div'); this.inventory.className = 'paintball-overlay'; this.inventory.hidden = true;
    this.inventory.innerHTML = '<section class="paintball-card" role="dialog" aria-modal="true" aria-labelledby="paintball-inventory-title"><button class="paintball-close" type="button" aria-label="Close inventory">×</button><p class="paintball-eyebrow">MATCH GEAR</p><h2 id="paintball-inventory-title">Inventory &amp; loadout</h2><div class="paintball-loadout"></div><p class="paintball-stock"></p><button class="paintball-cycle" type="button">Change mask</button><p class="paintball-footnote">Loadout preferences are saved on this device. Match ammo resets when you leave.</p></section>';
    document.body.append(this.inventory);
    this.result = document.createElement('div'); this.result.className = 'paintball-overlay'; this.result.hidden = true;
    this.result.innerHTML = '<section class="paintball-card paintball-result" role="dialog" aria-modal="true"><p class="paintball-eyebrow">MATCH COMPLETE</p><h2 class="paintball-winner"></h2><p class="paintball-summary"></p><p class="paintball-result-hint">Rematch: R / A · Free roam: F / X</p><div class="paintball-actions"><button type="button" data-result="rematch">Rematch</button><button type="button" data-result="leave">Return to free roam</button></div></section>';
    document.body.append(this.result);
    this.hudScore = this.hud.querySelector('.paintball-score');
    this.hudAmmo = this.hud.querySelector('.paintball-ammo');
    this.hudStatus = this.hud.querySelector('.paintball-status');
    this.hud.querySelector('.paintball-inventory-btn').addEventListener('click', () => this.toggleInventory());
    const fireButton = this.hud.querySelector('.paintball-fire-btn');
    fireButton.addEventListener('pointerdown', (e) => { e.preventDefault(); const p = this.players.values().next().value; if (p) this.fire(p); });
    this.inventory.querySelector('.paintball-close').addEventListener('click', () => this.toggleInventory());
    this.inventory.querySelector('.paintball-cycle').addEventListener('click', () => {
      const participant = this.players.get(this.inventoryPlayer);
      const slot = participant?.slot ?? (this.inventoryPlayer?.padIndex === 1 ? 2 : 1);
      const loadout = participant?.loadout || this.preferredLoadout(slot);
      loadout.mask = MASKS[(MASKS.indexOf(loadout.mask) + 1) % MASKS.length];
      if (participant) this.saveLoadout(participant); else this.savePreferredLoadout(slot, loadout);
      this.updateGear(participant); this.drawInventory(participant);
    });
    this.result.addEventListener('click', (e) => {
      const action = e.target.closest('[data-result]')?.dataset.result;
      if (action === 'rematch') this.rematch();
      if (action === 'leave') this.quitAll();
    });
    window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && this.inventoryOpen) this.toggleInventory(false); });
    this.drawInventory();
  }

  saveLoadout(participant) {
    this.savePreferredLoadout(participant.slot, participant.loadout);
  }

  savePreferredLoadout(slot, loadout) {
    save(`${LOADOUT_KEY}P${slot}`, loadout);
    if (slot === 1) { this.loadout = loadout; save(LOADOUT_KEY, loadout); }
  }

  preferredLoadout(slot) {
    return { ...this.loadout, ...(slot === 1 ? load(`${LOADOUT_KEY}P1`) : load(`${LOADOUT_KEY}P2`)) };
  }

  updateGear(participant) {
    if (!participant?.gear) return;
    const color = MASK_COLORS[Math.max(0, MASKS.indexOf(participant.loadout.mask))];
    participant.gear.children[0].material.color.setHex(color);
  }

  drawInventory(participant = null) {
    const ammo = participant?.reserve ?? 60;
    const slot = participant?.slot ?? (this.inventoryPlayer?.padIndex === 1 ? 2 : 1);
    const loadout = participant?.loadout || this.preferredLoadout(slot);
    this.inventory.querySelector('.paintball-loadout').innerHTML = `<div><span>Marker</span><b>${loadout.marker}</b></div><div><span>Mask</span><b>${loadout.mask}</b></div><div><span>Utility</span><b>${loadout.utility}</b></div>`;
    this.inventory.querySelector('.paintball-stock').textContent = `Paintballs: ${participant?.loaded ?? 10} loaded · ${ammo} in reserve`;
  }

  toggleInventory(force = undefined, cm = null) {
    const show = force ?? !this.inventoryOpen;
    if (show && this.phase === 'result') return false;
    if (show && cm && (cm.activeMode !== 'person' || (!this.players.has(cm) && !this.isAtStage(cm)))) return false;
    this.inventoryOpen = show;
    this.inventory.hidden = !show;
    if (show) {
      this.inventoryPlayer = cm || this.players.keys().next().value || null;
      this.drawInventory(this.players.get(this.inventoryPlayer));
    }
    return true;
  }

  isAtStage(cm) {
    const p = cm?.entities?.person;
    return !!p && cm.activeMode === 'person' && !p.fallen && !p.chute && !p.onBus && !p.sitting && !p.swing
      && Math.hypot(p.position.x - FIELD.x, p.position.z - (FIELD.z + FIELD.halfZ + 5)) < 11;
  }

  isActive(cm) { return this.players.has(cm) && this.phase === 'playing'; }

  interact(cm, cameraSystem) {
    if (this.inventoryOpen) return true;
    if (this.players.has(cm)) {
      this.quit(cm);
      return true;
    }
    if (!this.isAtStage(cm)) return false;
    this.start(cm, cameraSystem);
    return true;
  }

  start(cm, cameraSystem) {
    if (this.phase === 'result') this.rematch();
    if (this.phase === 'free') {
      this.phase = 'playing'; this.score = 0; this.hits = 0;
      this.makeBots(); this.hud.hidden = false; this.result.hidden = true;
    }
    const p = cm.entities.person;
    const slot = cm.padIndex === 1 ? 2 : 1;
    const spawnX = FIELD.x - 18 + (slot - 1) * 4, spawnZ = FIELD.z + FIELD.halfZ - 4;
    const sy = cm.getGroundHeight(spawnX, spawnZ, 'person');
    p.position.set(spawnX, sy, spawnZ); p.speed = p.verticalVel = 0; p.heading = Math.PI;
    cameraSystem.resetForTeleport();
    const loadout = this.preferredLoadout(slot);
    const player = { cm, cameraSystem, slot, loadout, team: 'blue', loaded: 10, reserve: 60, tags: 0, taken: 0, respawn: 0,
      fireCooldown: 0, aim: new THREE.Vector2(0, 0) };
    const gear = new THREE.Group();
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.2), material(MASK_COLORS[Math.max(0, MASKS.indexOf(loadout.mask))]));
    mask.position.set(0, 1.56, 0.19);
    const marker = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.72, 8), material(0x20252d));
    marker.rotation.x = Math.PI / 2; marker.position.set(0.29, 1.02, 0.23);
    gear.add(mask, marker); p.mesh?.add(gear); player.gear = gear;
    this.players.set(cm, player); this.onChange?.(); this.updateHud();
    this.notice?.('Match on · tag 5 to win', 3);
    log(`[paintball] match started${this.players.size > 1 ? ' with local player 2' : ''}`);
  }

  makeBots() {
    for (const bot of this.bots) bot.mesh.removeFromParent();
    this.bots = [];
    for (let i = 0; i < 3; i++) {
      const mesh = makeBot('orange', i), x = FIELD.x + (i - 1) * 7, z = FIELD.z - 12;
      mesh.position.set(x, groundHeight(x, z), z); mesh.rotation.y = Math.PI; this.group.add(mesh);
      this.bots.push({ mesh, x, z, targetX: x, targetZ: z, cooldown: 0.7 + i * 0.45, active: true, respawn: 0 });
    }
  }

  rematch() {
    this.phase = 'playing'; this.score = 0; this.hits = 0; this.result.hidden = true;
    this.makeBots();
    for (const player of this.players.values()) {
      player.loaded = 10; player.reserve = 60; player.tags = player.taken = 0; player.respawn = 0; player.fireCooldown = 0;
      const p = player.cm.entities.person, x = FIELD.x - 18 + (player.slot - 1) * 4, z = FIELD.z + FIELD.halfZ - 4;
      p.position.set(x, player.cm.getGroundHeight(x, z, 'person'), z); p.heading = Math.PI; p.speed = p.verticalVel = 0;
      player.cameraSystem.resetForTeleport();
    }
    this.updateHud();
  }

  quit(cm) {
    const player = this.players.get(cm);
    if (!player) return;
    if (this.inventoryOpen && this.inventoryPlayer === cm) this.toggleInventory(false);
    this.players.delete(cm);
    const p = cm.entities.person;
    player.gear?.removeFromParent();
    player.gear?.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    p.position.x = FIELD.x; p.position.z = FIELD.z + FIELD.halfZ + 6; p.position.y = cm.getGroundHeight(p.position.x, p.position.z, 'person');
    p.speed = p.verticalVel = 0;
    player.cameraSystem.resetForTeleport();
    if (!this.players.size) {
      this.phase = 'free'; this.score = this.hits = 0; this.hud.hidden = true; this.result.hidden = true;
      this.inventoryOpen = false; this.inventory.hidden = true;
      for (const bot of this.bots) bot.mesh.removeFromParent(); this.bots = [];
    }
    this.onChange?.(); this.updateHud();
  }

  quitAll() { for (const cm of [...this.players.keys()]) this.quit(cm); }

  addTracer(from, to, color) {
    const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
    const line = new THREE.Line(geo, new THREE.LineBasicNodeMaterial({ color, transparent: true, opacity: 0.9 }));
    line.frustumCulled = false; this.group.add(line); this.tracers.push({ mesh: line, time: 0.1 });
  }

  splashAt(x, y, z, color) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.33, 8, 6), new THREE.MeshBasicNodeMaterial({ color, transparent: true, opacity: 0.9 }));
    mesh.scale.set(1.35, 0.75, 0.8); mesh.position.set(x, y, z); this.group.add(mesh); this.splats.push({ mesh, time: 0.55 });
  }

  playerTarget(player, ndcX = null, ndcY = null) {
    const camera = player.cameraSystem?.camera;
    if (!camera) return null;
    camera.updateMatrixWorld(true);
    const raycaster = player.raycaster || (player.raycaster = new THREE.Raycaster());
    raycaster.setFromCamera(new THREE.Vector2(ndcX ?? player.aim.x, ndcY ?? player.aim.y), camera);
    const origin = raycaster.ray.origin, dir = raycaster.ray.direction;
    let target = null, best = 62;
    for (const bot of this.bots) {
      if (!bot.active) continue;
      _v.set(bot.x, groundHeight(bot.x, bot.z) + 1.1, bot.z).sub(origin);
      const along = _v.dot(dir); if (along < 0 || along > best) continue;
      _v.addScaledVector(dir, -along);
      if (_v.length() < 0.9) { best = along; target = bot; }
    }
    for (const other of this.players.values()) {
      if (other === player || !other.cm.entities.person || other.team === player.team || other.respawn > 0) continue;
      const p = other.cm.entities.person.position;
      _v.set(p.x, p.y + 1, p.z).sub(origin);
      const along = _v.dot(dir); if (along < 0 || along > best) continue;
      _v.addScaledVector(dir, -along);
      if (_v.length() < 0.9) { best = along; target = other; }
    }
    const end = origin.clone().addScaledVector(dir, target ? best : 34);
    return { target, from: origin.clone(), to: end };
  }

  fire(player, aimX = null, aimY = null) {
    if (this.phase !== 'playing' || player.respawn > 0 || player.fireCooldown > 0) return;
    if (player.loaded <= 0) {
      if (player.reserve > 0) { player.loaded = Math.min(10, player.reserve); player.reserve -= player.loaded; this.notice?.('Reloaded', 1); }
      else { this.notice?.('Out of paint · find a field pickup', 1); player.fireCooldown = 0.4; return; }
    }
    const shot = this.playerTarget(player, aimX, aimY);
    if (!shot) return;
    player.loaded--; player.fireCooldown = 0.34;
    this.addTracer(shot.from, shot.to, BLUE);
    if (shot.target) this.tagBot(shot.target, player);
    this.updateHud();
  }

  tagBot(bot, player) {
    bot.active = false; bot.mesh.visible = false; bot.respawn = 2.2;
    player.tags++; this.score++;
    this.splashAt(bot.x, groundHeight(bot.x, bot.z) + 1.1, bot.z, BLUE);
    this.notice?.('Tag!', 1);
    if (this.score >= 5) this.finish('blue');
  }

  tagPlayer(player) {
    if (player.respawn > 0 || this.phase !== 'playing') return;
    player.taken++; this.hits++;
    player.respawn = 2.4;
    const p = player.cm.entities.person;
    this.splashAt(p.position.x, p.position.y + 1, p.position.z, ORANGE);
    this.notice?.('Tagged · respawning', 1.2);
    if (this.hits >= 5) this.finish('orange');
  }

  finish(team) {
    this.phase = 'result'; this.result.hidden = false;
    if (this.inventoryOpen) this.toggleInventory(false);
    this.result.querySelector('.paintball-winner').textContent = team === 'blue' ? 'Blue team wins' : 'Orange team wins';
    const totals = [...this.players.values()].sort((a, b) => a.slot - b.slot).map((p) => `Player ${p.slot}: ${p.tags} tags · ${p.taken} hits taken`).join('   |   ');
    this.result.querySelector('.paintball-summary').textContent = `${this.score} team tags · ${this.hits} hits taken${totals ? ` · ${totals}` : ''}`;
    this.updateHud();
  }

  botStep(bot, dt) {
    if (!bot.active) {
      bot.respawn -= dt;
      if (bot.respawn <= 0) {
        bot.active = true; bot.mesh.visible = true;
        bot.x = FIELD.x + (Math.random() - 0.5) * 18; bot.z = FIELD.z - 13;
        bot.mesh.position.set(bot.x, groundHeight(bot.x, bot.z), bot.z);
      }
      return;
    }
    const candidates = [...this.players.values()].filter((p) => p.respawn <= 0);
    if (!candidates.length) return;
    const target = candidates.reduce((a, b) => {
      const pa = a.cm.entities.person.position, pb = b.cm.entities.person.position;
      return Math.hypot(pa.x - bot.x, pa.z - bot.z) < Math.hypot(pb.x - bot.x, pb.z - bot.z) ? a : b;
    });
    const p = target.cm.entities.person.position;
    bot.cooldown -= dt;
    if (bot.cooldown <= 0) {
      const a = Math.atan2(p.x - bot.x, p.z - bot.z); bot.mesh.rotation.y = a;
      const d = Math.hypot(p.x - bot.x, p.z - bot.z);
      const tx = p.x + (Math.random() - 0.5) * 4, tz = p.z + (Math.random() - 0.5) * 4;
      this.addTracer(new THREE.Vector3(bot.x, groundHeight(bot.x, bot.z) + 1.15, bot.z), new THREE.Vector3(tx, p.y + 1, tz), ORANGE);
      if (d < 30 && Math.random() < 0.3) this.tagPlayer(target);
      bot.cooldown = 1.2 + Math.random() * 0.8;
      bot.targetX = Math.max(FIELD.x - 19, Math.min(FIELD.x + 19, p.x + (Math.random() - 0.5) * 10));
      bot.targetZ = Math.max(FIELD.z - 12, Math.min(FIELD.z + 12, p.z + (Math.random() - 0.5) * 10));
    }
    const dx = bot.targetX - bot.x, dz = bot.targetZ - bot.z, d = Math.hypot(dx, dz);
    if (d > 0.35) { const step = Math.min(d, dt * 1.7); bot.x += dx / d * step; bot.z += dz / d * step; }
    bot.mesh.position.set(bot.x, groundHeight(bot.x, bot.z), bot.z);
  }

  collect(player) {
    const p = player.cm.entities.person.position;
    for (const pickup of this.pickups) {
      if (!pickup.available || player.reserve >= 100 || Math.hypot(p.x - pickup.x, p.z - pickup.z) > 1.8) continue;
      pickup.available = false; pickup.mesh.visible = false; player.reserve = Math.min(100, player.reserve + 24);
      this.notice?.('+24 paintballs', 1.5); this.updateHud();
      setTimeout(() => { pickup.available = true; pickup.mesh.visible = true; }, 10000);
    }
  }

  update(dt, pads = [], stageCm = null) {
    this.stageGear.hidden = this.phase !== 'free' || !this.isAtStage(stageCm);
    if (this.phase === 'free') return;
    for (const player of this.players.values()) {
      player.fireCooldown = Math.max(0, player.fireCooldown - dt);
      const p = player.cm.entities.person;
      const pad = pads[player.cm.padIndex || 0];
      const confirm = Boolean((pad?.pressed || 0) & BUTTON.A);
      if (this.phase === 'result' && confirm && !player.previousResultConfirm) this.rematch();
      player.previousResultConfirm = confirm;
      if (player.respawn > 0) {
        player.respawn -= dt;
        if (player.respawn <= 0) {
          const x = FIELD.x - 18 + Math.min(4, player.slot - 1) * 4, z = FIELD.z + FIELD.halfZ - 4;
          p.position.set(x, player.cm.getGroundHeight(x, z, 'person'), z); p.heading = Math.PI; p.speed = p.verticalVel = 0;
          player.cameraSystem.resetForTeleport();
        }
      }
      if (this.phase === 'playing') {
        // Keep all match movement inside the fenced field.
        p.position.x = Math.max(FIELD.x - FIELD.halfX + 1.2, Math.min(FIELD.x + FIELD.halfX - 1.2, p.position.x));
        p.position.z = Math.max(FIELD.z - FIELD.halfZ + 1.2, Math.min(FIELD.z + FIELD.halfZ - 1.2, p.position.z));
        if (player.respawn > 0) { p.speed = p.verticalVel = 0; }
        this.collect(player);
        const firing = (pad?.rt || 0) > 0.55;
        if (firing) this.fire(player);
      }
    }
    if (this.phase === 'playing') for (const bot of this.bots) this.botStep(bot, dt);
    for (const list of [this.tracers, this.splats]) for (let i = list.length - 1; i >= 0; i--) {
      const item = list[i]; item.time -= dt;
      if (item.mesh.material.opacity != null) item.mesh.material.opacity = Math.max(0, item.time / (item.mesh.geometry.type === 'BufferGeometry' ? 0.1 : 0.55));
      if (item.time <= 0) { item.mesh.removeFromParent(); item.mesh.geometry.dispose(); item.mesh.material.dispose(); list.splice(i, 1); }
    }
    this.updateHud();
  }

  updateHud() {
    const p = this.players.values().next().value;
    if (!p || this.hud.hidden) return;
    const players = [...this.players.values()].sort((a, b) => a.slot - b.slot);
    this.hud.querySelector('.paintball-marker').textContent = players.map((player) => `P${player.slot} ${player.loadout.marker}`).join(' · ');
    this.hudScore.textContent = `Blue ${this.score} · Orange ${this.hits}`;
    const ammo = players.map((player) => `P${player.slot} ${player.loaded}/${player.reserve}`).join(' · ');
    this.hudAmmo.textContent = `${ammo} paintballs`;
    this.hudStatus.textContent = players.map((player) => `P${player.slot} ${player.tags}T/${player.taken}H${player.respawn > 0 ? ` ${player.respawn.toFixed(1)}s` : ''}`).join(' · ');
    if (this.inventoryOpen) this.drawInventory(this.players.get(this.inventoryPlayer));
  }

  dispose() {
    this.quitAll();
    this.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    this.group.removeFromParent(); this.hud.remove(); this.stageGear.remove(); this.inventory.remove(); this.result.remove();
  }
}

hot(import.meta).accept();

export { FIELD };
