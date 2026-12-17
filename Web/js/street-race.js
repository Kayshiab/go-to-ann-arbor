// Street races (student-features): the race mode (Y) run through the town as it is, traffic and all. A race is made
// where the player is: a route along the streets (city-map.js findRoute) to a landmark a kilometre or two away, or to
// the map's waypoint if one is set, with a checkpoint ring every couple of hundred metres along it. Three, two, one,
// GO, and the clock runs until the last ring. The rings count only in order and only driven through, so a short cut
// gets nowhere; a jump of the car (a teleport, the map, a travel key) or leaving it voids the run. Each route keeps
// its best time and the splits at each ring, so a second run shows AHEAD or BEHIND at every checkpoint; Y during a
// run, or within a few seconds of its end, races the same route again from its start. The speed traps look away
// while a race is on (traffic.js setEventRun, as for the Night Run); a crash still counts.
import * as THREE from 'three/webgpu';
import { save, load, log } from '../lamp-game.js';

const SPACING = 230; // metres between checkpoints along the route
const REACH = 15; // how near a ring's middle the car must pass
const MIN_LEN = 900, MAX_LEN = 2600; // a route's length from here, when one is picked
const JUMP = 45; // metres moved in one frame that can only be a teleport
const BEST_KEY = 'streetRaceBests';
const COUNT = 3; // the countdown's seconds
const RETRY_FOR = 12; // seconds after the finish that Y races the same route again
const MAIZE = 0xffcb05, CYAN = 0x39d3ff;

export function formatRaceTime(t) {
  if (t == null || !Number.isFinite(t)) return '–:––.––';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}
const gap = (d) => `${d <= 0 ? '−' : '+'}${Math.abs(d).toFixed(2)}`;

// a route's points every `step` metres along a polyline, with the way it runs there
function resample(pts, step) {
  const out = [];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], len = Math.hypot(b.x - a.x, b.z - a.z);
    if (!(len > 0.01)) continue;
    const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
    for (let s = carry; s < len; s += step) out.push({ x: a.x + ux * s, z: a.z + uz * s, ux, uz });
    carry = (carry - len) % step;
    if (carry < 0) carry += step;
  }
  return out;
}
const lengthOf = (pts) => { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); return l; };

export class StreetRace {
  // scene; cm: the controller manager; findRoute(fx, fz, tx, tz): a street route (city-map.js); landmarks: [{ id, name,
  // short, x, z }] (city-config.js); placeName(x, z): a place's name for the route's; groundHeight(x, z); notice(text,
  // secs); chime(pos); map: the map system (its waypoint, its raceRoute); traffic: traffic.js's (setEventRun);
  // hud: the element the race's panel goes in (main.js: under the toolbar); onChange()
  constructor({ scene, cm, findRoute, landmarks, placeName, groundHeight, notice, chime = () => {}, map, traffic, hud, onChange = () => {} }) {
    Object.assign(this, { scene, cm, findRoute, landmarks, placeName, groundHeight, notice, chime, map, traffic, onChange });
    this.state = 'idle'; // idle | countdown | racing | done
    this.route = null; // { key, name, start: { x, z, heading }, path, gates: [{ x, z, ux, uz }] }
    this.group = new THREE.Group();
    this.group.name = 'street-race';
    scene.add(this.group);
    this.makeLooks();
    this.makeHud(hud);
  }

  get active() { return this.state === 'countdown' || this.state === 'racing'; }

