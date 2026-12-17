// Build Mode: a sandbox mode toggled on foot (Y in main.js). Step 1 is the shell only: a crosshair at the centre of the
// screen, a bar of tools (the mouse wheel cycles them), and a wood and metal count. Nothing is fired, harvested or
// built yet (step 4: the Pickaxe fells trees for wood, harvest.js; the tool in hand, held-items.js) (step 2: a click with the Gun fires a paintball, paintball.js; step 3: three guns, [ and ] to change). Unlike golf and fishing it doesn't hold the player: they walk and the camera orbits as ever. It ends
// itself when the player is no longer free on foot (main.js passes `blocked` to `update`). Nothing is saved.
import * as THREE from 'three/webgpu';
import { log } from '../lamp-game.js';
import { isTypingInField } from './city-config.js';
import { castWorldRay, castWorldRays, spreadDirections, SplatPool, MAX_RANGE, GUNS } from './build-paintball.js';
import { pickTarget, treeProps, PROPS, REACH as PICK_REACH } from './harvest.js';
import { HeldItems } from './held-items.js';
import { BuildGrid, PIECES, MATERIALS } from './build-grid.js';
import { BuildPlacer } from './build-place.js';
import { Chests, rollLoot, REACH } from './chests.js';

export const TOOLS = [
  { id: 'gun', name: 'Gun' },
  { id: 'pickaxe', name: 'Pickaxe' },
  { id: 'build', name: 'Build' }
];
// a mouse wheel's notch reads 100 (a trackpad sends many small ones): one tool step per notch's worth
const NOTCH = 100;
// a press and release is a shot only if the mouse hardly moved (else it was a drag turning the camera) and quickly
const CLICK_MOVE = 5, CLICK_MS = 300;
const PICK_GAP = 600; // ms between swings of the pickaxe
// step 11: how loud each gun's shot is (the Scatter's is a rowdy pop), the farthest a paint splash is made for (m), the
// least ms between splashes and between refusal clicks, how long a hint shows and the bar of hits left stays up after a hit
const SHOT = { marker: [0.5, false], rapid: [0.35, false], scatter: [0.9, true] };
// step 12: the brick a swing at a building's wall gives
const BRICK_PER_HIT = 5;
const SPLASH_RANGE = 25, SPLASH_GAP = 150, REFUSE_GAP = 300, HINT_MS = 5000, BAR_MS = 1500;
// the hints, in the order they come; each only once per page load (`skip`: what it teaches is already done)
const HINTS = {
  start: 'Pickaxe trees, walls and cars for wood, brick and metal. Mouse wheel changes tool.',
  gather: 'Scroll to Build and click to place a wall.',
  place: 'Z changes the piece, right-click turns it, [ ] changes the material.',
  chest: 'Press F to open a chest for new guns.'
};
// what the bar under the crosshair calls a prop (a tree's name goes by its size, treeName)
const NAMES = {
  parked: 'Parked car', lamp: 'Street lamp', signal: 'Traffic signal', sign: 'Sign', hydrant: 'Hydrant', utility: 'Utility pole',
  pump: 'Gas pump', fence: 'Fence', backstop: 'Backstop', chainlink: 'Fence', poolfence: 'Fence', yardfence: 'Fence', bench: 'Bench',
  picnic: 'Picnic table', postbox: 'Post box', trash: 'Trash can', mailbox: 'Mailbox', rack: 'Bike rack', grill: 'Grill',
  flagpole: 'Flagpole', fountain: 'Fountain', chair: 'Chair', table: 'Table'
};
const treeName = (hits) => hits <= 4 ? 'Sapling' : hits <= 8 ? 'Tree' : 'Old tree';