  makeLooks() {
    this.mat = {
      next: new THREE.MeshBasicNodeMaterial({ color: MAIZE }),
      later: new THREE.MeshBasicNodeMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }),
      finish: new THREE.MeshBasicNodeMaterial({ color: CYAN }),
      beam: new THREE.MeshBasicNodeMaterial({ color: MAIZE, transparent: true, opacity: 0.22, depthWrite: false })
    };
    this.geo = {
      ring: new THREE.TorusGeometry(6.4, 0.32, 10, 48),
      beam: new THREE.CylinderGeometry(0.7, 0.7, 70, 12, 1, true).translate(0, 35, 0)
    };
  }

  makeHud(host) {
    const el = document.createElement('div');
    el.className = 'panel hud-lap street-race-hud';
    el.hidden = true;
    el.innerHTML = '<div class="sr-name"></div><div class="lap-now"><span class="sr-cp"></span><span class="sr-time"></span></div>' +
      '<div class="sr-next"><span class="sr-arrow">↑</span><span class="sr-dist"></span></div>' +
      '<div class="lap-row"><span class="sr-best"></span><span class="sr-gap lap-delta"></span></div>';
    (host || document.body).appendChild(el);
    this.el = el;
    this.elName = el.querySelector('.sr-name'); this.elCp = el.querySelector('.sr-cp'); this.elTime = el.querySelector('.sr-time');
    this.elBest = el.querySelector('.sr-best'); this.elGap = el.querySelector('.sr-gap');
    this.elArrow = el.querySelector('.sr-arrow'); this.elDist = el.querySelector('.sr-dist');
  }

  dispose() {
    this.clearGates();
    this.group.removeFromParent();
    for (const m of Object.values(this.mat)) m.dispose();
    for (const g of Object.values(this.geo)) g.dispose();
    this.el.remove();
    this.traffic?.setEventRun?.(false);
  }

  // --- making a route ----------------------------------------------------------------------------------------------
  // from (x, z) facing `heading`: to the map's waypoint if one is set and far enough, else to a landmark picked at random
  // among those a fair drive away
  plan(x, z, heading) {
    const tries = [];
    const w = this.map?.waypoint;
    if (w && Math.hypot(w.x - x, w.z - z) > 400) tries.push({ id: `wp${Math.round(w.x / 25)},${Math.round(w.z / 25)}`, name: w.name || this.placeName(w.x, w.z), x: w.x, z: w.z });
    const far = this.landmarks.filter((l) => l.art !== 'golf' && l.art !== 'tree' && Number.isFinite(l.x))
      .map((l) => ({ l, d: Math.hypot(l.x - x, l.z - z) })).filter((o) => o.d > MIN_LEN * 0.6 && o.d < MAX_LEN * 0.85);
    for (let k = far.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [far[k], far[j]] = [far[j], far[k]]; }
    for (const { l } of far.slice(0, 12)) tries.push({ id: l.id, name: l.short || l.name, x: l.x, z: l.z });
    for (const to of tries) {
      const pts = this.findRoute(x, z, to.x, to.z);
      // (the route's own streets: it ends at the last junction before the place, not across its lawn or through it)
      if (!pts || pts.length < 4) continue;
      const path = pts.slice(0, -1);
      const len = lengthOf(path);
      if (len < MIN_LEN * (to.id.startsWith('wp') ? 0.4 : 1) || len > MAX_LEN * 1.4) continue;
      const startName = this.placeName(x, z);
      return {
        key: `${Math.round(x / 25)},${Math.round(z / 25)}>${to.id}`,
        name: `${startName} to ${to.name}`, to: to.name,
        start: { x, z, heading }, path, length: len
      };
    }
    return null;
  }

  // the checkpoints along the route: one every SPACING metres, and the finish at its end
  layGates(route) {
    const marks = resample(route.path, SPACING).slice(1);
    const end = route.path.at(-1), before = route.path.at(-2);
    const el = Math.hypot(end.x - before.x, end.z - before.z) || 1;
    // (none too close to the finish)
    while (marks.length && Math.hypot(marks.at(-1).x - end.x, marks.at(-1).z - end.z) < SPACING * 0.5) marks.pop();
    marks.push({ x: end.x, z: end.z, ux: (end.x - before.x) / el, uz: (end.z - before.z) / el });
    route.gates = marks;
  }

  clearGates() {
    for (const g of this.gateObjects || []) g.removeFromParent();
    this.gateObjects = [];
  }
  drawGates() {
    this.clearGates();
    const { gates } = this.route;
    gates.forEach((g, i) => {
      const o = new THREE.Group();
      const ring = new THREE.Mesh(this.geo.ring, this.mat.later);
      ring.position.y = 6.6;
      const beam = new THREE.Mesh(this.geo.beam, this.mat.beam);
      o.add(ring, beam);
      o.position.set(g.x, this.groundHeight(g.x, g.z), g.z);
      // (the ring stands across the road, facing along it)
      o.rotation.y = Math.atan2(g.ux, g.uz);
      o.userData = { ring, beam, finish: i === gates.length - 1 };
      this.group.add(o);
      this.gateObjects.push(o);
    });
    // (the town's matrices are set once and left, main.js: these are set as they're put down, and the next ring's
    // again each frame as it turns)
    this.group.updateMatrixWorld(true);
    this.showGates();
  }
  // the next ring bright, the one after it faint, the finish in cyan, the passed ones gone
  showGates() {
    this.gateObjects.forEach((o, i) => {
      const { ring, beam, finish } = o.userData;
      o.visible = i >= this.next && i <= this.next + 1;
      ring.material = i === this.next ? (finish ? this.mat.finish : this.mat.next) : this.mat.later;
      beam.visible = i === this.next;
    });
  }

  // --- running it --------------------------------------------------------------------------------------------------
  // Y: a new route from where the car is (`again`: the last one, from its start)
  start(again = false) {
    const car = this.cm.entities.car;
    if (this.cm.activeMode !== 'car') { this.notice('Get in a car to race', 2); return false; }
    let route = again ? this.route : null;
    if (!route) {
      route = this.plan(car.position.x, car.position.z, car.heading);
      if (!route) { this.notice('No race from here: drive into town and try again', 3); return false; }
      this.layGates(route);
    }
    this.route = route;
    // back on the start, facing the way the route goes, standing still
    const s = route.start, p1 = route.path[1] || route.path[0];
    const heading = Math.atan2(p1.x - s.x, p1.z - s.z);
    this.cm.teleportActiveTo(s.x, s.z, heading);
    this.cm.stopCar(car);
    this.next = 0;
    this.t = 0;
    this.splits = [];
    this.countdown = COUNT + 0.6;
    this.lastShown = null;
    this.state = 'countdown';
    this.last = { x: s.x, z: s.z };
    this.best = (load(BEST_KEY) || {})[route.key] || null;
    this.drawGates();
    this.map.raceRoute = route.path;
    this.map.waypoint = { x: route.gates[0].x, z: route.gates[0].z, name: 'Checkpoint 1' };
    this.traffic?.setEventRun?.(true);
    this.el.hidden = false;
    this.elName.textContent = `${route.name} · ${(route.length / 1000).toFixed(1)} km`;
    this.notice(`Street race to ${route.to}: ${route.gates.length} checkpoints${this.best ? ` · best ${formatRaceTime(this.best.t)}` : ''}`, 3);
    log(`[street race] ${again ? 'again' : 'new'}: ${route.name}, ${Math.round(route.length)} m, ${route.gates.length} checkpoints, key ${route.key}`);
    this.drawHud();
    this.onChange();
    return true;
  }

  // the run over: `why` said; `clear`: the route's rings and line taken off too
  stop(why = null) {
    if (why) this.notice(why, 3);
    this.state = this.state === 'done' ? 'done' : 'idle';
    this.clearGates();
    this.map.raceRoute = null;
    if (this.map.waypoint?.name?.startsWith('Checkpoint') || this.map.waypoint?.name === 'Finish') this.map.waypoint = null;
    this.traffic?.setEventRun?.(false);
    this.el.hidden = true;
    this.onChange();
  }

  // each frame
  update(dt) {
    if (this.state === 'done') {
      this.doneFor -= dt;
      if (this.doneFor <= 0) { this.state = 'idle'; this.el.hidden = true; }
      return;
    }
    if (!this.active) return;
    const cm = this.cm, car = cm.entities.car;
    if (cm.activeMode !== 'car') { this.stop('Race over: you left the car'); return; }
    const p = car.position;
    if (Math.hypot(p.x - this.last.x, p.z - this.last.z) > JUMP) { this.stop('Race void: the car jumped across town'); return; }
    this.last = { x: p.x, z: p.z };
    if (this.state === 'countdown') {
      cm.stopCar(car);
      this.countdown -= dt;
      const n = Math.ceil(this.countdown - 0.6);
      if (n !== this.lastShown) {
        this.lastShown = n;
        if (n > 0) this.notice(String(n), 0.8);
      }
      if (this.countdown <= 0.6) { this.state = 'racing'; this.notice('GO!', 1); this.chime(p); }
      this.drawHud();
      return;
    }
    this.t += dt;
    // the next ring turns slowly and breathes, to be seen from down the street
    const o = this.gateObjects[this.next];
    if (o) { const r = o.userData.ring; r.rotation.z += dt * 0.8; r.scale.setScalar(1 + 0.06 * Math.sin(this.t * 4)); o.updateMatrixWorld(true); }
    const g = this.route.gates[this.next];
    if (Math.hypot(p.x - g.x, p.z - g.z) < REACH) this.passGate();
    this.drawHud();
  }

  passGate() {
    const gates = this.route.gates, i = this.next;
    this.splits.push(this.t);
    const bestSplit = this.best?.splits?.[i];
    const d = bestSplit != null ? this.t - bestSplit : null;
    this.gapText = d == null ? '' : `${gap(d)} ${d <= 0 ? 'AHEAD' : 'BEHIND'}`;
    this.gapFor = 3;
    this.gapGood = d != null && d <= 0;
    this.chime(this.cm.entities.car.position);
    this.next++;
    if (this.next >= gates.length) { this.finish(); return; }
    const n = gates[this.next];
    this.map.waypoint = { x: n.x, z: n.z, name: this.next === gates.length - 1 ? 'Finish' : `Checkpoint ${this.next + 1}` };
    this.showGates();
  }

  finish() {
    const t = this.t, all = load(BEST_KEY) || {}, best = all[this.route.key];
    const isBest = !best || t < best.t;
    if (isBest) { all[this.route.key] = { t, splits: this.splits, name: this.route.name }; save(BEST_KEY, all); }
    const was = best ? ` · ${gap(t - best.t)} on your best` : '';
    log(`[street race] finished ${this.route.name} in ${formatRaceTime(t)}${isBest ? ' (best)' : ''}`);
    this.state = 'done';
    this.doneFor = RETRY_FOR;
    this.best = isBest ? all[this.route.key] : best;
    this.clearGates();
    this.map.raceRoute = null;
    if (this.map.waypoint?.name === 'Finish') this.map.waypoint = null;
    this.traffic?.setEventRun?.(false);
    this.notice(`${isBest ? 'New best! ' : ''}${formatRaceTime(t)} to ${this.route.to}${isBest ? '' : was} · Y to race it again`, 5);
    this.drawHud();
    this.onChange();
  }

  // Y: during a run or just after one, the same route again; otherwise a new one from here
  key() {
    if (this.active || this.state === 'done') return this.start(true);
    return this.start(false);
  }

  drawHud() {
    if (this.el.hidden) return;
    const n = this.route.gates.length;
    const cp = this.state === 'done' ? 'Finished' : this.state === 'countdown' ? 'Get ready' : `Checkpoint ${Math.min(this.next + 1, n)} / ${n}`;
    const time = this.state === 'countdown' ? formatRaceTime(0) : formatRaceTime(this.t);
    if (this.elCp.textContent !== cp) this.elCp.textContent = cp;
    if (this.elTime.textContent !== time) this.elTime.textContent = time;
    // the way to the next ring from the way the car faces, and how far (#25's arrow to the next checkpoint)
    const g = this.route.gates[this.next], car = this.cm.entities.car;
    if (g && this.active) {
      const rel = Math.atan2(g.x - car.position.x, g.z - car.position.z) - car.heading;
      const deg = Math.round(-Math.atan2(Math.sin(rel), Math.cos(rel)) * 180 / Math.PI);
      this.elArrow.style.transform = `rotate(${deg}deg)`;
      const m = Math.hypot(g.x - car.position.x, g.z - car.position.z);
      const dist = `${m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`} to ${this.next === this.route.gates.length - 1 ? 'the finish' : 'the next ring'}`;
      if (this.elDist.textContent !== dist) this.elDist.textContent = dist;
    }
    this.elArrow.parentElement.hidden = !this.active;
    const best = `Best ${formatRaceTime(this.best?.t)}`;
    if (this.elBest.textContent !== best) this.elBest.textContent = best;
    if (this.gapFor > 0) {
      this.gapFor -= 1 / 60;
      this.elGap.textContent = this.gapText;
      this.elGap.className = `sr-gap lap-delta ${this.gapGood ? 'faster' : 'slower'}`;
    } else if (this.elGap.textContent) { this.elGap.textContent = ''; this.elGap.className = 'sr-gap lap-delta'; }
  }
}