export class BuildMode {
  constructor({ scene, cm, cameraSystem, onChange, canScroll, cue, notice, addColliders, removeColliders, benches = [] }) {
    this.cue = cue;
    this.notice = notice;
    this.cm = cm;
    this.cameraSystem = cameraSystem;
    this.onChange = onChange;
    this.canScroll = canScroll;
    this.active = false;
    this.tool = 0;
    this.scroll = 0;
    this.hud = document.getElementById('build-hud');
    this.toolEls = this.hud ? [...this.hud.querySelectorAll('[data-tool]')] : [];
    this.gunBox = this.hud?.querySelector('.build-gun');
    this.gunName = this.hud?.querySelector('[data-gun-name]');
    this.gunSwatch = this.hud?.querySelector('[data-gun-swatch]');
    this.woodEl = this.hud?.querySelector('[data-count="wood"]');
    this.brickEl = this.hud?.querySelector('[data-count="brick"]');
    this.metalEl = this.hud?.querySelector('[data-count="metal"]');
    this.splats = new SplatPool(scene);
    this.held = new HeldItems(scene);
    this.chopped = new WeakMap(); // (a tree's collider to the hits it has taken)
    this.gun = 0; // (which of GUNS: kept while the page is open)
    this.unlocked = new Set(['marker']); // (the guns had: chests give the rest, step 10; kept while the page is open)
    this.chests = new Chests(scene, cm, benches);
    this.chestAim = null; // (the unopened chest under the crosshair, in reach: chests.js)
    this.promptEl = this.hud?.querySelector('.build-prompt');
    this.pipEls = this.hud ? [...this.hud.querySelectorAll('[data-gun-pip]')] : [];
    this.inventory = { wood: 0, brick: 0, metal: 0 };
    // (build placement, build-grid.js and build-place.js: the piece, its material and its turn)
    this.grid = new BuildGrid(scene, cm);
    cm.buildRamps = this.grid; // (placed ramps are ground to walkers and cars: controllers.js rampTop, step 8)
    this.grid.onAdd = (p) => addColliders?.([p.collider]); // (pieces are solid: main.js addColliders, step 7)
    this.grid.onRemove = (p) => removeColliders?.([p.collider]); // (a broken piece is gone from the colliders, step 12)
    this.placer = new BuildPlacer(scene, cm, this.grid);
    this.piece = 0; this.mat = 0; this.rot = 0;
    this.pieceBox = this.hud?.querySelector('.build-piece');
    this.lastShot = -Infinity;
    // (step 11) the crosshair's hit mark and shake, the target's bar, and the hints: kept while the page is open
    this.crossEl = this.hud?.querySelector('.build-crosshair');
    this.hitEl = this.hud?.querySelector('.build-hitmark');
    this.targetEl = this.hud?.querySelector('.build-target');
    this.lastSplash = -Infinity; this.lastRefuse = -Infinity;
    this.barTimer = 0;
    this.hintsShown = new Set(); this.hintQueue = []; this.hintBusy = false; this.hintLeft = 0;
    this.placed = false;
    // (the paint outlives the mode: it stays until the page is reloaded)
    this.press = null;
    // (`dragged`: the mouse has moved too far for a click, so it's the camera's; `held`: an auto gun has taken over)
    this.onDown = (e) => { if (e.button === 0 && !e.ctrlKey && e.pointerType !== 'touch') this.press = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), dragged: false, held: false }; else this.press = null; };
    this.onMove = (e) => {
      const p = this.press;
      if (p && p.id === e.pointerId && Math.hypot(e.clientX - p.x, e.clientY - p.y) >= CLICK_MOVE) p.dragged = true;
    };
    this.onUp = (e) => {
      const p = this.press;
      if (!p || p.id !== e.pointerId) return;
      this.press = null;
      // a quick press and release without moving is a shot; a hold that an auto gun fired through, or a drag, is not
      if (!p.dragged && !p.held && Math.hypot(e.clientX - p.x, e.clientY - p.y) < CLICK_MOVE && performance.now() - p.t < CLICK_MS) this.click();
    };
    this.onCancel = () => { this.press = null; };
    this.onKey = (e) => {
      if (!this.active || e.repeat || e.metaKey || e.ctrlKey || e.altKey || isTypingInField(e)) return;
      if (this.canScroll && !this.canScroll()) return;
      if (e.code === 'BracketRight') { if (this.toolId === 'build') this.nextMat(1); else this.nextGun(1); }
      else if (e.code === 'BracketLeft') { if (this.toolId === 'build') this.nextMat(-1); else this.nextGun(-1); }
      else if (e.code === 'KeyZ') { this.piece = ((this.piece + (e.shiftKey ? -1 : 1)) % PIECES.length + PIECES.length) % PIECES.length; this.draw(); }
    };
    // (a right-click turns the piece; the browser's menu never opens while the mode is on)
    this.onMenu = (e) => {
      if (!this.active) return;
      e.preventDefault();
      if (this.toolId === 'build' && (!this.canScroll || this.canScroll())) { this.rot = (this.rot + 1) % 4; this.draw(); }
    };
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('blur', this.onCancel);
    // (in the capture phase and never stopped: the camera's own drag handling goes on as it was)
    const canvas = cameraSystem.domElement;
    canvas.addEventListener('pointerdown', this.onDown, true);
    canvas.addEventListener('pointermove', this.onMove, true);
    canvas.addEventListener('pointerup', this.onUp, true);
    canvas.addEventListener('pointercancel', this.onCancel, true);
    canvas.addEventListener('contextmenu', this.onMenu, true);
    this.canvas = canvas;
    this.onWheel = (e) => this.wheel(e);
    // (in the capture phase, so the wheel changes the tool and no longer also zooms the camera: cameras.js has its own
    // wheel handler on the canvas, which stopPropagation here keeps from running)
    window.addEventListener('wheel', this.onWheel, { passive: false, capture: true });
  }

  get toolId() { return TOOLS[this.tool].id; }

  start() {
    if (this.active) return;
    this.active = true;
    this.tool = 0;
    this.scroll = 0;
    this.draw(); // (what's been gathered is kept: it goes with a reload, not with leaving the mode)
    this.hud?.classList.add('show');
    this.hint('start');
    this.nextHint(); // (one held back when the mode was left)
    log('[build] build mode on');
    this.onChange?.();
  }

  quit() {
    if (!this.active) return;
    this.active = false;
    this.chestAim = null;
    this.hintBusy = false; // (the queue waits for the mode to come back)
    this.targetEl?.classList.remove('show');
    this.chests.hide();
    this.promptEl?.classList.remove('show');
    this.hud?.classList.remove('show');
    log('[build] build mode off');
    this.onChange?.();
  }

  // the player is no longer free on foot (in a vehicle, seated, golfing...): the mode ends with it
  update(dt, blocked) {
    if (this.active && blocked) this.quit();
    if (this.hintBusy && (this.hintLeft -= dt) <= 0) { this.hintBusy = false; this.nextHint(); }
    // an auto gun, or the pickaxe, held still (past a click's time, and not dragged) keeps going at its own rate
    const p = this.press;
    if (this.active && p && !p.dragged && this.auto && (!this.canScroll || this.canScroll())
      && performance.now() - p.t >= CLICK_MS) {
      p.held = true;
      this.act();
    }
    this.placer.update(this.active && this.toolId === 'build', this.active && this.toolId === 'build' ? this.aimRay() : null, this);
    const person = this.cm.entities.person;
    if (person) person.hold = this.held; // (stays set: the arms ease off the tool after the mode ends, controllers.js)
    this.held.update(dt, person, this.active, this.toolId, this.gunDef.color, this.cameraSystem.camera);
    if (person) this.chests.update(dt, person, this.active);
    // the chest under the crosshair, if one is within reach (the ray and the world's distance only worked out near one)
    let aim = null;
    if (this.active && person && this.chests.near(person.position)) {
      const ray = this.aimRay(), behind = ray.origin.distanceTo(person.position);
      aim = this.chests.aimed(ray, behind, person.position, () => castWorldRay(this.cm, ray.origin, ray.direction, behind + REACH + 6, behind)?.dist ?? Infinity);
    }
    this.chestAim = aim;
    if (aim) this.hint('chest');
    this.promptEl?.classList.toggle('show', !!aim);
  }

  // F on a chest in sight (main.js getInOrOut): opens it for its loot, and says whether there was one
  openChest() {
    const spot = this.chestAim;
    if (!this.active || !spot) return false;
    const t0 = performance.now();
    this.chests.open(spot);
    this.chestAim = null;
    this.promptEl?.classList.remove('show');
    const at = { x: spot.x, y: spot.y + 0.3, z: spot.z };
    this.cue?.('creak', at, 0.8);
    const loot = rollLoot(GUNS.filter((g) => !this.unlocked.has(g.id)).map((g) => g.id), this.chests.openedCount === 1);
    this.inventory.wood += loot.wood;
    this.inventory.metal += loot.metal;
    if (loot.wood + loot.metal > 0) this.gatherHint();
    const found = [];
    if (loot.gun) { this.unlocked.add(loot.gun); setTimeout(() => this.cue?.('buschime', at, 0.4), 400); found.push([`${GUNS.find((g) => g.id === loot.gun).name} unlocked`, null]); }
    found.push([`+${loot.wood} wood`, this.woodEl], [`+${loot.metal} metal`, this.metalEl]);
    found.forEach(([text, el], i) => setTimeout(() => this.pop(text, el), i * 250));
    this.draw();
    log(`[build] chest opened: ${loot.gun || 'no gun'}, +${loot.wood} wood, +${loot.metal} metal, ${(performance.now() - t0).toFixed(2)} ms`);
    return true;
  }

  get gunDef() { return GUNS[this.gun]; }
  // whether the tool in hand keeps going while the button is held still, and the ms between its uses
  get auto() { return this.toolId === 'gun' ? this.gunDef.auto : this.toolId === 'pickaxe'; }
  get gap() { return this.toolId === 'gun' ? this.gunDef.gap : PICK_GAP; }

  // the next gun had, in this direction (those not yet found by a chest are passed over)
  nextGun(step) {
    let g = this.gun;
    for (let i = 0; i < GUNS.length; i++) {
      g = ((g + step) % GUNS.length + GUNS.length) % GUNS.length;
      if (this.unlocked.has(GUNS[g].id)) break;
    }
    if (g === this.gun) { this.refuse('Open chests for more guns', false); return; }
    this.gun = g;
    this.draw();
  }

  nextMat(step) {
    this.mat = ((this.mat + step) % MATERIALS.length + MATERIALS.length) % MATERIALS.length;
    this.draw();
  }

  wheel(e) {
    if (!this.active || (this.canScroll && !this.canScroll())) return;
    e.preventDefault();
    e.stopPropagation();
    // deltaMode 1 is lines (about 40 px each), 2 pages
    this.scroll += e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 800 : 1);
    const steps = Math.trunc(this.scroll / NOTCH);
    if (!steps) return;
    this.scroll -= steps * NOTCH;
    this.tool = ((this.tool + steps) % TOOLS.length + TOOLS.length) % TOOLS.length;
    this.draw();
  }

  // a click: a shot with the Gun, a swing with the Pickaxe, a piece placed with the Build tool
  click() {
    if (!this.active || (this.canScroll && !this.canScroll())) return;
    if (this.toolId === 'build') this.place();
    else this.act();
  }

  // the piece the ghost shows, if it can go: its cost taken from the inventory
  place() {
    const t0 = performance.now();
    const cur = this.placer.current;
    if (!cur) return;
    // (checked again: a second click before the next frame's update would find the same, now taken, slot)
    if (cur.reason === 'ok' && this.grid.has(cur.piece.key)) cur.reason = 'taken';
    if (cur.reason === 'ok' && (this.inventory[cur.mat] || 0) < cur.cost) cur.reason = 'cost';
    if (cur.reason === 'cost') { this.refuse(`Need ${cur.cost} ${cur.mat}`); return; }
    if (cur.reason !== 'ok') { this.refuse('Blocked'); return; }
    if (this.grid.full(cur.piece.kind, cur.piece.mat) || !this.grid.add(cur.piece, cur.plot)) { this.refuse('No room for more'); return; }
    this.inventory[cur.mat] -= cur.cost;
    const b = cur.piece.box;
    // (wood thuds, metal rings)
    this.cue?.(cur.mat === 'metal' ? 'clang' : 'thud', { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2, z: (b.minZ + b.maxZ) / 2 }, cur.mat === 'metal' ? 0.5 : 0.3);
    this.pop(`-${cur.cost}`, cur.mat);
    this.placed = true;
    this.hint('place');
    this.draw();
    log(`[build] place ${cur.piece.kind} ${cur.mat} ${cur.piece.key} (${this.grid.pieces.size} pieces), ${(performance.now() - t0).toFixed(2)} ms`);
  }

  // one use of the tool in hand, if its gap since the last has passed
  act() {
    const now = performance.now();
    if (now - this.lastShot < this.gap) return;
    this.lastShot = now;
    if (this.toolId === 'gun') this.fire(); else this.chop();
  }

  // a swing of the pickaxe at the tree or prop under the crosshair, if one is within reach: its material for the hit and
  // a few chips off it, and it breaks on the last of the hits it takes (harvest.js has what each gives; a knock item is
  // tipped or thrown by knockdowns.js, a parked car goes in a burst of metal)
  chop() {
    const t0 = performance.now();
    this.held.swing();
    const player = this.cm.entities.person;
    const ray = this.aimRay();
    const behind = ray.origin.distanceTo(player.position);
    const world = castWorldRay(this.cm, ray.origin, ray.direction, MAX_RANGE, behind);
    const hit = pickTarget(this.cm, ray.origin, ray.direction, behind, player.position, world ? world.dist : Infinity);
    if (!hit) {
      if (this.chopWorld(world, player, t0)) return;
      this.cue?.('whup', player.position, 0.3);
      log(`[build] swing at nothing, ${(performance.now() - t0).toFixed(2)} ms`);
      return;
    }
    const def = hit.kind === 'tree' ? treeProps(hit.item.trunk) : PROPS[hit.kind];
    const need = def.hits, taken = (this.chopped.get(hit.collider) || 0) + 1;
    this.chopped.set(hit.collider, taken);
    const last = taken >= need;
    const amount = def.per + (last ? def.bonus : 0);
    this.inventory[def.mat] += amount;
    this.gatherHint();
    this.hitMark(last ? def.mat : null, last);
    this.targetBar(hit.kind === 'tree' ? treeName(need) : NAMES[hit.kind] || 'Prop', need - taken, need, last);
    // (out from the player: where the break leans, and the way chips fly back toward them)
    const fx = (hit.item ? hit.item.x : hit.car.x) - player.position.x, fz = (hit.item ? hit.item.z : hit.car.z) - player.position.z;
    const fl = Math.hypot(fx, fz) || 1;
    const nx = -fx / fl, nz = -fz / fl;
    const look = def.mat;
    const hex = hit.car ? new THREE.Color(hit.car.hex).getHex() : undefined;
    const debris = this.cm.wallDebris;
    debris?.smash(hit.point.x, hit.point.y, hit.point.z, nx, nz, 0, { look, hex, count: 3 + Math.floor(Math.random() * 3), tight: true });
    if (last) {
      if (hit.car) {
        // a parked car goes in a burst of metal (parkedCars.forget: gone, its box dropped, nothing saved)
        this.cm.parkedCars?.forget(hit.car);
        debris?.smash(hit.car.x, hit.collider.minY, hit.car.z, nx, nz, 1, { look: 'metal', hex, count: 28 });
        this.cue?.('crash', hit.point, 0.8);
      } else {
        // (marked, so a thing that stands up again after being thrown, like a trash can, isn't harvested twice)
        hit.item.harvested = true;
        // away from the player (the knock helper takes a direction, and a mass so large that any speed breaks it, gently;
        // its own sounds and effects follow: a hydrant's gush, a lamp going dark, a tree's thud)
        this.cm.knockdowns?.hit(hit.collider, 4, 1e6, fx || ray.direction.x, fz || ray.direction.z);
        debris?.smash(hit.point.x, hit.point.y, hit.point.z, nx, nz, 0.5, { look, hex });
      }
    } else this.cue?.(look === 'metal' ? 'crash' : 'thud', hit.point, look === 'metal' ? 0.25 : 0.5);
    this.pop(`+${amount} ${def.mat}`, def.mat);
    this.draw();
    log(`[build] chop ${hit.kind} hit ${taken}/${need}, +${amount} ${def.mat} (${this.inventory[def.mat]}), ${last ? 'broken, ' : ''}${(performance.now() - t0).toFixed(2)} ms`);
  }

  // (step 12) a swing that found no tree or prop, at what the world's ray met within reach: a built piece (the hits its
  // material takes, half its cost back on the last) or a building's wall (brick for each hit, it never breaks: it's
  // a wall of the merged city, not a fence, a trunk or a car). false if it was neither.
  chopWorld(world, player, t0) {
    const c = world?.collider, p = world?.point;
    // (from the chest, in 3D: a piece two levels up or a wall high above is out of reach; the 0.5 m for the world ray's
    // padding of a box)
    if (!c || !p || Math.hypot(p.x - player.position.x, p.y - player.position.y - 1.2, p.z - player.position.z) > PICK_REACH + 0.5) return false;
    const piece = c.build;
    if (!piece) {
      // (not a trunk, a fence, a car, a truck, a bus, a road-work machine, an airport cart or a bleacher: those have
      // knock, thin, parked, obb (turned with their heading), rig, special, vehicle, or a stand to walk on)
      if (world.kind !== 'wall' || c.knock || c.thin || c.parked || c.obb || c.rig || c.special || c.vehicle || c.stand || c.stepOn || c.ramp) return false;
      this.inventory.brick += BRICK_PER_HIT;
      this.gatherHint();
      this.hitMark(null, false);
      this.targetBar('Wall', 1, 1, false); // (no bar to drain: it never breaks)
      this.cm.wallDebris?.smash(p.x, p.y, p.z, world.normal.x, world.normal.z, 0, { look: 'bricks', count: 3 + Math.floor(Math.random() * 3), tight: true });
      this.cue?.('thud', p, 0.5);
      this.pop(`+${BRICK_PER_HIT} brick`, 'brick');
      this.draw();
      log(`[build] chop wall, +${BRICK_PER_HIT} brick (${this.inventory.brick}), ${(performance.now() - t0).toFixed(2)} ms`);
      return true;
    }
    if (this.grid.pieces.get(piece.key) !== piece) return false;
    const mat = MATERIALS.find((m) => m.id === piece.mat), def = PIECES.find((d) => d.id === piece.kind);
    const need = mat.hits, taken = (this.chopped.get(c) || 0) + 1, last = taken >= need;
    this.chopped.set(c, taken);
    this.hitMark(last ? mat.id : null, last);
    this.targetBar(`${mat.name} ${def.name.toLowerCase()}`, need - taken, need, last);
    const b = piece.box, cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2, cz = (b.minZ + b.maxZ) / 2;
    const fx = cx - player.position.x, fz = cz - player.position.z, fl = Math.hypot(fx, fz) || 1;
    const look = mat.id === 'brick' ? 'bricks' : mat.id, debris = this.cm.wallDebris;
    if (!last) {
      debris?.smash(p.x, p.y, p.z, -fx / fl, -fz / fl, 0, { look, count: 3 + Math.floor(Math.random() * 3), tight: true });
      this.cue?.(mat.id === 'metal' ? 'crash' : 'thud', p, mat.id === 'metal' ? 0.25 : 0.5);
      log(`[build] chop ${piece.kind} ${mat.id} hit ${taken}/${need}, ${(performance.now() - t0).toFixed(2)} ms`);
      return true;
    }
    this.grid.remove(piece.key);
    const back = Math.floor(def.cost / 2);
    this.inventory[mat.id] += back;
    debris?.smash(cx, cy, cz, -fx / fl, -fz / fl, 0.5, { look, count: 20 });
    this.cue?.(mat.id === 'metal' ? 'crash' : 'thud', { x: cx, y: cy, z: cz }, 0.8);
    this.pop(`+${back} ${mat.id}`, mat.id);
    this.draw();
    log(`[build] broke ${piece.kind} ${mat.id} ${piece.key}, +${back} ${mat.id} (${this.grid.pieces.size} pieces), ${(performance.now() - t0).toFixed(2)} ms`);
    return true;
  }

  // a number rising from the crosshair, and a counter pulsing: the material's ('wood', 'brick' or 'metal') or the element given
  pop(text, mat = 'wood') {
    if (!this.hud) return;
    const el = document.createElement('div');
    el.className = 'build-pop';
    el.textContent = text;
    this.hud.appendChild(el);
    setTimeout(() => el.remove(), 900);
    const counter = typeof mat === 'string' ? (mat === 'metal' ? this.metalEl : mat === 'brick' ? this.brickEl : this.woodEl) : mat;
    if (counter) { counter.classList.remove('pulse'); void counter.offsetWidth; counter.classList.add('pulse'); }
  }

  // a refused action: its text, the crosshair's shake, the ghost's red flash and a click (at most one in REFUSE_GAP ms)
  refuse(text, ghost = true) {
    this.pop(text, null);
    this.restart(this.crossEl, 'refuse');
    if (ghost) this.placer.flash();
    const now = performance.now();
    if (now - this.lastRefuse < REFUSE_GAP) return;
    this.lastRefuse = now;
    this.cue?.('flick', this.cm.entities.person.position, 0.2);
  }

  // an element's CSS class put on again from the start, so its animation restarts
  restart(el, cls) {
    if (!el) return;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  }

  // the crosshair's four ticks for 150 ms; a breaking hit's are larger, in the material's colour ('wood', 'brick' or 'metal')
  hitMark(mat, big) {
    const el = this.hitEl;
    if (!el) return;
    el.classList.remove('hit', 'big', 'wood', 'brick', 'metal');
    void el.offsetWidth;
    if (mat) el.classList.add(mat);
    if (big) el.classList.add('big');
    el.classList.add('hit');
  }

  // the bar under the crosshair: the target's name and its hits left of `need`; gone at once when it breaks, else 1.5 s
  // after the last hit (what is hit next shows its own)
  targetBar(name, left, need, broke) {
    const el = this.targetEl;
    if (!el) return;
    clearTimeout(this.barTimer);
    if (broke) { el.classList.remove('show'); return; }
    el.querySelector('.build-target-name').textContent = name;
    el.querySelector('.build-target-track i').style.width = `${Math.max(0, left / need) * 100}%`;
    el.classList.add('show');
    this.barTimer = setTimeout(() => el.classList.remove('show'), BAR_MS);
  }

  // the first material gathered (the first hint's lesson done, so the second comes)
  gatherHint() {
    this.hint('gather');
  }

  // a hint, once per page load: queued behind any showing, each shown 5 s, skipped if what it teaches is done by then
  hint(id) {
    if (!this.notice || this.hintsShown.has(id)) return;
    this.hintsShown.add(id); // (so a second trigger doesn't queue it twice)
    this.hintQueue.push(id);
    this.nextHint();
  }

  nextHint() {
    if (this.hintBusy || !this.active) return;
    while (this.hintQueue.length) {
      const id = this.hintQueue.shift();
      if ((id === 'gather' && this.placed) || (id === 'chest' && this.chests.openedCount > 0)) continue;
      this.hintBusy = true;
      this.notice(HINTS[id], HINT_MS / 1000);
      this.hintLeft = HINT_MS / 1000; // (counted down in update, on the same game time as the notice)
      return;
    }
  }

  // the gun's pellets along the crosshair, from the player outward (the camera is behind them, and what's between is
  // theirs): one straight ahead, or several over the gun's cone
  fire() {
    const t0 = performance.now();
    const gun = this.gunDef;
    const ray = this.aimRay();
    const behind = ray.origin.distanceTo(this.cm.entities.person.position);
    const hits = castWorldRays(this.cm, ray.origin, spreadDirections(ray.direction, gun.spread, gun.pellets), MAX_RANGE, behind);
    let landed = 0, nearest = null;
    for (const hit of hits) {
      if (!hit) continue;
      this.splats.add(hit, gun.color, gun.size[0] + Math.random() * (gun.size[1] - gun.size[0]));
      landed++;
      if (!nearest || hit.dist < nearest.dist) nearest = hit;
    }
    this.held.kick();
    // (step 11) the shot's pop, the hit mark if anything was hit, and a splash at the nearest hit if it's close enough
    const [loud, rowdy] = SHOT[gun.id] || SHOT.marker, person = this.cm.entities.person;
    this.cue?.('pop', person.position, loud, { rowdy, bump: false });
    if (landed) {
      this.hitMark(null, false);
      const now = performance.now();
      if (now - this.lastSplash >= SPLASH_GAP && Math.hypot(nearest.point.x - person.position.x, nearest.point.y - person.position.y, nearest.point.z - person.position.z) <= SPLASH_RANGE) {
        this.lastSplash = now;
        this.cue?.('splash', nearest.point, 0.3, { bump: false });
      }
    }
    log(`[build] shot ${gun.name}: ${landed}/${gun.pellets} landed${nearest ? `, ${nearest.kind} at ${nearest.dist.toFixed(1)} m` : ''}, ${(performance.now() - t0).toFixed(2)} ms, ${this.splats.count} splats`);
  }

  // a ray from the camera through the crosshair at the middle of the screen, for the steps that aim
  aimRay() {
    const camera = this.cameraSystem.camera;
    const origin = camera.getWorldPosition(new THREE.Vector3());
    const direction = camera.getWorldDirection(new THREE.Vector3());
    return new THREE.Ray(origin, direction);
  }

  draw() {
    this.toolEls.forEach((el, i) => el.classList.toggle('active', i === this.tool));
    const g = this.gunDef;
    if (this.gunName) this.gunName.textContent = g.name;
    if (this.gunSwatch) this.gunSwatch.style.background = g.css;
    this.gunBox?.classList.toggle('dim', this.toolId !== 'gun');
    if (this.pieceBox) {
      const def = PIECES[this.piece], m = MATERIALS[this.mat];
      const set = (k, v) => { const el = this.pieceBox.querySelector(`[data-piece-${k}]`); if (el) el.textContent = v; };
      set('name', def.name); set('mat', m.name); set('cost', def.cost);
      this.pieceBox.classList.toggle('dim', this.toolId !== 'build');
      this.pieceBox.querySelector('[data-piece-cost]')?.classList.toggle('short', this.inventory[m.id] < def.cost);
    }
    this.pipEls.forEach((el, i) => {
      const open = this.unlocked.has(GUNS[i].id);
      el.classList.toggle('locked', !open);
      el.style.background = open ? GUNS[i].css : '';
    });
    if (this.woodEl) this.woodEl.textContent = this.inventory.wood;
    if (this.brickEl) this.brickEl.textContent = this.inventory.brick;
    if (this.metalEl) this.metalEl.textContent = this.inventory.metal;
  }

  dispose() {
    window.removeEventListener('wheel', this.onWheel, { capture: true });
    this.canvas.removeEventListener('pointerdown', this.onDown, true);
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('blur', this.onCancel);
    this.canvas.removeEventListener('pointermove', this.onMove, true);
    this.canvas.removeEventListener('pointerup', this.onUp, true);
    this.canvas.removeEventListener('pointercancel', this.onCancel, true);
    this.canvas.removeEventListener('contextmenu', this.onMenu, true);
    this.placer.dispose();
    this.grid.dispose();
    this.splats.dispose();
    this.quit();
    clearTimeout(this.barTimer);
    if (this.cm.entities.person?.hold === this.held) this.cm.entities.person.hold = null;
    this.held.dispose();
    this.chests.dispose();
  }
}
