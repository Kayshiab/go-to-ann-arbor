// Walk up to a mapped tee to practice a hole or start a full round. Golf shots share
// the terrain, course surfaces and wind used by the scene. Full rounds save at each
// tee and after each shot, with local bests tracked by course and setup.
import * as THREE from 'three/webgpu';
import { GolfGrass } from './golf-grass.js';
import { TurfImpacts } from './golf-impacts.js';
import { GolfHoleMap } from './golf-hole-map.js';
import { golfTurfFocus } from './tsl-materials.js';
import { phoneCanvas } from './device-tier.js';
import { hot, log, random, rumble, sound, save, load, BUTTON } from '../lamp-game.js';
import { setupSceneCulling } from './scene-culling.js';
import { layOutHoles, mowAngle } from './golf.js';
import { GOLF_HOLES } from './golf-holes.js';
import { GOLF_COURSES } from './golf-courses.js';
import { LESLIE_PARK, LESLIE_TEE_COLORS, LESLIE_TEE_SETS, LESLIE_TEE_BOXES, LESLIE_COMBO_GOLD } from './leslie-park-tees.js';
import { GEO } from './city-geodata.js';
import { groundHeight, waterLevel, riverDepth } from './terrain.js';
import { BALL_R, FLIGHT_START_LIFT, GOLF_TURF_LIFT, SHOT_STEP, SURFACE, launchSpeed, rollResistance, slope, stepBall } from './golf-physics.js';

import { prepareGolfPhysics, releaseRapierShot, stepRapierBall } from './golf-rapier.js';

// the courses' grass is drawn over the ground a little above its height (golf.js lays it on the city's lawn): the ball,
// the markers and the aim sit on top of it
const TEE_MARKS_V = 4; // raised when the tee markers and boards change, so the open game builds them again
const turf = (x, z) => groundHeight(x, z) + GOLF_TURF_LIFT;

const DEFAULT_SETTINGS = { swing: 'Three-click', difficulty: 'Medium', tees: 'Standard', green: 'Standard' };
const ANGLE = { Low: 0.75, Normal: 1, High: 1.25 };
const SPIN = { Stop: 1.25, Normal: 1, Run: 0.75 };
const DIFFICULTY = { Easy: [0.75, 1.4], Medium: [1, 1], Hard: [1.25, 0.7] };
const precisionPutt = (shot) => shot.putt && shot.settings.swing === 'Three-click';
const distanceLabel = (metres, putt) => putt ? `${(metres / 0.3048).toFixed(1)} ft` : `${Math.round(metres * YD)} yd`;
const relativeScore = (strokes, par) => strokes === par ? 'E' : strokes > par ? `+${strokes - par}` : String(strokes - par);
const holeSets = (name) => name === 'Georgetown Country Club' ? ['9 holes'] : ['All 18', 'Front 9', 'Back 9'];
const courseName = (name) => name === 'hh' ? 'Huron Hills' : name;
const settingsFor = (name, settings) => {
  const result = { ...DEFAULT_SETTINGS, ...settings };
  const sets = holeSets(name);
  if (!sets.includes(result.holeSet)) result.holeSet = sets[0];
  if (!Object.hasOwn(DIFFICULTY, result.difficulty)) result.difficulty = 'Medium';
  if (name !== LESLIE_PARK || !LESLIE_TEE_SETS.includes(result.tees)) result.tees = 'Standard';
  return result;
};
const legacyDivision = (name, s) => [name, s.swing, s.tees, s.green];
const division = (name, s) => JSON.stringify([...legacyDivision(name, s), s.holeSet, s.difficulty, ...(s.physics === 'rapier' ? ['rapier'] : [])]);
const bestFor = (name, s, bests = load('golfDivisionBest') || {}) =>
  bests[division(name, s)] ?? (s.physics !== 'rapier' && s.difficulty === 'Medium' && s.holeSet === holeSets(name)[0]
    ? bests[JSON.stringify(legacyDivision(name, s))] ??
      (s.swing === DEFAULT_SETTINGS.swing && s.tees === DEFAULT_SETTINGS.tees && s.green === DEFAULT_SETTINGS.green
        ? load('golfBest')?.[name] : undefined) : undefined);
const roundHoles = (name, set) => course().holes.map((h, i) => ({ h, i }))
  .filter(({ h }) => h.course === name && (set === 'Front 9' ? h.ref <= 9 : set === 'Back 9' ? h.ref >= 10 : true))
  .sort((a, b) => a.h.ref - b.h.ref).map(({ i }) => i);
const holeAtTee = (hole, tees) => hole.teeLayouts?.[tees] ?? hole;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

const YD = 1.0936;
const FAST_HOLD_MS = 250;
const MAX_SHOT_STEPS = 96;
// carry in metres at full power, launch angle in degrees and backspin in rpm (a good amateur's, as a launch monitor
// reads them), and how far a full shot runs on after landing on a fairway (its roll-out, set from these rather than
// from how the ball meets the turf). The ball flies through the air (flight): drag, the lift its backspin gives and
// the wind, so it climbs, hangs and drops steeply as a real one does
const CLUBS = [
  { id: 'driver', name: 'Driver', carry: 205, launch: 12.5, spin: 2800, run: 24, tee: true, rough: 0.68 },
  { id: '3w', name: '3 Wood', carry: 185, launch: 11.5, spin: 3600, run: 16, rough: 0.68 },
  { id: '5w', name: '5 Wood', carry: 175, launch: 13.5, spin: 4100, run: 13, rough: 0.68 },
  { id: '3i', name: '3 Iron', carry: 168, launch: 13.5, spin: 4500, run: 12, rough: 0.76 },
  { id: '4i', name: '4 Iron', carry: 161, launch: 14.25, spin: 4900, run: 10, rough: 0.76 },
  { id: '5i', name: '5 Iron', carry: 155, launch: 15, spin: 5300, run: 9, rough: 0.76 },
  { id: '6i', name: '6 Iron', carry: 145, launch: 16.75, spin: 6050, run: 7.5, rough: 0.76 },
  { id: '7i', name: '7 Iron', carry: 135, launch: 18.5, spin: 6800, run: 6, rough: 0.76 },
  { id: '8i', name: '8 Iron', carry: 123.5, launch: 21.25, spin: 7600, run: 5, rough: 0.76 },
  { id: '9i', name: '9 Iron', carry: 112, launch: 24, spin: 8400, run: 4, rough: 0.76 },
  { id: 'pw', name: 'Pitching Wedge', carry: 85, launch: 29, spin: 9300, run: 2.5, rough: 0.84 },
  { id: 'sw', name: 'Sand Wedge', carry: 55, launch: 35, spin: 9800, run: 1.5, rough: 0.84, bunker: 0.85 },
  { id: 'lw', name: 'Lob Wedge', carry: 32, launch: 42, spin: 10500, run: 1, rough: 0.84 },
  { id: 'putter', name: 'Putter', carry: 24, launch: 0, putt: true }
];
const PUTTER = CLUBS.length - 1;
const SAVED_CLUBS = ['driver', '3w', '5i', '7i', '9i', 'pw', 'sw', 'lw', 'putter'];
const PREVIEW_PHASES = ['address', 'power', 'accuracy', 'spin'];
// The trees on the course (their trunks the city's colliders, knockdowns.js): a trunk is solid up to where the crown
// begins, the crown a round mass of branches the ball may clip and drop out of
const TRUNK_TOP = 0.45, CROWN_Y = 0.62, CROWN_RY = 0.36, CROWN_RX = 0.3;
const ZERO_WIND = { x: 0, z: 0 };
const WIND_DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function formatWind({ x, z }) {
  const speed = (Math.hypot(x, z) * 2.237).toFixed(1);
  if (speed === '0.0') return 'Wind calm';
  const octant = Math.round(Math.atan2(x, -z) / (Math.PI / 4));
  return `Wind ${speed} mph toward ${WIND_DIRECTIONS[(octant + 8) % 8]}`;
}
const RESULT = { '-3': 'Albatross', '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double bogey', 3: 'Triple bogey' };

const hash01 = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
function inFlat(f, x, z) {
  let inside = false;
  for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) {
    const xi = f[i], zi = f[i + 1], xj = f[j], zj = f[j + 1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
const centre = (f) => { let x = 0, z = 0; for (let i = 0; i < f.length; i += 2) { x += f[i]; z += f[i + 1]; } return [x / (f.length / 2), z / (f.length / 2)]; };
const lineLength = (L) => { let s = 0; for (let i = 2; i < L.length; i += 2) s += Math.hypot(L[i] - L[i - 2], L[i + 1] - L[i - 1]); return s; };
const parFor = (m) => (m < 215 ? 3 : m < 420 ? 4 : 5);
function hazardEdges(rings, origin, cx, cz, reach) {
  const cuts = [0];
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const x = ring[i] - origin.x, z = ring[i + 1] - origin.z;
      const ex = ring[j] - ring[i], ez = ring[j + 1] - ring[i + 1];
      const cross = cx * ez - cz * ex;
      if (Math.abs(cross) < 1e-8) continue;
      const u = (x * cz - z * cx) / cross;
      const d = (x * ez - z * ex) / cross;
      if (u >= 0 && u < 1 && d > 0) cuts.push(d);
    }
  }
  cuts.sort((a, b) => a - b);
  const spans = [];
  for (let i = 1; i < cuts.length && cuts[i - 1] <= reach; i++) {
    const near = cuts[i - 1], far = cuts[i], mid = (near + far) / 2;
    if (far > near && rings.reduce((inside, ring) =>
      inside !== inFlat(ring, origin.x + cx * mid, origin.z + cz * mid), false)) spans.push([near, far]);
  }
  return spans;
}

function distToLine(L, x, z) {
  let best = Infinity;
  for (let i = 2; i < L.length; i += 2) {
    const ax = L[i - 2], az = L[i - 1], dx = L[i] - ax, dz = L[i + 1] - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
}

// The holes and the surfaces they're played on, worked out once from the course data
let COURSE = null;
function course() {
  if (COURSE?.v === 6) return COURSE;
  const golf = GEO.golf ? layOutHoles(GEO.golf) : { greens: [], tees: [], bunkers: [], fairways: [], pins: [] };
  const holes = [];
  // Huron Hills, as mapped: the tee 4 m along each hole's line, the pin as golf.js places it on the green
  let hx0 = Infinity, hx1 = -Infinity, hz0 = Infinity, hz1 = -Infinity;
  for (const h of GOLF_HOLES) {
    const L = h.line, n = L.length;
    for (let i = 0; i < n; i += 2) { hx0 = Math.min(hx0, L[i]); hx1 = Math.max(hx1, L[i]); hz0 = Math.min(hz0, L[i + 1]); hz1 = Math.max(hz1, L[i + 1]); }
    const ta = Math.atan2(L[3] - L[1], L[2] - L[0]), gx = L[n - 2], gz = L[n - 1], r = hash01(gx, gz);
    const tee = [L[0] + Math.cos(ta) * 4, L[1] + Math.sin(ta) * 4], pin = [gx + (r - 0.5) * 5, gz + (hash01(gz, gx) - 0.5) * 4];
    holes.push({ ref: Number(h.ref) || holes.length + 1, course: 'hh', tee, pin, line: [tee[0], tee[1], ...L.slice(2, -2), pin[0], pin[1]], par: h.par || parFor(lineLength(L)) });
  }
  // every other course's numbered holes, as mapped: the tee on the mapped tee box nearest the hole's start,
  // the pin on the green nearest its end (the line's own ends where the map has none there)
  const teeAt = golf.tees.map((r) => centre(r[0]));
  const nearest = (pts, x, z, r) => { let best = null, bd = r; for (const q of pts) { const d = Math.hypot(q[0] - x, q[1] - z); if (d < bd) { bd = d; best = q; } } return best; };
  const pinAt = [];
  for (let i = 0; i < golf.pins.length; i += 2) pinAt.push([golf.pins[i], golf.pins[i + 1]]);
  const sizes = {};
  for (const c of GOLF_COURSES) {
    for (const h of c.holes) {
      const L = h.line, n = L.length;
      const tee = [...(nearest(teeAt, L[0], L[1], 35) || [L[0], L[1]])], pin = [...(nearest(pinAt, L[n - 2], L[n - 1], 40) || [L[n - 2], L[n - 1]])];
      const hole = { ref: Number(h.ref) || c.holes.indexOf(h) + 1, course: c.name, tee, pin, line: [tee[0], tee[1], ...L.slice(2, -2), pin[0], pin[1]], par: h.par || parFor(lineLength(L)) };
      if (c.name === LESLIE_PARK) {
        hole.teeLayouts = Object.fromEntries(Object.keys(LESLIE_TEE_COLORS).map((color, i) => {
          const [yardage, x, z] = LESLIE_TEE_BOXES[hole.ref - 1][i];
          return [color, { ...hole, tee: [x, z], line: [x, z, ...hole.line.slice(2)], yardage }];
        }));
        hole.teeLayouts['White/Gold'] = hole.teeLayouts[LESLIE_COMBO_GOLD.has(hole.ref) ? 'Gold' : 'White'];
      }
      holes.push(hole);
    }
    sizes[c.name] = c.holes.length;
  }
  const ring = (rings) => rings.map((r) => {
    const f = r[0];
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < f.length; i += 2) { x0 = Math.min(x0, f[i]); x1 = Math.max(x1, f[i]); z0 = Math.min(z0, f[i + 1]); z1 = Math.max(z1, f[i + 1]); }
    return { f, rings: r, x0, x1, z0, z1 };
  });
  COURSE = { v: 6, holes, greens: ring(golf.greens), bunkers: ring(golf.bunkers), tees: ring(golf.tees), fairways: ring(golf.fairways), water: ring(GEO.water || []) };
  for (const green of COURSE.greens) {
    const points = [];
    for (let i = 0; i < green.f.length; i += 2) points.push({ x: green.f[i], z: green.f[i + 1] });
    const angle = mowAngle(points) + Math.PI / 4;
    green.grainX = Math.cos(angle);
    green.grainZ = Math.sin(angle);
  }
  log(`[golf] ${holes.length} holes to play: Huron Hills ${GOLF_HOLES.length}, ${Object.entries(sizes).map(([k, v]) => `${k.replace(/ (Golf|Country) .*/, '')} ${v}`).join(', ')}`);
  return COURSE;
}
const containsSurface = (r, x, z) =>
  x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1 && inFlat(r.f, x, z);
const greenAt = (x, z) => course().greens.find((r) => containsSurface(r, x, z));
function surfaceAt(x, z, green = Boolean(greenAt(x, z))) {
  const c = course();
  if (green) return 'green';
  if (c.bunkers.some((r) => containsSurface(r, x, z))) return 'bunker';
  if (c.tees.some((r) => containsSurface(r, x, z))) return 'tee';
  if (c.fairways.some((r) => containsSurface(r, x, z))) return 'fairway';
  return 'rough';
}
function nearGreen(x, z) {
  const fringe = 3;
  return course().greens.some(({ f, x0, x1, z0, z1 }) => {
    if (x < x0 - fringe || x > x1 + fringe || z < z0 - fringe || z > z1 + fringe) return false;
    return distToLine(f, x, z) < fringe || distToLine([...f.slice(-2), ...f.slice(0, 2)], x, z) < fringe;
  });
}

function inWater(x, z) {
  const level = waterLevel(x, z);
  return level != null && riverDepth(x, z) > 0.08 && groundHeight(x, z) < level;
}

const SHOT_WORLD = { turf, greenAt, surfaceAt, inWater };

// a club's sound: a sharp click over a short burst of air for a full shot, a soft tock for a putt; and the ball rattling
// into the cup
// a club meeting the ball: a hard click as the face hits, a short bright metallic ring from the clubhead (a few
// partials that don't share a root, as struck steel and titanium don't), a dry crack under it, then the air
// tearing as the ball leaves; a putt is a soft, low, wooden "tock" with almost no ring and no air
function strikeSound(putt) {
  const R = 48000, n = Math.round(R * (putt ? 0.12 : 0.42)), out = new Float32Array(n);
  let s = 0x1234567, lo = 0, bp = 0, hp = 0;
  const ring = putt ? [[1180, 120, 0.5], [2650, 220, 0.18]] : [[1720, 46, 0.32], [3140, 62, 0.26], [4630, 85, 0.2], [6900, 130, 0.12]];
  for (let i = 0; i < n; i++) {
    const t = i / R;
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    const noise = ((s >>> 0) / 4294967296) * 2 - 1;
    // the click: a few hundredths of a millisecond of bright noise
    const click = noise * Math.exp(-t * (putt ? 900 : 1400)) * (putt ? 0.5 : 0.9);
    let v = 0;
    for (const [hz, k, a] of ring) v += Math.sin(2 * Math.PI * hz * t) * Math.exp(-t * k) * a;
    // the crack: low-passed noise, quick
    lo += (noise - lo) * (putt ? 0.08 : 0.25);
    const crack = lo * Math.exp(-t * (putt ? 140 : 60)) * (putt ? 0.9 : 1.2);
    // the air: noise band-passed round 1.5-3 kHz, swelling just after the hit and dying away
    hp = noise - bp; bp += hp * 0.32;
    const air = putt ? 0 : (noise - bp) * 0.5 * (1 - Math.exp(-t * 60)) * Math.exp(-t * 9) * 0.22;
    out[i] = Math.tanh((click + v + crack + air) * 1.4) * 0.75;
  }
  return sound.samples(out, R, putt ? 'putt' : 'club');
}
function cupSound() {
  const n = Math.round(48000 * 0.45), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / 48000;
    let v = 0;
    for (const [at, hz, k] of [[0, 520, 1], [0.11, 610, 0.7], [0.19, 470, 0.5], [0.25, 560, 0.35]]) {
      if (t >= at) v += Math.sin(2 * Math.PI * hz * (t - at)) * Math.exp(-(t - at) * 38) * k;
    }
    out[i] = v * 0.5;
  }
  return sound.samples(out, 48000, 'cup');
}

// two indexed shapes with the same attributes as one
function mergeTwo(a, b) {
  const out = new THREE.BufferGeometry(), na = a.attributes.position.count;
  for (const k of ['position', 'normal', 'uv']) {
    const A = a.attributes[k].array, B = b.attributes[k].array, C = new Float32Array(A.length + B.length);
    C.set(A); C.set(B, A.length);
    out.setAttribute(k, new THREE.BufferAttribute(C, a.attributes[k].itemSize));
  }
  const ia = a.index.array, ib = b.index.array, idx = new Uint32Array(ia.length + ib.length);
  idx.set(ia); for (let i = 0; i < ib.length; i++) idx[ia.length + i] = ib[i] + na;
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  a.dispose(); b.dispose();
  return out;
}

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);

export class GolfPlay {
  constructor({ scene, cm, cameraSystem, notice, soundOn, onChange }) {
    this.scene = scene;
    this.cm = cm;
    this.cameraSystem = cameraSystem;
    this.notice = notice;
    this.soundOn = soundOn;
    this.onChange = onChange;
    this.on = null; // the round being played
    this.sounds = { v: 2, club: strikeSound(false), putt: strikeSound(true), cup: cupSound() };
    this.build();
  }

  build() {
    const g = this.group = new THREE.Group();
    g.name = 'GolfPlay';
    this.grass = new GolfGrass(g, GEO.golf);
    g.visible = false;
    const white = new THREE.MeshStandardNodeMaterial({ color: 0xffffff, roughness: 0.35, emissive: 0x9a9a9a });
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 16, 12), white);
    this.ball.castShadow = true;
    // the club: a steel shaft with a black grip and a head
    const club = this.club = new THREE.Group();
    const steel = new THREE.MeshStandardNodeMaterial({ color: 0xc9ccd0, metalness: 0.9, roughness: 0.3 });
    const black = new THREE.MeshStandardNodeMaterial({ color: 0x1b1b1d, roughness: 0.7 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0075, 1, 8).translate(0, 0.5, 0), steel);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.011, 0.26, 10).translate(0, 0.13, 0), black);
    this.head = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.045, 0.06).translate(0.035, 0, 0), steel);
    shaft.castShadow = grip.castShadow = this.head.castShadow = true;
    club.add(shaft, grip, this.head);
    this.shaft = shaft;
    this.puttPreview = load('golfLandingPreview') !== false;
    this.previewHolds = new Set();
    this.previewGroup = new THREE.Group();
    const markerMaterial = new THREE.MeshBasicNodeMaterial({ color: 0xffdc75, side: THREE.DoubleSide });
    this.carryMarker = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 32).rotateX(-Math.PI / 2), markerMaterial);
    this.endMarker = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.5, 32).rotateX(-Math.PI / 2), markerMaterial);
    this.rollLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicNodeMaterial({ color: 0xffdc75 }));
    this.previewGroup.add(this.carryMarker, this.endMarker, this.rollLine);
    this.ghostBall = new THREE.Mesh(new THREE.SphereGeometry(BALL_R * 2, 12, 8),
      new THREE.MeshBasicNodeMaterial({ color: 0x67dfff, transparent: true, opacity: 0.65, depthWrite: false }));
    this.ghostTrail = new THREE.Line(new THREE.BufferGeometry(),
      new THREE.LineBasicNodeMaterial({ color: 0x67dfff, transparent: true, opacity: 0.55, depthWrite: false }));
    this.ghostBall.visible = this.ghostTrail.visible = this.previewGroup.visible = false;
    g.add(this.ball, club, this.previewGroup, this.ghostBall, this.ghostTrail);
    this.scene.add(g);
    this.buildTeeMarks();
    // the hole, the stroke and the club, in plain words under the place signs; the power meter under it while swinging
    const line = this.line = document.createElement('div');
    line.className = 'golf-line';
    line.innerHTML = `<div class="golf-words"><span data-golf-summary></span></div>
      <div class="golf-flight" hidden>
        <span class="golf-fast-hint" aria-live="polite"></span>
        <button type="button" class="golf-fast"><span>Fast-forward</span> <kbd data-key="KeyF" data-pad="Y">F</kbd></button>
      </div>
      <div class="golf-controls">
        <div class="golf-address">
          <label>Club <select class="golf-club" aria-keyshortcuts="C"></select></label>
          <button type="button" class="golf-preview" aria-keyshortcuts="P"><span>Hold to preview</span> <kbd data-key="KeyP" data-pad="LT">P</kbd></button>
          <button type="button" class="golf-read" aria-keyshortcuts="R">Read green <kbd data-key="KeyR">R</kbd></button>
          <button type="button" class="golf-tap-in">Tap in <kbd data-pad="DOWN"></kbd></button>
        </div>
        <span class="golf-putt-lock" aria-live="polite" hidden></span>
        <button type="button" class="golf-swing" aria-keyshortcuts="Space E"><span>Start swing</span> <kbd data-key="Space" data-pad="A">Space</kbd></button>
      </div>`;
    document.body.appendChild(line);
    const clubPanel = this.clubPanel = document.createElement('div');
    clubPanel.className = 'golf-club-panel';
    clubPanel.hidden = true;
    clubPanel.innerHTML = `<strong></strong><span></span><div class="golf-side-controls" hidden>
            <button type="button" class="golf-help">Help</button>
            <button type="button" data-aim="-1" aria-label="Aim left" aria-keyshortcuts="A ArrowLeft">←</button>
            <button type="button" data-aim="1" aria-label="Aim right" aria-keyshortcuts="D ArrowRight">→</button>
            <details><summary>Trajectory <span data-trajectory-value></span></summary><label><select aria-label="Trajectory" class="golf-trajectory" aria-keyshortcuts="T"><option>Low</option><option selected>Normal</option><option>High</option></select></label></details>
            <button class="golf-spin" type="button" aria-pressed="false">Timed spin: Off</button>
            <details><summary>Shot shape</summary><label>Draw <input class="golf-shape" aria-label="Shot shape" type="range" min="-1" max="1" step="0.05" value="0" list="golf-shape-marks"> Cut</label></details>
            <datalist id="golf-shape-marks"><option value="-0.5"><option value="0"><option value="0.5"></datalist>
            <details><summary>Shot path <span data-path-value></span></summary><label><select aria-label="Shot path" class="golf-path"><option>Off</option><option>Prediction only</option><option>Actual only</option><option>Both</option></select></label></details>
            <button type="button" class="golf-book" aria-keyshortcuts="Y">Yardage book <kbd data-key="KeyY" data-pad="Y">Y</kbd></button>
            <button type="button" class="golf-putt-preview" aria-keyshortcuts="P">Putt preview <kbd data-key="KeyP">P</kbd></button>
</div>`;
    this.sideControls = clubPanel.querySelector('.golf-side-controls');
    this.helpButton = this.sideControls.querySelector('.golf-help');
    this.helpButton.onclick = () => this.showHelp();
    this.sideMenus = [...this.sideControls.querySelectorAll('details')];
    for (const menu of this.sideMenus) {
      menu.querySelector('summary').addEventListener('click', () => {
        if (!menu.open) this.closeShotMenus(menu);
      });
    }
    this.dismissShotMenus = (event) => {
      if (event.type === 'keydown' ? event.key === 'Escape' : !this.sideControls.contains(event.target)) {
        this.closeShotMenus();
      }
    };
    document.addEventListener('pointerdown', this.dismissShotMenus);
    document.addEventListener('keydown', this.dismissShotMenus);
    this.clubPanelName = clubPanel.querySelector('strong');
    this.clubPanelRange = clubPanel.querySelector('span');
    line.after(clubPanel);
    this.impacts = new TurfImpacts(this.group, groundHeight);
    this.flightControls = line.querySelector('.golf-flight');
    this.fastHint = line.querySelector('.golf-fast-hint');
    this.holdStartedAt = null;
    this.fastButton = line.querySelector('.golf-fast');
    this.fastButton.onclick = () => this.fastForward();
    this.fastButton.onkeydown = (event) => {
      if (event.repeat) event.preventDefault();
    };
    this.words = line.querySelector('[data-golf-summary]');
    this.addressControls = line.querySelector('.golf-address');
    this.puttLock = line.querySelector('.golf-putt-lock');
    this.tapButton = line.querySelector('.golf-tap-in');
    this.tapButton.onclick = () => this.tapIn();
    const minimap = this.minimap = document.createElement('button');
    minimap.type = 'button';
    minimap.className = 'golf-minimap panel';
    minimap.setAttribute('aria-label', 'Open yardage book');
    minimap.title = 'Yardage book';
    minimap.hidden = true;
    minimap.innerHTML = '<canvas width="216" height="154" aria-hidden="true"></canvas>';
    minimap.onclick = () => this.yardageBook();
    document.body.appendChild(minimap);
    this.meter = document.createElement('div');
    this.meter.className = 'golf-arc-meter';
    this.meter.hidden = true;
    const powerArc = 'M 14 68 A 48 48 0 0 1 106 68';
    const timingArc = 'M 30 68 A 33 33 0 0 1 90 68';
    this.meter.innerHTML = `<svg viewBox="0 0 120 80" aria-hidden="true">
      <path class="arc-track" d="${powerArc}"/><path class="arc-fill" pathLength="100" d="${powerArc}"/>
      <path class="arc-ticks" pathLength="100" d="${powerArc}"/>
      <path class="arc-suggested" pathLength="100" d="${powerArc}"/>
      <path class="arc-track arc-inner" d="${timingArc}"/>
      <path class="arc-target" pathLength="100" d="${timingArc}"/>
      <path class="arc-cursor" pathLength="100" d="${timingArc}"/>
      </svg><strong></strong><span class="golf-live-distance"></span>
      <span class="golf-suggested-label" hidden></span>
      <div class="golf-spin-meter" hidden>
        <div class="golf-spin-track"><i></i></div>
        <div class="golf-spin-zones"><span>Run</span><span>Neutral</span><span>Backspin</span></div>
        <strong class="golf-spin-result"></strong>
      </div>`;
    document.body.appendChild(this.meter);
    this.shape = this.sideControls.querySelector('.golf-shape');
    this.pathMode = this.sideControls.querySelector('.golf-path');
    this.shape.oninput = () => { this.on.shape = Number(this.shape.value); this.say(); };
    this.pathMode.onchange = () => { this.say(); this.updateShotPath(); };
    this.controls = line.querySelector('.golf-controls');
    this.clubSelect = line.querySelector('.golf-club');
    this.trajectory = this.sideControls.querySelector('.golf-trajectory');
    this.spin = this.sideControls.querySelector('.golf-spin');
    this.read = line.querySelector('.golf-read');
    this.swingButton = line.querySelector('.golf-swing');
    this.swingButton.onpointerdown = (event) => {
      if (event.button !== 0 || event.isPrimary === false) return;
      event.preventDefault();
      this.activateSwing(event.timeStamp);
    };
    // Keyboard/assistive activation emits a click without a pointer click count.
    this.swingButton.onclick = (event) => { if (event.detail === 0) this.activateSwing(event.timeStamp); };
    this.swingButton.onkeydown = (event) => {
      if (!['Space', 'Enter'].includes(event.code)) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.isTrusted && !event.repeat) this.activateSwing(event.timeStamp);
    };
    this.sideControls.querySelector('.golf-book').onclick = () => this.yardageBook();
    this.puttPreviewButton = this.sideControls.querySelector('.golf-putt-preview');
    this.puttPreviewButton.onclick = () => {
      if (!this.on?.putt || !this.canHoldPreview()) return;
      this.puttPreview = !this.puttPreview;
      save('golfLandingPreview', this.puttPreview);
      this.updatePreview();
    };
    const previewToggle = this.previewToggle = line.querySelector('.golf-preview');
    previewToggle.onpointerdown = (event) => {
      if (event.button !== 0 || this.on?.putt || !this.canHoldPreview() || this.previewPointer != null) return;
      this.previewPointer = event.pointerId;
      previewToggle.setPointerCapture(event.pointerId);
      this.previewHolds.add('pointer');
    };
    previewToggle.onpointerup = previewToggle.onpointercancel = previewToggle.onlostpointercapture = (event) => {
      if (this.previewPointer !== event.pointerId) return;
      this.previewPointer = null;
      this.previewHolds.delete('pointer');
    };
    previewToggle.onkeydown = (event) => {
      if (!['Space', 'Enter'].includes(event.code) || this.on?.putt || !this.canHoldPreview()) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) this.previewHolds.add(event.code);
    };
    previewToggle.onkeyup = (event) => this.previewHolds.delete(event.code);
    previewToggle.onblur = () => {
      this.previewHolds.delete('Space');
      this.previewHolds.delete('Enter');
    };
    this.read.onclick = () => this.readGreen();
    this.clubSelect.onchange = () => this.selectClub(Number(this.clubSelect.value));
    this.trajectory.onchange = () => { this.on.trajectory = this.trajectory.value; this.say(); };
    this.spin.onclick = () => { this.on.timedSpin = !this.on.timedSpin; this.say(); };
    for (const button of this.sideControls.querySelectorAll('[data-aim]')) button.onclick = () => {
      if (this.on.phase !== 'address') return;
      this.on.aim += Number(button.dataset.aim) * (this.on.putt ? 0.015 : 0.045);
      this.place();
      this.say();
    };
    this.dialog = document.createElement('dialog');
    this.dialog.className = 'golf-dialog';
    document.body.appendChild(this.dialog);
    this.dialog.addEventListener('close', () => {
      if (!this.dialog.open) {
        this.bookMap = null;
        this.syncSwingPause(false);
      }
    });
    this.dialog.onkeydown = (event) => {
      // Native controllers deliver a pad edge and may emit a second, synthetic Enter.
      if (!event.isTrusted && event.key === 'Enter') { event.preventDefault(); return; }
      if (this.bookMap && this.bookNavigation(event)) return;
      if (event.target.matches?.('.golf-scorecard-scroll') && ['ArrowUp', 'ArrowDown'].includes(event.key)) return;
      const direction = {
        ArrowUp: BUTTON.UP, ArrowDown: BUTTON.DOWN, ArrowLeft: BUTTON.LEFT, ArrowRight: BUTTON.RIGHT
      }[event.key];
      if (direction && (event.target.tagName !== 'SELECT' || !event.isTrusted)) {
        event.preventDefault();
        this.dialogPad({ pressed: direction });
      } else if (!event.isTrusted && event.key === 'Escape') {
        this.dialogPad({ pressed: BUTTON.B });
      }
    };
  }

  showDialog(title, content) {
    this.clearLandingPreview();
    this.clearFastForwardHold();
    this.syncSwingPause(true);
    this.bookMap = null;
    if (this.dialog.open) this.dialog.close();
    this.dialog.innerHTML = `<h2></h2>${content}`;
    this.dialog.querySelector('h2').textContent = title;
    this.dialog.oncancel = null;
    this.dialog.showModal();
  }

  showHelp() {
    this.closeShotMenus();
    const threeClick = this.on.settings.swing === 'Three-click';
    this.showDialog('Golf help', `
      <h3>${threeClick ? 'Three-click swing' : 'Two-click swing'}</h3>
      <p>Use the Swing button, Space, or the controller’s A button. Start the swing, then press again to lock power.${threeClick ? ' Press a third time when the accuracy marker is in the target zone.' : ''}</p>
      <p>The gold tick shows suggested power to reach the pin. The power arc shows your current or locked power and estimated carry (roll for putts).</p>
      <p>Timed Spin adds a click. Stop the vertical marker in Run, Neutral, or Backspin.${threeClick ? ' Center both accuracy and the Backspin click to unlock maximum backspin.' : ''}</p>
      <p>Aim along the starting line. Draw bends left and Cut bends right. Hold to preview the shot and use Shot Path to choose which predicted or actual trails you see.</p>
      <button type="button" data-close>Close</button>`);
    this.dialog.querySelector('[data-close]').onclick = () => this.dialog.close();
    this.dialog.addEventListener('close', () => {
      if (this.helpButton.isConnected && !this.sideControls.hidden) this.helpButton.focus();
    }, { once: true });
  }

  teeMenu(i) {
    prepareGolfPhysics();
    const h = course().holes[i];
    this.showDialog(`Hole ${h.ref} · Par ${h.par}`, `
      <button type="button" class="golf-entry" data-play="practice">Practice this hole</button>
      <button type="button" class="golf-entry" data-play="round">Play a round</button>
      <button type="button" data-close>Cancel</button>`);
    this.dialog.querySelector('[data-close]').onclick = () => this.dialog.close();
    for (const button of this.dialog.querySelectorAll('[data-play]')) {
      button.onclick = () => this.setupMenu(i, button.dataset.play === 'practice');
    }
  }

  async setupMenu(i, practice) {
    const previous = this.dialog.querySelector('[data-play]');
    const physics = await prepareGolfPhysics();
    if (!this.dialog.open || !previous?.isConnected) return;
    const h = course().holes[i];
    const saved = load('golfSettings');
    const settings = settingsFor(h.course, saved);
    const leslie = h.course === LESLIE_PARK;
    const tees = leslie ? LESLIE_TEE_SETS : ['Standard'];
    if (leslie && settings.tees === 'Standard') settings.tees = 'White';
    this.showDialog(practice ? `Practice hole ${h.ref}` : 'Play a round', `
      <form>
        <p data-course></p>
        ${practice ? '' : `<label>Round length <select name="holeSet">${holeSets(h.course).map((set) => `<option>${set}</option>`).join('')}</select></label>`}
        <label>Difficulty <select name="difficulty"><option>Easy</option><option>Medium</option><option>Hard</option></select></label>
        <label>Swing mode <select name="swing"><option>Two-click</option><option>Three-click</option></select></label>
        <label>Tees <select name="tees">${tees.map((tee) => `<option value="${tee}">${tee === 'Standard' ? 'Standard tees' : tee}</option>`).join('')}</select></label>
        ${leslie ? '<p data-tee-yardage aria-live="polite"></p>' : ''}
        <label>Green speed <select name="green"><option>Slow</option><option>Standard</option><option>Fast</option></select></label>
        ${practice ? '' : '<p data-best></p><label data-ghost hidden>Play against personal best <input type="checkbox" name="ghost"></label>'}
        <button type="submit">Start</button>
        <button type="button" data-back>Back</button>
      </form>`);
    const form = this.dialog.querySelector('form');
    form.querySelector('[data-course]').textContent = courseName(h.course);
    for (const select of form.querySelectorAll('select')) select.value = settings[select.name];
    const selected = () => settingsFor(h.course, { ...Object.fromEntries(new FormData(form)), physics });
    const refreshSetup = () => {
      const chosen = selected();
      if (leslie) {
        const holes = course().holes;
        const yardage = practice ? holeAtTee(h, chosen.tees).yardage :
          roundHoles(h.course, chosen.holeSet).reduce((sum, index) => sum + holeAtTee(holes[index], chosen.tees).yardage, 0);
        form.querySelector('[data-tee-yardage]').textContent = `${yardage.toLocaleString('en-US')} yd`;
      }
      if (practice) return;
      const best = bestFor(h.course, chosen);
      form.querySelector('[data-best]').textContent = Number.isFinite(best) ? `Round best · ${best} strokes` : 'No round best yet';
      form.elements.ghost.checked = false;
      form.elements.ghost.disabled = !this.replayFor(h.course, chosen);
      form.querySelector('[data-ghost]').hidden = form.elements.ghost.disabled;
    };
    refreshSetup();
    form.onchange = (event) => { if (event.target.tagName === 'SELECT') refreshSetup(); };
    form.querySelector('[data-back]').onclick = () => this.teeMenu(i);
    form.onsubmit = (event) => {
      event.preventDefault();
      const settings = selected();
      const ghost = settings.ghost ? this.replayFor(h.course, settings) : null;
      delete settings.ghost;
      if (practice) settings.holeSet = saved?.holeSet;
      // Playing a course with Standard tees should preserve the last Leslie Park selection.
      save('golfSettings', !leslie && LESLIE_TEE_SETS.includes(saved?.tees) ? { ...settings, tees: saved.tees } : settings);
      this.dialog.close();
      this.start(practice ? i : roundHoles(h.course, settings.holeSet)[0], settings, practice, false, ghost);
    };
  }

  replayFor(name, settings) {
    const replay = load(`golfReplay:${division(name, settings)}`);
    return replay?.shots && replay.score === bestFor(name, settings) ? replay : null;
  }

  startRecording() {
    const o = this.on, ref = this.holeNumber();
    if (o.practice) return;
    o.recording[ref] ||= [];
    o.ghostShot = o.ghost?.shots[ref]?.[o.swings - 1]?.points;
    o.ghostTime = 0;
    this.ghostTrail.geometry.setDrawRange(0, 0);
    this.ghostBall.visible = this.ghostTrail.visible = false;
    if (o.ghostShot) {
      this.ghostTrail.geometry.dispose();
      this.ghostTrail.geometry = new THREE.BufferGeometry().setFromPoints(
        o.ghostShot.map(([, x, y, z]) => new THREE.Vector3(x, y, z)));
      this.ghostTrail.geometry.setDrawRange(0, 0);
    }
    o.currentShot = { points: [] };
    this.recordPosition(true);
  }

  recordPosition(force = false) {
    const o = this.on, b = o.ball, points = o.currentShot?.points;
    if (!points || (!force && o.hangTime - points.at(-1)[0] < 0.1)) return;
    const round = (value) => Math.round(value * 1000) / 1000;
    const point = [round(o.hangTime), round(b.x), round(b.y), round(b.z)];
    if (points.at(-1)?.[0] === point[0]) points[points.length - 1] = point;
    else points.push(point);
  }

  finishRecording(outcome) {
    const o = this.on;
    if (!o.currentShot) return;
    this.recordPosition(true);
    o.currentShot.outcome = outcome;
    o.recording[this.holeNumber()].push(o.currentShot);
    o.currentShot = null;
  }

  updateGhost(time) {
    const o = this.on, points = o.ghostShot;
    if (!points?.length) return;
    o.ghostTime = time;
    const i = points.findIndex(([t]) => t > o.ghostTime);
    const end = i < 0 ? points.length - 1 : i;
    const a = points[Math.max(0, end - 1)], b = points[end];
    const u = i < 0 ? 1 : clamp((o.ghostTime - a[0]) / (b[0] - a[0] || 1), 0, 1);
    this.ghostBall.position.set(a[1] + u * (b[1] - a[1]), a[2] + u * (b[2] - a[2]), a[3] + u * (b[3] - a[3]));
    this.ghostBall.visible = this.ghostTrail.visible = true;
    this.ghostTrail.geometry.setDrawRange(0, i < 0 ? points.length : i);
  }

  ghostScore() {
    const o = this.on, ghost = o.ghost;
    const holeScore = ghost?.card.find((entry) => entry.ref === this.holeNumber());
    if (!holeScore) return '';
    const delta = o.card.reduce((sum, entry) => sum + entry.strokes -
      (ghost.card.find((other) => other.ref === entry.ref)?.strokes ?? entry.strokes), 0);
    return ` · Ghost ${holeScore.strokes} · ${delta === 0 ? 'Tied' : `${Math.abs(delta)} ${delta > 0 ? 'behind' : 'ahead'}`} overall`;
  }

  landingPreview() {
    const o = this.on, b = o.ball, wind = this.cm.golfWind || ZERO_WIND;
    const power = clamp(o.dist / (this.shot().total || 1), 0.002, 1);
    const aim = o.aim;
    const key = [b.x, b.y, b.z, aim, o.club, o.lie, o.trajectory, o.spin, o.settings.green,
      o.settings.physics, o.hole, o.swings, o.shape, o.spinAmount, power, wind.x, wind.z];
    if (this.preview?.key.every((value, i) => value === key[i])) return this.preview;
    const sim = { ...o, rapierContact: undefined, ball: { ...b }, swings: o.swings + 1 };
    this.launch(sim, power, aim);
    const start = [b.x, b.y, b.z];
    const rollout = o.putt ? [start] : [];
    const path = [start];
    try {
      for (let i = 0; i < 312; i++) {
        const outcome = this.advanceBall(sim, 1 / 12, true);
        path.push([sim.ball.x, sim.ball.y, sim.ball.z]);
        if (sim.carryPoint && !rollout.length) rollout.push(sim.carryPoint);
        if (rollout.length) rollout.push([sim.ball.x, sim.ball.y, sim.ball.z]);
        if (outcome) break;
      }
    } finally {
      releaseRapierShot(sim);
    }
    const end = [sim.ball.x, sim.ball.y, sim.ball.z];
    return this.preview = { key, start, path, carry: sim.carryPoint || (o.putt ? start : end), end, rollout, rolled: sim.rolled };
  }

  canHoldPreview() {
    return this.on?.phase === 'address' && !this.dialog.open;
  }

  landingCameraActive() {
    return this.canHoldPreview() && !this.on.putt && this.previewHolds.size > 0;
  }

  clearLandingPreviewKey() {
    this.previewHolds.delete('KeyP');
  }

  clearLandingPreview() {
    this.previewHolds.clear();
    if (this.on && !this.on.putt) {
      this.previewGroup.visible = false;
      this.previewToggle.setAttribute('aria-pressed', 'false');
    }
    const pointer = this.previewPointer;
    this.previewPointer = null;
    if (pointer != null && this.previewToggle.hasPointerCapture(pointer)) this.previewToggle.releasePointerCapture(pointer);
  }

  controllerPreview(trigger, blocked) {
    const down = trigger > 0.5;
    if (!down || blocked) this.previewHolds.delete('trigger');
    else if (!this.previewTriggerDown && this.canHoldPreview() && !this.on.putt) this.previewHolds.add('trigger');
    this.previewTriggerDown = down;
  }

  updatePreview() {
    const o = this.on, zoom = this.landingCameraActive();
    this.previewToggle.setAttribute('aria-pressed', zoom);
    this.puttPreviewButton.setAttribute('aria-pressed', this.puttPreview);
    this.previewGroup.visible = o.putt
      ? this.puttPreview && this.canHoldPreview()
      : zoom;
    if (!this.previewGroup.visible) return;
    const preview = this.landingPreview();
    if (this.drawnPreview === preview) return;
    this.drawnPreview = preview;
    for (const [marker, [x, , z]] of [[this.carryMarker, preview.carry], [this.endMarker, preview.end]]) {
      marker.position.set(x, turf(x, z) + 0.06, z);
    }
    this.carryMarker.visible = !o.putt;
    this.rollLine.visible = preview.rollout.length > 1;
    this.rollLine.geometry.dispose();
    this.rollLine.geometry = new THREE.BufferGeometry().setFromPoints(
      preview.rollout.map(([x, , z]) => new THREE.Vector3(x, turf(x, z) + 0.05, z)));
  }

  yardageBook() {
    if (!this.on || !PREVIEW_PHASES.includes(this.on.phase) || this.dialog.open) return;
    this.showDialog(`Yardage book · Hole ${this.holeNumber()}`, `
      <canvas class="golf-book-map" width="420" height="300" role="img" aria-label="Overhead hole map" tabindex="0"></canvas>
      <div class="golf-dialog-actions">
        <button type="button" data-zoom="0.8" aria-label="Zoom out">−</button>
        <button type="button" data-zoom="1.25" aria-label="Zoom in">+</button>
        <button type="button" data-fit>Fit hole</button>
        <button type="button" data-center>Center on ball</button>
      </div>
      ${this.hole().yardage ? `<p>${this.on.settings.tees} tees · ${this.hole().yardage} yd</p>` : ''}
      <p data-yardage></p><p data-hazards></p>
      <button type="button" data-close>Close</button>`);
    const canvas = this.dialog.querySelector('canvas');
    this.bookMap = new GolfHoleMap(canvas, this.hole(), course());
    this.bookMap.bindNavigation(() => this.drawBook());
    this.dialog.querySelector('[data-close]').onclick = () => this.dialog.close();
    this.dialog.querySelector('[data-fit]').onclick = () => { this.bookMap.fit(); this.drawBook(); };
    this.dialog.querySelector('[data-center]').onclick = () => {
      this.bookMap.centerOn(this.on.ball.x, this.on.ball.z);
      this.drawBook();
    };
    for (const button of this.dialog.querySelectorAll('[data-zoom]')) {
      button.onclick = () => { this.bookMap.zoomAt(Number(button.dataset.zoom)); this.drawBook(); };
    }
    canvas.focus({ preventScroll: true });
    this.drawBook();
  }

  bookNavigation(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    const step = 24;
    const pan = event.target === this.bookMap.canvas && {
      ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step]
    }[event.key];
    if (pan) this.bookMap.pan(...pan);
    else if (event.key === '+' || event.key === '=') this.bookMap.zoomAt(1.25);
    else if (event.key === '-' || event.key === '−') this.bookMap.zoomAt(0.8);
    else return false;
    event.preventDefault();
    this.drawBook();
    return true;
  }

  updateMinimap() {
    if (!this.radarMap) this.radarMap = new GolfHoleMap(this.minimap.querySelector('canvas'), this.hole(), course(), true);
    const { x, z } = this.on.ball;
    const last = this.radarMap.ball;
    if (!last || Math.hypot(x - last.x, z - last.z) > 0.25 || this.on.phase !== last.phase) {
      this.radarMap.draw(this.on.ball);
      this.radarMap.ball = { x, z, phase: this.on.phase };
    }
    this.minimap.disabled = !PREVIEW_PHASES.includes(this.on.phase) || this.dialog.open;
  }

  drawBook() {
    const o = this.on, h = this.hole(), b = o.ball;
    const preview = o.phase === 'address' ? this.landingPreview() : null;
    this.bookPreview = preview;
    this.bookWind = formatWind(this.displayWind());
    const cx = Math.cos(o.aim), cz = Math.sin(o.aim);
    const reach = Math.max(lineLength(h.line), o.dist, this.shot().total);
    this.bookMap.draw(b, { aim: o.aim, reach, preview, putt: o.putt });
    const elevation = (turf(...h.pin) - turf(b.x, b.z)) * 3.281;
    const distance = (metres) => distanceLabel(metres, o.putt);
    let estimate = this.meter.querySelector('.golf-live-distance').textContent;
    if (preview) {
      estimate = o.putt ? `Roll ${distance(preview.rolled)}` :
        `Carry ${distance(Math.hypot(preview.carry[0] - b.x, preview.carry[2] - b.z))} · Finish ${distance(Math.hypot(preview.end[0] - b.x, preview.end[2] - b.z))}`;
    }
    this.dialog.querySelector('[data-yardage]').textContent = `${distance(o.dist)} to pin · ${elevation >= 0 ? '+' : ''}${elevation.toFixed(1)} ft elevation · ${this.bookWind} · ${estimate}`;
    const terrain = course();
    const hazards = [['Bunker', terrain.bunkers], ['Water', terrain.water]].flatMap(([name, areas]) =>
      areas.flatMap(({ rings }) => hazardEdges(rings, b, cx, cz, reach).map(([near, far]) => ({ name, near, far }))));
    this.dialog.querySelector('[data-hazards]').textContent = hazards.sort((a, b) => a.near - b.near)
      .map(({ name, near, far }) => `${name} ${Math.round(near * YD)}–${Math.round(far * YD)} yd`).join(' · ') || 'No hazards on aim line';
  }

  dialogPad(pad, dt = 0) {
    if (!this.dialog.open || !pad) return;
    if (this.bookMap && dt > 0) {
      const dx = Math.abs(pad.rx || 0) > 0.15 ? pad.rx : 0;
      const dy = Math.abs(pad.ry || 0) > 0.15 ? pad.ry : 0;
      const zoom = (pad.rt || 0) - (pad.lt || 0);
      if (dx || dy || Math.abs(zoom) > 0.1) {
        this.bookMap.pan(-dx * 240 * dt, dy * 240 * dt);
        if (Math.abs(zoom) > 0.1) this.bookMap.zoomAt(Math.exp(zoom * 1.6 * dt));
        this.drawBook();
      }
    }
    const scorecard = this.dialog.querySelector('.golf-scorecard-scroll');
    if (scorecard && Math.abs(pad.ry || 0) > 0.15) scorecard.scrollTop -= pad.ry * 260 * dt;
    if (!pad.pressed) return;
    const { pressed } = pad;
    if (pressed & BUTTON.B) {
      const event = new Event('cancel', { cancelable: true });
      if (this.dialog.dispatchEvent(event)) this.dialog.close();
      return;
    }
    const controls = [...this.dialog.querySelectorAll('button, select, input')].filter((el) => !el.disabled && !el.closest('[hidden]'));
    const current = document.activeElement;
    if (this.bookMap && current === this.bookMap.canvas && !(pressed & (BUTTON.UP | BUTTON.DOWN))) {
      if (pressed & BUTTON.A) controls[0]?.focus();
      return;
    }
    if (pressed & (BUTTON.UP | BUTTON.DOWN)) {
      const index = controls.indexOf(current), move = pressed & BUTTON.UP ? -1 : 1;
      controls[(index < 0 ? 0 : (index + move + controls.length) % controls.length)]?.focus();
    } else if (current.tagName === 'SELECT' && pressed & (BUTTON.LEFT | BUTTON.RIGHT | BUTTON.A)) {
      const move = pressed & BUTTON.LEFT ? -1 : 1;
      current.selectedIndex = (current.selectedIndex + move + current.length) % current.length;
      current.dispatchEvent(new Event('change', { bubbles: true }));
    } else if (pressed & BUTTON.A && controls.includes(current)) current.click();
  }

  readGreen() {
    const o = this.on;
    if (o.phase !== 'address' || !o.putt) return;
    this.showDialog('Read green', '<canvas width="360" height="360" aria-label="Overhead elevation and downhill slope"></canvas><p>Lighter bands are higher. Longer arrows indicate steeper slopes.</p><button type="button">Close</button>');
    this.dialog.querySelector('button').onclick = () => this.dialog.close();
    const c = this.dialog.querySelector('canvas').getContext('2d');
    const [px, pz] = this.hole().pin, b = o.ball;
    const x = (px + b.x) / 2, z = (pz + b.z) / 2;
    const span = Math.max(22, Math.hypot(px - b.x, pz - b.z) + 12);
    const scale = 360 / span;
    const height = turf(x, z);
    for (let row = 0; row < 60; row++) {
      for (let col = 0; col < 60; col++) {
        const wx = x + (col * 6 + 3 - 180) / scale, wz = z + (row * 6 + 3 - 180) / scale;
        const band = Math.floor((turf(wx, wz) - height) / 0.08);
        c.fillStyle = `hsl(145 35% ${clamp(45 + band * 4, 15, 76)}%)`;
        c.fillRect(col * 6, row * 6, 6, 6);
      }
    }
    c.strokeStyle = '#fff';
    for (let sy = 18; sy < 360; sy += 36) {
      for (let sx = 18; sx < 360; sx += 36) {
        const [gx, gz] = slope(turf, x + (sx - 180) / scale, z + (sy - 180) / scale);
        const length = clamp(Math.hypot(gx, gz) * 220, 0, 15);
        if (length < 2) continue;
        c.save();
        c.translate(sx, sy);
        c.rotate(Math.atan2(-gz, -gx));
        c.beginPath();
        c.moveTo(-length / 2, 0);
        c.lineTo(length / 2, 0);
        c.lineTo(length / 2 - 3, -2);
        c.moveTo(length / 2, 0);
        c.lineTo(length / 2 - 3, 2);
        c.stroke();
        c.restore();
      }
    }
    c.font = 'bold 13px system-ui';
    for (const [wx, wz, label, color] of [[px, pz, 'Cup', '#ffd46a'], [b.x, b.z, 'Ball', '#fff']]) {
      const sx = 180 + (wx - x) * scale, sy = 180 + (wz - z) * scale;
      c.fillStyle = color;
      c.beginPath();
      c.arc(sx, sy, 4, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#142d23';
      c.lineWidth = 3;
      const offset = label === 'Cup' ? 15 : -8;
      c.strokeText(label, sx + 7, sy + offset);
      c.fillText(label, sx + 7, sy + offset);
    }
  }

  // Each tee has a pair of markers, and each hole has a board facing the way players come.
  buildTeeMarks() {
    const holes = course().holes, n = holes.length;
    const g = this.teeMarks = new THREE.Group();
    g.name = 'GolfTeeMarks';
    if (!n) { this.scene.add(g); return; }
    const marker = new THREE.SphereGeometry(0.16, 20, 14).translate(0, 0.13, 0);
    const teeColors = Object.keys(LESLIE_TEE_COLORS);
    const extra = holes.filter(h => h.teeLayouts).length * teeColors.length;
    const markers = new THREE.InstancedMesh(marker, new THREE.MeshStandardNodeMaterial({ roughness: 0.35 }), (n + extra) * 2);
    // the post and its board as one shape: a white post 1.3 m tall, the board across its top
    const post = new THREE.CylinderGeometry(0.035, 0.04, 1.3, 10).translate(0, 0.65, 0);
    const board = new THREE.BoxGeometry(0.84, 0.56, 0.04, 2, 2, 1).translate(0, 1.22, -0.045);
    const sign = mergeTwo(post, board);
    const signs = new THREE.InstancedMesh(sign, new THREE.MeshStandardNodeMaterial({ roughness: 0.6 }), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    const white = new THREE.Color(0xf2f2ee), green = new THREE.Color(0x1d4d2b);
    const markerColor = new THREE.Color();
    let markerIndex = 0;
    const addMarkers = (tee, line, color, halfWidth) => {
      const [x, z] = tee;
      const direction = Math.atan2(line[3] - z, line[2] - x);
      const fx = Math.cos(direction), fz = Math.sin(direction);
      for (const side of [-1, 1]) {
        const mx = x - fz * side * halfWidth + fx * 0.6, mz = z + fx * side * halfWidth + fz * 0.6;
        markers.setMatrixAt(markerIndex, m.makeTranslation(mx, turf(mx, mz) - 0.02, mz));
        markers.setColorAt(markerIndex++, markerColor.setHex(color));
      }
    };
    holes.forEach((h, i) => {
      const [tx, tz] = h.tee, dx = h.line[2] - tx, dz = h.line[3] - tz, L = Math.hypot(dx, dz) || 1;
      const fx = dx / L, fz = dz / L, ax = -fz, az = fx; // down the hole, and across it
      q.setFromAxisAngle(_up, Math.atan2(fx, fz));
      addMarkers(h.tee, h.line, h.teeLayouts ? 0x506b61 : LESLIE_TEE_COLORS.Blue, 2.6);
      if (h.teeLayouts) {
        for (const color of teeColors) {
          const layout = holeAtTee(h, color);
          addMarkers(layout.tee, layout.line, LESLIE_TEE_COLORS[color], 1.8);
        }
      }
      const x = tx - fx * 3.5 - ax * 3.2, z = tz - fz * 3.5 - az * 3.2;
      signs.setMatrixAt(i, m.compose(p.set(x, turf(x, z), z), q, s));
    });
    // the post white, its board green: the colour goes by height in the shape
    const col = new Float32Array(sign.attributes.position.count * 3), pos = sign.attributes.position;
    for (let v = 0; v < pos.count; v++) (pos.getY(v) > 0.9 && pos.getZ(v) < -0.02 ? green : white).toArray(col, v * 3);
    sign.setAttribute('color', new THREE.BufferAttribute(col, 3));
    signs.material.vertexColors = true;
    markers.castShadow = signs.castShadow = true;
    for (const im of [markers, signs]) { im.computeBoundingSphere(); g.add(im); }
    g.add(this.teeFaces(holes));
    // hidden once the player is well away from the course, as the town's small things are (scene-culling.js), rather
    // than drawn whenever any of it is in view: cut into squares where a course's tees spread wide
    for (const o of g.children) o.userData.cullDistance = 400;
    setupSceneCulling(g, [g]);
    this.teeMarksV = TEE_MARKS_V;
    this.scene.add(g);
  }

  // What each tee's board says, painted into one sheet: the hole's number, its par (the course's scorecard) and its
  // length as played. All the boards' faces are one draw.
  teeFaces(holes) {
    const n = holes.length, COLS = 10, CW = 204, CH = 136, rows = Math.ceil(n / COLS);
    const canvas = document.createElement('canvas');
    canvas.width = COLS * CW; canvas.height = rows * CH;
    const c = canvas.getContext('2d');
    c.textAlign = 'center'; c.textBaseline = 'middle';
    holes.forEach((h, i) => {
      const x0 = (i % COLS) * CW, y0 = Math.floor(i / COLS) * CH;
      c.fillStyle = '#1d4d2b'; c.fillRect(x0, y0, CW, CH);
      c.strokeStyle = '#f2f2ee'; c.lineWidth = 4; c.strokeRect(x0 + 8, y0 + 8, CW - 16, CH - 16);
      c.fillStyle = '#f2f2ee';
      const yd = Math.round(lineLength(h.line) * YD);
      const big = `HOLE ${h.ref}`, small = h.teeLayouts ? `PAR ${h.par}` : `PAR ${h.par} · ${yd} YDS`;
      c.font = '700 44px system-ui, sans-serif'; c.fillText(big, x0 + CW / 2, y0 + 56, CW - 30);
      c.font = '600 24px system-ui, sans-serif'; c.fillText(small, x0 + CW / 2, y0 + 100, CW - 30);
    });
    const tex = new THREE.CanvasTexture(phoneCanvas(canvas)); // (half its size on a phone)
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    // a face on the back of each board, toward the way players come up to the tee
    const pos = [], uv = [], idx = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    const W = 0.78, H = 0.52, Y = 1.22, Z = -0.066;
    holes.forEach((h, i) => {
      const [tx, tz] = h.tee, dx = h.line[2] - tx, dz = h.line[3] - tz, L = Math.hypot(dx, dz) || 1;
      const fx = dx / L, fz = dz / L, ax = -fz, az = fx;
      const x = tx - fx * 3.5 - ax * 3.2, z = tz - fz * 3.5 - az * 3.2;
      q.setFromAxisAngle(_up, Math.atan2(fx, fz));
      m.compose(v.set(x, turf(x, z), z), q, one);
      const u0 = (i % COLS) / COLS, u1 = u0 + 1 / COLS, v1 = 1 - Math.floor(i / COLS) / rows, v0 = v1 - 1 / rows;
      const base = pos.length / 3;
      // looking at it from behind the tee (toward +Z), local +X is on the left: the text starts there
      for (const [lx, ly, uu, vv] of [[W / 2, Y - H / 2, u0, v0], [-W / 2, Y - H / 2, u1, v0], [-W / 2, Y + H / 2, u1, v1], [W / 2, Y + H / 2, u0, v1]]) {
        v.set(lx, ly, Z).applyMatrix4(m);
        pos.push(v.x, v.y, v.z); uv.push(uu, vv);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const faces = new THREE.Mesh(geo, new THREE.MeshStandardNodeMaterial({ map: tex, roughness: 0.7, side: THREE.DoubleSide }));
    faces.name = 'GolfTeeBoards';
    return faces;
  }

  dispose() {
    this.clearLandingPreview();
    this.clearShotPath();
    this.grass.dispose();
    this.teeMarks?.removeFromParent();
    this.teeMarks?.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    this.group.removeFromParent();
    this.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    this.line.remove();
    this.meter.remove();
    this.clubPanel.remove();
    document.removeEventListener('pointerdown', this.dismissShotMenus);
    document.removeEventListener('keydown', this.dismissShotMenus);
    this.dialog.remove();
    this.minimap.remove();
    document.body.classList.remove('golf-playing');
    // A live reload restores the round from its snapshot.
    releaseRapierShot(this.on);
    this.on = null;
    golfTurfFocus.value.w = 0;
    this.impacts.clear();
    this.pinTag?.remove();
    this.pinTag = null;
    if (this.cameraSystem.override === this.camHook) this.cameraSystem.override = null;
    const p = this.cm.entities.person;
    if (p.golf) p.golf = null;
  }

  get active() { return !!this.on; }

  firstTee(name) {
    const key = name === 'Huron Hills Golf Course' ? 'hh' : name;
    const holes = course().holes;
    return holes.find((h) => h.course === key && h.ref === 1) ||
      holes.find((h) => h.course === key);
  }

  // the hole whose tee is under or beside the player
  teeNear(x, z) {
    const holes = course().holes;
    let best = -1, bd = 9;
    for (let i = 0; i < holes.length; i++) {
      const hole = holes[i];
      let d = Math.hypot(hole.tee[0] - x, hole.tee[1] - z);
      if (hole.teeLayouts) {
        for (const color in LESLIE_TEE_COLORS) {
          const [tx, tz] = hole.teeLayouts[color].tee;
          d = Math.min(d, Math.hypot(tx - x, tz - z));
        }
      }
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  start(i, settings = DEFAULT_SETTINGS, practice = false, restoring = false, ghost = null) {
    const base = course().holes[i];
    if (!base) return;
    settings = settingsFor(base.course, settings);
    const h = holeAtTee(base, settings.tees);
    this.on = { course: h.course, settings, ghost, recording: {}, recordingComplete: !restoring, practice, played: [], card: [], hole: i, strokes: 0, phase: 'address', power: 0, t: 0,
      ball: { x: h.tee[0], y: 0, z: h.tee[1], vx: 0, vy: 0, vz: 0 }, from: { x: h.tee[0], z: h.tee[1] }, aim: 0, club: 0, wait: 0 };
    this.beginHole(i, true, restoring);
    this.group.visible = true;
    this.minimap.hidden = false;
    document.body.classList.add('golf-playing');
    this.camHook = this.camHook || ((dt, pos, look) => this.camera(dt, pos, look));
    this.cameraSystem.override = this.camHook;
    log(`[golf] teed off at ${courseName(h.course)}, hole ${h.ref} (par ${h.par}, ${h.yardage ?? Math.round(lineLength(h.line) * YD)} yd)`);
    this.onChange?.();
  }

  quit(words) {
    if (!this.on) return;
    const p = this.cm.entities.person;
    if (p.golf) {
      p.golf = null;
      // a step back from the ball, facing down the hole
      const a = this.on.aim;
      p.heading = Math.atan2(Math.cos(a) * 1, Math.sin(a));
      if (p.rig) p.rig.placed = false;
    }
    this.clearLandingPreview();
    const practice = this.on.practice;
    releaseRapierShot(this.on);
    this.on = null;
    this.grass.clear();
    golfTurfFocus.value.w = 0;
    this.impacts.clear();
    this.hideFlightControls();
    if (!practice) this.keep();
    this.dialog.close();
    this.group.visible = false;
    this.line.classList.remove('show');
    this.meter.hidden = true;
    this.clearShotPath();
    this.minimap.hidden = true;
    this.radarMap = this.bookMap = null;
    document.body.classList.remove('golf-playing');
    if (this.cameraSystem.override === this.camHook) { this.cameraSystem.override = null; this.cameraSystem.followEntity = null; }
    if (words) this.notice(words, 3);
    log('[golf] stopped playing');
    this.onChange?.();
  }

  hole() { return holeAtTee(course().holes[this.on.hole], this.on.settings.tees); }
  holeNumber() {
    const h = this.hole();
    return h.ref || this.on.played.length + 1;
  }

  beginHole(i, first, restoring = false) {
    this.clearLandingPreview();
    const o = this.on;
    this.impacts.clear();
    this.grass.clear();
    this.hideFlightControls();
    o.hole = i;
    const h = this.hole();
    o.again = false;
    this.radarMap = null;
    this.bookMap = null;
    o.ghostShot = null;
    this.ghostBall.visible = this.ghostTrail.visible = false;
    o.strokes = 0;
    o.swings = 0;
    o.ball.x = h.tee[0]; o.ball.z = h.tee[1];
    o.ball.y = turf(h.tee[0], h.tee[1]) + BALL_R;
    o.ball.vx = o.ball.vy = o.ball.vz = 0;
    this.address();
    this.updateMinimap();
    // the round's last hole says so, so its end comes as no surprise
    const left = roundHoles(h.course, o.settings.holeSet).some((k) => k !== i && !o.played.includes(k));
    this.notice(`Hole ${this.holeNumber()} · Par ${h.par} · ${h.yardage ?? Math.round(lineLength(h.line) * YD)} yards${left || first ? '' : ' · last hole'}`, first ? 3 : 2.6);
    if (!restoring) this.keep();
  }

  // the round as it stands, kept for the next time the app opens (cleared when it ends)
  keep() {
    if (this.on?.practice) return;
    const snapshot = this.snapshot();
    if (!save('golfRound', snapshot) && snapshot) {
      save('golfRound', { ...snapshot, recording: {}, recordingComplete: false });
    }
  }
  // the round saved when the app was last closed, taken up again with the player back at its ball (a round that was
  // stopped, or left by teleporting or getting into something, was cleared then, so one still saved was in play)
  async resume() {
    if (this.on) return;
    const s = load('golfRound');
    if (!s || this.cm.activeMode !== 'person' || !Number.isFinite(s.ball?.x) || !Number.isFinite(s.ball?.z)) return;
    // taken there as a teleport is (its last steps and its fall reset), then stood at the ball
    this.cm.teleportActiveTo(s.ball.x, s.ball.z, this.cm.entities.person.heading);
    await this.restore(s);
    if (!this.on) return;
    this.notice(`Round goes on · Hole ${this.holeNumber()}${this.on.card.length ? ` · ${this.total()}` : ''}`, 3);
    log(`[golf] took up the saved round: hole ${this.holeNumber()}, ${this.on.card.length} played`);
  }

  // the ball at rest: the player steps up to it with the club for the distance and lie, aimed down the hole
  address() {
    const o = this.on, h = this.hole(), b = o.ball;
    o.phase = 'address';
    o.planted = null;
    o.power = 0;
    o.shotAim = undefined;
    o.t = 0;
    o.from.x = b.x; o.from.z = b.z;
    const toPin = Math.hypot(h.pin[0] - b.x, h.pin[1] - b.z);
    const lie = o.strokes === 0 || (b.x === h.tee[0] && b.z === h.tee[1]) ? 'tee' : surfaceAt(b.x, b.z); // (teed again after a penalty too)
    o.lie = lie;
    o.canPutt = lie === 'green' || (lie !== 'tee' && lie !== 'bunker' && nearGreen(b.x, b.z));
    o.trajectory = o.spin = 'Normal';
    o.dist = Math.max(0.05, toPin);
    o.club = o.canPutt ? PUTTER : this.clubFor(o.dist);
    o.putt = !!CLUBS[o.club].putt;
    o.phi = 0;
    o.aim = this.aimFor(Math.min(o.dist, this.shot().total));
    this.clubSelect.replaceChildren(...CLUBS.map((club, k) => {
      const option = new Option(club.name, k);
      option.disabled = !this.clubAllowed(k);
      return option;
    }));
    this.clubSelect.value = o.club;
    this.trajectory.value = 'Normal';
    o.timedSpin = false;
    this.shape.value = o.shape = 0;
    o.spinAmount = 0;
    o.accuracyLocked = o.spinLocked = null;
    this.clearShotPath();
    o.flightPath = null;
    this.place();
    this.words.textContent = '';
    this.line.classList.add('show');
    this.say();
  }

  // straight at the pin when it's within reach, else at the hole's line where this club comes down (a dogleg's corner)
  aimFor(carry) {
    const o = this.on, h = this.hole(), b = o.ball, L = h.line;
    if (Math.hypot(h.pin[0] - b.x, h.pin[1] - b.z) <= carry * 1.1 || L.length <= 4) return Math.atan2(h.pin[1] - b.z, h.pin[0] - b.x);
    // the first point along the line that far from the ball
    for (let i = 2; i < L.length; i += 2) {
      const ax = L[i - 2], az = L[i - 1], bx = L[i], bz = L[i + 1];
      for (let t = 0; t <= 1; t += 0.05) {
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        if (Math.hypot(x - b.x, z - b.z) >= carry) {
          // only points past the ball along the hole
          if ((x - b.x) * (h.pin[0] - b.x) + (z - b.z) * (h.pin[1] - b.z) > 0) return Math.atan2(z - b.z, x - b.x);
        }
      }
    }
    return Math.atan2(h.pin[1] - b.z, h.pin[0] - b.x);
  }

  clubAllowed(k) {
    const club = CLUBS[k], o = this.on;
    return !!club && (!club.tee || o.lie === 'tee') && (!club.putt || o.canPutt);
  }

  carryFactor(k) {
    const lie = this.on.lie;
    if (lie === 'rough') return CLUBS[k].rough ?? 1;
    if (lie === 'bunker') return CLUBS[k].bunker ?? 0.7;
    return 1;
  }

  clubFor(distance) {
    let longest = 0, longestReach = -Infinity, shortest, shortestReach = Infinity;
    for (let k = 0; k < PUTTER; k++) {
      if (!this.clubAllowed(k)) continue;
      const reach = this.shot(1, this.on.aim || 0, k).total;
      if (reach > longestReach) { longest = k; longestReach = reach; }
      if (reach >= distance && reach < shortestReach) { shortest = k; shortestReach = reach; }
    }
    return shortest ?? longest;
  }

  selectClub(k) {
    const o = this.on;
    if (o.phase !== 'address' || !this.clubAllowed(k)) return;
    if (o.putt !== !!CLUBS[k].putt) this.clearLandingPreview();
    o.club = k;
    o.putt = !!CLUBS[k].putt;
    this.clubSelect.value = k;
    o.planted = null;
    this.place();
    this.say();
  }

  rollResistance(lie, grain = 0) {
    return rollResistance(lie, this.on.settings.green, grain);
  }

  shot(power = 1, aim = this.on.aim, k = this.on.club) {
    const o = this.on, club = CLUBS[k], b = o.ball;
    if (club.putt) {
      const green = o.lie === 'green' && greenAt(b.x, b.z);
      const grain = green ? green.grainX * Math.cos(aim) + green.grainZ * Math.sin(aim) : 0;
      const resistance = this.rollResistance(o.lie, grain);
      const speed = Math.sqrt(2 * SURFACE[o.lie].roll * club.carry * power);
      return { carry: 0, total: power ? speed ** 2 / (2 * resistance) : 0, speed };
    }
    const carry = club.carry * this.carryFactor(k) * power;
    const angle = club.launch * ANGLE[o.trajectory] * Math.PI / 180;
    const spin = club.spin * SPIN[o.spin] * (1 + 0.45 * (o.spinAmount || 0)) * Math.PI / 30;
    const x = b.x + Math.cos(aim) * carry, z = b.z + Math.sin(aim) * carry;
    if (o.settings.physics === 'rapier') return { carry, total: carry, angle, spin, x, z };
    const run = club.run * power / SPIN[o.spin] * (1 - 0.45 * (o.spinAmount || 0));
    return { carry, total: carry + run * SURFACE[surfaceAt(x, z)].run, angle, spin, run, x, z };
  }

  displayWind() {
    return (this.on.phase === 'flight' ? this.on.flightWind : this.cm.golfWind) || ZERO_WIND;
  }

  say() {
    const o = this.on, h = this.hole();
    const address = o.phase === 'address';
    const swinging = o.phase === 'power' || o.phase === 'accuracy' || o.phase === 'spin';
    const distance = Math.hypot(h.pin[0] - o.ball.x, h.pin[1] - o.ball.z);
    const club = CLUBS[o.club];
    // Club ratings describe full-power shots before lie, wind, or terrain adjustments.
    this.clubPanel.hidden = !address && !swinging && o.phase !== 'down';
    this.clubPanelName.textContent = club.name;
    this.clubPanelRange.textContent = club.putt ? `Max roll ${distanceLabel(club.carry, true)}` :
      `Max carry ${distanceLabel(club.carry, false)}`;
    this.words.textContent = `Hole ${this.holeNumber()} · Stroke ${o.strokes + (address || swinging || o.phase === 'down' ? 1 : 0)} · ${distanceLabel(distance, o.putt)}`;
    this.controls.hidden = !address && !swinging;
    this.addressControls.hidden = !address;
    this.sideControls.hidden = !address;
    if (!address) this.closeShotMenus();
    this.spin.setAttribute('aria-pressed', String(o.timedSpin));
    this.spin.textContent = `Timed spin: ${o.timedSpin ? 'On' : 'Off'}`;
    this.sideControls.querySelector('[data-trajectory-value]').textContent = o.trajectory;
    this.sideControls.querySelector('[data-path-value]').textContent = this.pathMode.value;
    this.read.hidden = !o.putt;
    this.previewToggle.hidden = o.putt;
    this.puttPreviewButton.hidden = !o.putt;
    this.tapButton.hidden = !this.canTapIn();
    this.trajectory.closest('details').hidden = this.spin.hidden = this.shape.closest('details').hidden = o.putt;
    this.puttLock.hidden = !(o.putt && o.phase === 'accuracy');
    if (!this.puttLock.hidden) {
      const roll = this.shot(o.power).total;
      const percent = o.power < 0.1 ? (o.power * 100).toFixed(1) : Math.round(o.power * 100);
      this.puttLock.textContent = `${percent}% power · Est. roll ${distanceLabel(roll, true)}`;
    }
    this.meter.hidden = !address && !swinging && !(o.phase === 'down' && o.spinLocked != null);
    if (address) this.meterPower = undefined;
    this.swingButton.querySelector('span').textContent = { address: 'Start swing', power: 'Lock power', accuracy: 'Set accuracy', spin: 'Set spin' }[o.phase] || 'Swing';
    this.paintMeter();
    if (!address) this.updatePreview();
  }

  closeShotMenus(except) {
    for (const menu of this.sideMenus) {
      if (menu !== except) menu.open = false;
    }
  }

  paintMeter() {
    const o = this.on;
    if (this.meter.hidden) return;
    const power = o.phase === 'power' ? clamp(precisionPutt(o) ? o.cursor ** 3 : o.cursor, 0, 1) : o.power;
    const timing = o.phase === 'accuracy' || o.accuracyLocked != null && ['spin', 'down'].includes(o.phase);
    const spinMeter = this.meter.querySelector('.golf-spin-meter');
    spinMeter.hidden = !o.timedSpin || o.putt;
    this.meter.classList.toggle('has-spin', !spinMeter.hidden);
    spinMeter.classList.toggle('active', o.phase === 'spin' || o.spinLocked != null);
    const spinPosition = o.phase === 'spin' ? o.cursor : o.spinLocked ?? 1;
    spinMeter.style.setProperty('--spin-position', `${(1 - clamp(spinPosition, 0, 1)) * 100}%`);
    spinMeter.querySelector('.golf-spin-result').textContent = o.spinLocked == null ? '' :
      o.spinAmount ? `${o.spinAmount > 0 ? 'Backspin' : 'Run'} ${Math.round(Math.abs(o.spinAmount) * 100)}%` : 'Neutral';
    const precision = precisionPutt(o);
    const angle = precision ? Math.cbrt(power) : power;
    if (o.phase === 'address') {
      const reach = this.shot().total;
      o.suggestedPower = reach > 0 && o.dist <= reach ? o.dist / reach : null;
    }
    const suggested = o.suggestedPower;
    const label = this.meter.querySelector('.golf-suggested-label');
    const tick = this.meter.querySelector('.arc-suggested');
    label.hidden = suggested == null;
    tick.style.visibility = suggested == null ? 'hidden' : 'visible';
    if (suggested != null) {
      const position = precision ? Math.cbrt(suggested) : suggested;
      tick.style.strokeDashoffset = `${-clamp(position * 100 - 0.75, 0, 98.5)}`;
      label.textContent = `Suggested ${Math.round(suggested * 100)}%`;
    }
    this.meter.querySelector('.arc-ticks').style.strokeDasharray = precision ? '1 62 1 15.4 1 10.5 1 100' : '';
    this.meter.dataset.phase = o.phase;
    this.meter.querySelector('.arc-fill').style.strokeDasharray = `${angle * 100} 100`;
    const cursor = this.meter.querySelector('.arc-cursor');
    const target = this.meter.querySelector('.arc-target');
    cursor.style.strokeDashoffset = `${-clamp(o.accuracyLocked ?? o.cursor ?? 0, 0, 0.98) * 100}`;
    target.style.strokeDasharray = `${200 * (o.zone || 0)} 100`;
    target.style.strokeDashoffset = `${-100 * (0.2 - (o.zone || 0))}`;
    cursor.style.visibility = target.style.visibility = timing ? 'visible' : 'hidden';
    this.meter.querySelector('strong').textContent = `${Math.round(power * 100)}%`;
    if (this.meterPower !== power) {
      const shot = power ? this.shot(power) : null;
      const distance = o.putt ? shot?.total : shot?.carry;
      this.meter.querySelector('.golf-live-distance').textContent =
        `Est. ${o.putt ? 'roll' : 'carry'} ${distanceLabel(distance ?? 0, o.putt)}`;
      this.meterPower = power;
    }
  }

  placeMeter() {
    const r = this.view(), p = this.cm.entities.person.position;
    const width = this.meter.offsetWidth, height = this.meter.offsetHeight;
    const compact = 132 / 240;
    const preferred = this.on.phase === 'address' ? compact : 1;
    const edge = 8;
    const leftEdge = Math.max(r.left, 0) + edge;
    const rightEdge = Math.min(r.left + r.width, window.innerWidth) - edge;
    const topEdge = Math.max(r.top, 0) + edge;
    const bottomEdge = Math.min(r.top + r.height, window.innerHeight) - edge;
    const panel = this.clubPanel.getBoundingClientRect();
    _v.set(p.x, p.y + 1, p.z).project(this.cameraSystem.camera);
    const projected = Number.isFinite(_v.x) && Number.isFinite(_v.y) && _v.z >= -1 && _v.z <= 1;
    const left = r.left + (_v.x + 1) * r.width / 2 + 32;
    const top = Math.max(topEdge, r.top + (1 - _v.y) * r.height / 2 - 52);
    const availableRight = panel.bottom > top && panel.top < top + height * preferred
      ? Math.min(rightEdge, panel.left - edge) : rightEdge;
    const scale = Math.min(preferred, (availableRight - left) / width, (bottomEdge - top) / height);
    if (projected && left >= leftEdge && scale >= compact) {
      this.meter.style.left = `${left}px`;
      this.meter.style.top = `${top}px`;
      this.meter.style.setProperty('--meter-scale', scale);
      return;
    }
    // Leave room for the locked putt readout to wrap below the meter.
    const controls = this.line.getBoundingClientRect();
    const controlsTop = this.on.putt && preferred === 1 ? Math.min(controls.top, controls.bottom - 96) : controls.top;
    const bottom = Math.min(bottomEdge, controlsTop - edge);
    const heightScale = Math.min(preferred, (bottom - topEdge) / height);
    const fallbackRight = panel.top < bottom && panel.bottom > bottom - height * heightScale
      ? Math.min(rightEdge, panel.left - edge) : rightEdge;
    const fallbackScale = Math.max(0, Math.min(heightScale, (fallbackRight - leftEdge) / width));
    const scaledWidth = width * fallbackScale;
    const centered = (leftEdge + rightEdge - scaledWidth) / 2;
    this.meter.style.left = `${clamp(centered, leftEdge, Math.max(leftEdge, fallbackRight - scaledWidth))}px`;
    this.meter.style.top = `${bottom - height * fallbackScale}px`;
    this.meter.style.setProperty('--meter-scale', fallbackScale);
  }

  syncSwingPause(blocked, time = performance.now()) {
    const o = this.on;
    if (!o) return;
    if (blocked) o.meterPausedAt ??= time;
    else if (o.meterPausedAt != null) {
      if (o.meterStartedAt != null) o.meterStartedAt += Math.max(0, time - o.meterPausedAt);
      o.meterPausedAt = null;
    }
  }

  swingCursor(time) {
    const o = this.on, power = o.phase === 'power', precision = precisionPutt(o);
    const rate = power ? (precision ? 0.50 : 0.8) : (precision ? -0.62 : -0.95);
    const elapsed = Math.max(0, (o.meterPausedAt ?? time) - o.meterStartedAt) / 1000;
    return (power ? 0 : 1) + elapsed * rate * DIFFICULTY[o.settings.difficulty][0];
  }

  cancelSwing() {
    const o = this.on;
    if (!o || (o.phase !== 'power' && o.phase !== 'accuracy' && o.phase !== 'spin')) return;
    o.phase = 'address';
    o.power = o.phi = 0;
    o.meterStartedAt = o.meterPausedAt = null;
    this.pose(0);
    this.say();
  }

  activateSwing(time = performance.now()) {
    const o = this.on;
    if (!o || this.dialog.open || o.phase !== 'address' && o.phase !== 'power' && o.phase !== 'accuracy' && o.phase !== 'spin') return;
    const now = performance.now();
    // Some hosts report event timestamps in epoch time or leave them unset.
    if (!(time > 0 && time <= now + 1)) time = now;
    this.syncSwingPause(false, time);
    if (o.phase === 'address') {
      o.accuracyLocked = o.spinLocked = null;
      o.spinAmount = 0;
      o.phase = 'power';
      o.cursor = 0;
      o.meterStartedAt = time;
    } else {
      const cursor = this.swingCursor(time);
      if (cursor > 1.08 || cursor < 0) { this.cancelSwing(); return; }
      if (o.phase === 'spin') { this.lockSpin(cursor); this.say(); return; }
      if (o.phase === 'power') {
        o.power = clamp(precisionPutt(o) ? cursor ** 3 : cursor, 0.002, 1);
        const top = o.putt ? 0.4 : 1.85;
        o.phi = top * Math.min(1, cursor);
        if (o.settings.swing === 'Three-click') {
          o.phase = 'accuracy';
          o.cursor = 1;
          o.meterStartedAt = time;
          const [x, z] = this.hole().pin;
          const shortPutt = Math.hypot(x - o.ball.x, z - o.ball.z) <= 0.6096;
          const width = o.putt ? (shortPutt ? 0.16 : 0.12) : 0.035 + 0.05 * (1 - Math.min(1, this.shot(o.power).carry / 205));
          o.zone = width * DIFFICULTY[o.settings.difficulty][1] * (1 - 0.55 * Math.abs(o.shape || 0));
        } else this.finishTiming(0, false, time);
      } else {
        o.accuracyLocked = cursor;
        const offset = cursor - 0.2;
        o.shape *= 1 - Math.min(0.65, Math.max(0, Math.abs(offset) - o.zone) * 2);
        this.finishTiming(Math.sign(offset) * Math.max(0, Math.abs(offset) - o.zone) * 0.55,
          Math.abs(offset) <= o.zone / 3, time);
      }
    }
    this.say();
  }

  finishTiming(error, centered, time) {
    const o = this.on;
    if (!o.timedSpin || o.putt) return this.commitSwing(error);
    o.phase = 'spin';
    o.cursor = 1;
    o.meterStartedAt = time;
    o.timingError = error;
    o.centeredStrike = centered;
  }

  lockSpin(cursor) {
    const o = this.on;
    o.spinLocked = cursor;
    const distance = Math.abs(Math.abs(cursor - 0.5) - 1 / 3);
    const strength = clamp(1 - Math.max(0, distance - 1 / 18) * 9, 0, 1);
    const backspin = cursor < 1 / 3;
    o.spinAmount = cursor >= 1 / 3 && cursor <= 2 / 3 ? 0 : backspin ? Math.min(strength, o.centeredStrike ? 1 : 0.7) : -strength;
    this.commitSwing(o.timingError);
  }

  commitSwing(error) {
    this.clearLandingPreview();
    const o = this.on;
    o.shotAim = o.aim + error;
    o.phase = 'down';
    o.meterStartedAt = o.meterPausedAt = null;
    o.t = 0;
    o.top = o.phi || (o.putt ? 0.2 : 1);
  }

  // the player beside the ball, the club's head behind it; how far the club is drawn back says the pose
  swingFrame(phi) {
    const club = CLUBS[this.on.club], putt = !!club.putt;
    // the plane the hands and club swing in, in the player's own space: +Z toward the ball, +X down the hole
    const ay = putt ? -0.9 : -0.83, az = putt ? 0.43 : 0.56, al = Math.hypot(ay, az);
    const A = [0, ay / al, az / al], arm = 0.6, len = putt ? 0.86 : 1.0;
    const S = [0, putt ? 1.36 : 1.38, 0.2];
    const psi = putt ? phi : phi > 0 ? Math.min(phi * 1.45, phi + 1.25) : phi * 1.3;
    const hands = [-Math.sin(phi) * arm + S[0], S[1] + Math.cos(phi) * arm * A[1], S[2] + Math.cos(phi) * arm * A[2]];
    const dir = [-Math.sin(psi), Math.cos(psi) * A[1], Math.cos(psi) * A[2]];
    // the follow-through carries the hands up and round past the front shoulder
    if (phi < 0) { hands[1] += Math.min(0.5, -phi * 0.25); hands[2] -= Math.min(0.25, -phi * 0.1); }
    return { hands, dir, len, head: [hands[0] + dir[0] * len, hands[1] + dir[1] * len, hands[2] + dir[2] * len] };
  }

  // stands the player where the club's head meets the ball, facing it, and poses them
  place() {
    const o = this.on, p = this.cm.entities.person, b = o.ball;
    const h = Math.atan2(-Math.sin(o.aim), Math.cos(o.aim)); // their left down the aim
    const sn = Math.sin(h), cs = Math.cos(h);
    const rest = this.swingFrame(0).head;
    // local (x, z) → world: x along their left (cos h, -sin h), z ahead (sin h, cos h)
    // where they stand is set once as they line up; aiming after that only turns them on the spot
    if (!o.planted) {
      const fx = b.x - (rest[0] * cs + rest[2] * sn), fz = b.z - (-rest[0] * sn + rest[2] * cs);
      // on the grass as it's drawn, where the ball is, not sunk into it as people walking are
      o.planted = { x: fx, z: fz, y: Math.max(this.cm.getGroundHeight(fx, fz, 'person'), turf(fx, fz) - 0.02) };
    }
    const fx = o.planted.x, fz = o.planted.z, fy = o.planted.y;
    p.position.set(fx, fy, fz);
    // Golf moves the player directly to the ball, sometimes across roads between holes.
    // Start the traffic collision sweep at the new stance, as for a teleport.
    p.prevX = fx;
    p.prevZ = fz;
    p.heading = h;
    p.speed = p.verticalVel = 0;
    o.at = { x: fx, z: fz, h };
    this.pose(o.phi || 0);
  }

  pose(phi) {
    const o = this.on, p = this.cm.entities.person, f = this.swingFrame(phi);
    const g = p.golf || (p.golf = { pose: { hip: [0, 0.95, -0.06], shoulder: [0, 1.45, 0.16], hand: [0.02, 0.9, 0.5], foot: [0.24, 0.07, 0.02], standing: true, hands: [[0, 0, 0], [0, 0, 0]] } });
    const pz = g.pose;
    pz.foot[0] = CLUBS[o.club].putt ? 0.17 : 0.25;
    // both hands on the grip, the lead one above the other
    pz.hands[0][0] = f.hands[0]; pz.hands[0][1] = f.hands[1]; pz.hands[0][2] = f.hands[2];
    pz.hands[1][0] = f.hands[0] + f.dir[0] * 0.09; pz.hands[1][1] = f.hands[1] + f.dir[1] * 0.09; pz.hands[1][2] = f.hands[2] + f.dir[2] * 0.09;
    // the club, from the hands, into the world
    const h = p.heading, sn = Math.sin(h), cs = Math.cos(h);
    const wx = (l) => p.position.x + l[0] * cs + l[2] * sn, wz = (l) => p.position.z - l[0] * sn + l[2] * cs;
    this.club.position.set(wx(f.hands), p.position.y + f.hands[1], wz(f.hands));
    _v.set(f.dir[0] * cs + f.dir[2] * sn, f.dir[1], -f.dir[0] * sn + f.dir[2] * cs).normalize();
    _q.setFromUnitVectors(_up, _v);
    this.club.quaternion.copy(_q);
    // the shaft reaches down to the head; the head turned square to the line of play
    this.shaft.scale.y = f.len;
    this.head.position.set(0, f.len, 0);
    this.head.quaternion.setFromAxisAngle(_up, 0);
    this.club.scale.setScalar(1);
    this.club.updateMatrixWorld(true);
  }

  // the hole shown over the view wherever it is, trees or hills in the way: a marker on the pin with how far it is
  tagPin() {
    if (!this.on) return;
    const o = this.on, h = this.hole(), cam = this.cameraSystem.camera, el = this.cameraSystem.domElement;
    let t = this.pinTag;
    if (!t) {
      t = this.pinTag = document.createElement('div');
      t.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:5;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;font:700 15px system-ui,-apple-system,sans-serif;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.8),0 0 8px rgba(0,0,0,.5);white-space:nowrap';
      t.innerHTML = '<span></span><svg width="18" height="12" viewBox="0 0 18 12" style="margin-top:2px;filter:drop-shadow(0 1px 2px rgba(0,0,0,.7))"><path d="M1 1h16L9 11z" fill="#fff"/></svg>';
      document.body.appendChild(t);
    }
    const px = h.pin[0], pz = h.pin[1];
    _v.set(px, turf(px, pz) + 2.6, pz).project(cam);
    const shown = o.phase !== 'holed' && o.phase !== 'results' && _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1 && el;
    if (!shown) { t.style.display = 'none'; return; }
    const r = this.view();
    t.style.display = 'flex';
    t.style.left = `${r.left + (_v.x + 1) / 2 * r.width}px`;
    t.style.top = `${r.top + (1 - _v.y) / 2 * r.height}px`;
    const words = distanceLabel(Math.hypot(px - o.ball.x, pz - o.ball.z), o.putt);
    if (t.firstChild.textContent !== words) t.firstChild.textContent = words;
  }

  // player one's view on the screen: the whole canvas, or its left half in split screen
  view() {
    const r = this.cameraSystem.domElement.getBoundingClientRect();
    return document.body.classList.contains('split') ? { left: r.left, top: r.top, width: r.width / 2, height: r.height } : r;
  }

  update(dt, blocked = false) {
    if (this.teeMarksV !== TEE_MARKS_V) {
      this.teeMarks?.removeFromParent();
      this.teeMarks?.traverse((x) => { x.geometry?.dispose(); x.material?.map?.dispose(); x.material?.dispose?.(); });
      this.buildTeeMarks();
    }
    const o = this.on;
    if (!o) { if (this.pinTag) this.pinTag.style.display = 'none'; return; }
    const cm = this.cm, p = cm.entities.person, k = cm.keys;
    // another way of getting about, a teleport or a fall ends the round
    if (cm.activeMode !== 'person' || p.fallen || p.onBus || p.chute) return this.quit();
    // a teleport ends the round; a nudge (a car going by, a bump from something near the tee) only puts them back
    if (o.at) {
      const off = Math.hypot(p.position.x - o.at.x, p.position.z - o.at.z);
      if (off > 6) return this.quit();
      if (off > 0.05 && o.planted) { p.position.set(o.planted.x, o.planted.y, o.planted.z); p.heading = o.at.h; p.speed = p.verticalVel = 0; }
    }
    this.impacts.update(dt);
    const b = o.ball, club = CLUBS[o.club];
    this.syncSwingPause(this.dialog.open || blocked);
    if (blocked || this.dialog.open) {
      if (!blocked && this.bookMap && this.dialog.querySelector('[data-yardage]')) {
        const wind = formatWind(this.displayWind());
        if (this.bookWind !== wind || (o.phase === 'address' && this.bookPreview !== this.landingPreview())) this.drawBook();
      }
      return;
    }
    if (o.phase === 'address') {
      const turn = (Number(k.left) || 0) - (Number(k.right) || 0);
      if (turn) {
        o.aim -= turn * dt * (o.putt ? 0.3 : 0.6);
        this.place();
        this.say();
      }
    } else if (o.phase === 'power' || o.phase === 'accuracy' || o.phase === 'spin') {
      const powerPass = o.phase === 'power';
      const precision = precisionPutt(o);
      o.cursor = this.swingCursor(performance.now());
      if (o.cursor > 1.08 || o.cursor < 0) {
        if (o.phase === 'spin') { this.lockSpin(0.5); this.say(); }
        else this.cancelSwing();
      } else {
        o.cursor = Math.min(o.cursor, 1.08);
        const top = o.putt ? 0.4 : 1.85;
        const backswing = powerPass ? o.cursor : precision ? Math.cbrt(o.power) : o.power;
        o.phi = top * Math.min(1, backswing);
        this.pose(o.phi);
      }
    } else if (o.phase === 'down') {
      o.t += dt;
      const T = club.putt ? 0.32 : 0.2, u = Math.min(1, o.t / T);
      o.phi = o.top * (1 - u * u);
      this.pose(o.phi);
      if (u >= 1) this.strike();
    } else if (o.phase === 'flight' || o.phase === 'rest' || o.phase === 'holed') {
      // the follow-through, held
      if (o.phi > -(club.putt ? o.top : 2.1)) { o.phi -= dt * (club.putt ? 1.6 : 11); this.pose(o.phi); }
      if (o.phase === 'flight') this.fly(dt);
      else if ((o.wait -= dt) <= 0) { this.next(); if (this.on !== o) return; }
    }
    this.updateMinimap();
    // the golf words under player one's view: the middle of its half in split screen, not on the divider
    const mid = document.body.classList.contains('split') ? '25%' : '';
    if (this.line.style.left !== mid) this.line.style.left = mid;
    // the ball, kept a few pixels across however far the camera is
    this.ball.position.set(b.x, b.y, b.z);
    const cd = this.cameraSystem.camera.position.distanceTo(this.ball.position);
    // the ball as it's seen: a lit white golf ball sitting on the grass, its true size up close and only a little
    // bigger far off so it can still be followed
    if (!this.ballSeen || !this.ballSeen.v2) {
      if (this.ballSeen) { this.ballSeen.face.removeFromParent(); this.ballSeen.rim?.removeFromParent(); }
      const face = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), new THREE.MeshStandardNodeMaterial({ color: 0xffffff, roughness: 0.45, emissive: 0x5a5a5a, flatShading: true }), 1);
      face.frustumCulled = false;
      this.ballSeen = { face, v2: true };
      this.group.add(face);
    }
    const br = BALL_R * Math.max(1, Math.min(3, cd / 15)), mm = new THREE.Matrix4();
    mm.makeScale(br, br, br).setPosition(b.x, b.y - BALL_R + br, b.z);
    this.ballSeen.face.setMatrixAt(0, mm); this.ballSeen.face.instanceMatrix.needsUpdate = true;
    this.ballSeen.face.visible = o.phase !== 'holed' && o.phase !== 'results';
    this.ball.visible = false;
    golfTurfFocus.value.set(b.x, b.z, 0, 1);
    this.updatePreview();
    this.tagPin();
    if (!this.meter.hidden) {
      this.placeMeter();
      this.paintMeter();
    }
    this.updateShotPath();
  }

  clearShotPath() {
    if (!this.shotPath) return;
    this.shotPath.removeFromParent();
    this.shotPath.geometry.dispose();
    this.shotPath.material.dispose();
    this.shotPath = null;
    this.drawnPath = null;
  }

  updateShotPath() {
    const o = this.on, mode = this.pathMode.value;
    const predicted = o && this.previewGroup.visible && (mode === 'Prediction only' || mode === 'Both');
    const path = predicted ? this.drawnPreview?.path :
      mode === 'Actual only' || mode === 'Both' ? o?.flightPath : null;
    if (!path || path.length < 2) { this.clearShotPath(); return; }
    if (path === this.drawnPath && path.length === this.drawnPathLength) return;
    this.clearShotPath();
    const points = predicted ? path.map(([x, y, z]) => new THREE.Vector3(x, y + 0.04, z)) : path;
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = predicted ? new THREE.LineDashedMaterial({ color: 0xffdc75, dashSize: 2, gapSize: 1 }) :
      new THREE.LineBasicMaterial({ color: 0xffffff });
    this.shotPath = new THREE.Line(geometry, material);
    if (predicted) this.shotPath.computeLineDistances();
    this.group.add(this.shotPath);
    this.drawnPath = path;
    this.drawnPathLength = path.length;
  }

  updateGrass() {
    const o = this.on;
    if (o) this.grass.update(o.ball, this.cameraSystem.camera.position, this.hole(), o.phase, o.lie);
  }

  strike() {
    this.clearLandingPreview();
    const o = this.on, club = CLUBS[o.club], p = o.power;
    o.strokes++;
    o.swings++;
    o.phase = 'flight';
    o.fast = false;
    this.clearFastForwardHold();
    o.flightBudget = 0;
    o.groundContact = false;
    const { x, z } = this.cm.golfWind || ZERO_WIND;
    o.flightWind = { x, z };
    if (this.flightControls) this.flightControls.hidden = false;
    this.fastButton.hidden = false;
    this.fastButton.disabled = false;
    this.fastButton.querySelector('span').textContent = 'Fast-forward';
    if (this.fastHint) this.fastHint.hidden = false;
    if ((o.lie === 'fairway' || o.lie === 'rough') && !club.putt && club.rough !== 0.68) {
      this.impacts.add(o.ball.x + 0.16 * Math.cos(o.shotAim), o.ball.z + 0.16 * Math.sin(o.shotAim), o.lie, o.shotAim);
    }
    const shot = this.launch(o, p, o.shotAim);
    o.flightPath = [new THREE.Vector3(o.ball.x, o.ball.y, o.ball.z)];
    this.previewGroup.visible = false;
    this.startRecording();
    if (this.sounds.v !== 2) this.sounds = { v: 2, club: strikeSound(false), putt: strikeSound(true), cup: this.sounds.cup };
    if (this.soundOn()) sound.play(club.putt ? this.sounds.putt : this.sounds.club, { volume: club.putt ? 0.35 + 0.4 * p : 0.55 + 0.4 * p, pitch: 0.95 + random() * 0.1 });
    if (!club.putt) rumble(0, 0.25 + 0.4 * p, 0.5 * p, 0.12);
    log(`[golf] stroke ${o.strokes} with the ${club.name}, ${Math.round(shot.total * YD)} yd estimated, from ${o.lie}`);
    this.say();
  }

  launch(o, power, aim) {
    const b = o.ball, club = CLUBS[o.club];
    releaseRapierShot(o);
    o.treeSeed = (Math.imul(Math.round(b.x * 1000), 31)
      ^ Math.round(b.z * 1000) ^ Math.round(aim * 1e6) ^ o.swings) || 1;
    o.carryPoint = null;
    o.firstContactSpeed = o.firstContactAngle = o.cupEntrySpeed = undefined;
    o.firstBounce = o.firstBounceHorizontalSpeed = undefined;
    o.impactSettled = o.cupContact = false;
    o.rolled = 0;
    o.landed = false;
    const shot = this.shot(power, aim);
    o.greenRun = club.run * power;
    o.wedge = club.id === 'pw' || club.id === 'sw' || club.id === 'lw';
    const cx = Math.cos(aim), cz = Math.sin(aim);
    if (club.putt) {
      b.vx = cx * shot.speed; b.vz = cz * shot.speed; b.vy = 0;
      b.spin = 0;
      o.rolling = true;
    } else {
      const dh = turf(shot.x, shot.z) + BALL_R - b.y;
      const v = launchSpeed(shot.carry, shot.angle, shot.spin, Math.min(dh, shot.carry * Math.tan(shot.angle) * 0.5));
      b.vx = cx * Math.cos(shot.angle) * v; b.vz = cz * Math.cos(shot.angle) * v;
      b.vy = Math.sin(shot.angle) * v;
      b.spin = shot.spin;
      b.curve = o.shape || 0;
      b.y += FLIGHT_START_LIFT;
      o.rolling = false;
    }
    o.treeHit = false;
    o.treeQuery = null;
    if (o.settings.physics !== 'rapier') o.shotRun = shot.run;
    o.hangTime = 0;
    return shot;
  }

  keyboardShortcut(code) {
    const o = this.on;
    if (!o || this.dialog.open) return false;
    const address = o.phase === 'address';
    const controlsVisible = address || o.phase === 'power' || o.phase === 'accuracy' || o.phase === 'spin';
    switch (code) {
      case 'KeyF':
        if (o.phase === 'flight' && !o.fast && this.holdStartedAt == null) this.holdStartedAt = performance.now();
        return true;
      case 'KeyC':
      case 'KeyT':
      case 'KeyI': {
        if (code === 'KeyI') { if (address && !o.putt) this.spin.click(); return true; }
        const select = code === 'KeyC' ? this.clubSelect : this.trajectory;
        if (address && (code === 'KeyC' || !o.putt) && select.length) {
          for (let offset = 1; offset <= select.length; offset++) {
            const index = (select.selectedIndex + offset) % select.length;
            if (select.options[index].disabled) continue;
            select.selectedIndex = index;
            break;
          }
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return true;
      }
      case 'KeyY':
        if (controlsVisible) this.yardageBook();
        return true;
      case 'KeyP':
        if (address) {
          if (o.putt) this.puttPreviewButton.click();
          else this.previewHolds.add('KeyP');
        }
        return true;
      case 'KeyR':
        if (address && o.putt) this.readGreen();
        return true;
      default:
        return false;
    }
  }

  clearFastForwardHold() {
    this.holdStartedAt = null;
    if (this.on) this.on.fastKey = false;
    if (this.fastHint) this.fastHint.textContent = '';
  }

  hideFlightControls() {
    this.clearFastForwardHold();
    if (this.flightControls) this.flightControls.hidden = true;
    if (this.fastButton) this.fastButton.hidden = true;
  }

  fastForward() {
    if (this.on?.phase !== 'flight' || this.on.fast) return;
    this.clearFastForwardHold();
    this.on.fast = true;
    this.fastButton.disabled = true;
    this.fastButton.querySelector('span').textContent = 'Fast-forwarding…';
    if (this.fastHint) this.fastHint.hidden = true;
  }

  controllerY() {
    if (this.on?.phase === 'flight') this.fastForward();
    else if (this.on?.phase === 'address') this.yardageBook();
  }

  fly(dt) {
    const o = this.on;
    if (!o.fast && !o.fastKey && this.holdStartedAt != null && performance.now() - this.holdStartedAt >= FAST_HOLD_MS) {
      o.fastKey = true;
      if (this.fastHint) this.fastHint.textContent = 'Release F to resume normal speed';
    }
    o.flightBudget = Math.min(MAX_SHOT_STEPS * SHOT_STEP, o.flightBudget + dt * ((o.fast || o.fastKey) ? 8 : 1));
    for (let step = 0; step < MAX_SHOT_STEPS && o.flightBudget >= SHOT_STEP && o.phase === 'flight'; step++) {
      o.flightBudget -= SHOT_STEP;
      const outcome = this.advanceBall(o, SHOT_STEP);
      this.recordPosition();
      if (o.flightPath && (outcome || o.flightPath.at(-1).distanceToSquared(_v.set(o.ball.x, o.ball.y, o.ball.z)) >= 0.04)) {
        o.flightPath.push(new THREE.Vector3(o.ball.x, o.ball.y, o.ball.z));
      }
      if (!outcome) continue;
      releaseRapierShot(o);
      this.hideFlightControls();
      o.fast = false;
      if (outcome === 'water') this.penalty('In the water');
      else if (outcome === 'holed') this.holed();
      else this.stopped();
    }
    this.updateGhost(o.hangTime);
  }

  advanceBall(o, dt, preview = false) {
    const { x, z } = o.ball;
    const wind = preview ? this.cm.golfWind || ZERO_WIND : o.flightWind;
    const rapier = o.settings.physics === 'rapier';
    const useTrees = !preview || rapier;
    if (useTrees && (!o.treeQuery || Math.hypot(x - o.treeQuery.x, z - o.treeQuery.z) > 4)) {
      o.treeQuery = { x, z, trees: this.treesNear(x, z, 29) };
    }
    const trees = useTrees ? o.treeQuery.trees : [];
    return (rapier ? stepRapierBall : stepBall)(o, dt, SHOT_WORLD, {
      wind, pin: this.hole().pin, greenSpeed: this.on.settings.green,
      collideTrees: trees.length ? (ball, step) => this.throughTrees(o, ball, trees, step, preview) : undefined,
      onGroundContact: preview ? undefined : (x, z, lie) => this.impacts.add(x, z, lie)
    });
  }

  // the trees within r of (x, z): { x, z, g (the ground at its foot), trunk, h }
  treesNear(x, z, r) {
    const out = [];
    for (const c of this.cm.nearColliders?.(x, z, r) || []) {
      const k = c.knock;
      if (!k || k.kind !== 'tree' || k.down || (k.x - x) ** 2 + (k.z - z) ** 2 > r * r) continue;
      const h = k.height || 8;
      out.push({ x: k.x, z: k.z, g: groundHeight(k.x, k.z), trunk: k.trunk || 0.2, h });
    }
    return out;
  }
  // A ball among the trees: off a trunk it glances away, and in a crown each metre it goes through has a chance of
  // clipping a branch, which takes most of its speed and turns it, mostly down; the leaves slow it a little as it goes
  throughTrees(o, b, trees, step, preview) {
    const sample = () => {
      let seed = o.treeSeed;
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      o.treeSeed = seed;
      return (seed >>> 0) / 4294967296;
    };
    for (const t of trees) {
      const dx = b.x - t.x, dz = b.z - t.z, d = Math.hypot(dx, dz), up = b.y - t.g;
      if (up < 0 || up > t.h) continue;
      const tr = t.trunk * (up < 0.5 ? 1.4 : 1) + BALL_R;
      if (up < t.h * TRUNK_TOP && d < tr) {
        const nx = dx / (d || 1), nz = dz / (d || 1), into = b.vx * nx + b.vz * nz;
        b.x = t.x + nx * tr; b.z = t.z + nz * tr;
        if (into < 0) {
          // back off the bark at about half the speed it hit with, sliding on along it a little slower
          const tx = b.vx - into * nx, tz = b.vz - into * nz;
          b.vx = tx * 0.75 - into * 0.45 * nx; b.vz = tz * 0.75 - into * 0.45 * nz;
          this.treeKnock(o, Math.abs(into), preview);
        }
        continue;
      }
      if (o.rolling) continue;
      const rx = Math.max(1.6, t.h * CROWN_RX), ry = t.h * CROWN_RY, cy = t.h * CROWN_Y;
      const e = (d / rx) ** 2 + ((up - cy) / ry) ** 2;
      if (e > 1) continue;
      const sp = Math.hypot(b.vx, b.vy, b.vz);
      // the leaves and twigs
      const keep = 1 - Math.min(0.5, 0.6 * step);
      b.vx *= keep; b.vy *= keep; b.vz *= keep;
      // a branch, more likely deeper in
      if (sample() < sp * step * 0.3 * (1.3 - e)) {
        const k = 0.2 + sample() * 0.35, a = sample() * Math.PI * 2, spread = sp * k * 0.8;
        b.vx = b.vx * k * 0.5 + Math.cos(a) * spread * 0.6;
        b.vz = b.vz * k * 0.5 + Math.sin(a) * spread * 0.6;
        b.vy = Math.min(b.vy * k * 0.3, 0) - sample() * spread * 0.4;
        b.spin = (b.spin || 0) * 0.3;
        this.treeKnock(o, sp * 0.4, preview);
      }
    }
  }
  // the ball's knock on wood: its run on landing is gone, and a tock
  treeKnock(o, speed, preview) {
    if (!o.treeHit && !preview) log(`[golf] into a tree at ${Math.round(speed * 2.237)} mph`);
    o.treeHit = true;
    if (o.settings.physics !== 'rapier') o.landed = true;
    if (!preview && speed > 2 && this.soundOn()) sound.play(this.sounds.putt, { volume: Math.min(0.5, 0.15 + speed * 0.02), pitch: 1.5 + random() * 0.4 });
  }

  stopped() {
    const o = this.on, b = o.ball, h = this.hole();
    b.vx = b.vy = b.vz = 0;
    // out of bounds: well off the hole, and not on any of the course's greens or fairways
    const off = distToLine(h.line, b.x, b.z);
    const lie = surfaceAt(b.x, b.z);
    if (off > 85 && (lie === 'rough' || off > 160)) return this.penalty('Out of bounds');
    this.finishRecording(lie);
    o.phase = 'rest';
    o.wait = 1.4;
    const yd = Math.round(Math.hypot(h.pin[0] - b.x, h.pin[1] - b.z) * YD);
    log(`[golf] at rest on ${lie}, ${yd} yd from the pin`);
    // a hole that's got away: picked up at five over par, counted as one more, and on to the next
    if (o.legacy && o.strokes >= h.par + 5) this.pickUp();
    else this.keep();
  }

  pickUp() {
    const o = this.on, h = this.hole();
    o.pickedUp = true;
    o.strokes++;
    o.phase = 'holed';
    o.wait = 2.6;
    // (its number before it's counted played: off Huron Hills the number is how many are played)
    const n = this.holeNumber();
    this.completeHole(n, h.par);
    this.notice(`Picked up · ${o.strokes}`, 2.4);
    log(`[golf] picked up on ${n} at ${o.strokes} (par ${h.par})`);
    this.controls.hidden = this.meter.hidden = true;
    this.words.textContent = `Hole ${n} · ${o.strokes} · ${this.total()}${this.ghostScore()}`;
  }

  penalty(words) {
    const o = this.on, b = o.ball;
    this.finishRecording(words);
    o.strokes++;
    b.x = o.from.x; b.z = o.from.z;
    b.y = turf(b.x, b.z) + BALL_R;
    b.vx = b.vy = b.vz = 0;
    o.phase = 'rest';
    o.wait = 1.6;
    o.again = true;
    this.notice(`${words} · one stroke penalty`, 2.4);
    this.keep();
    log(`[golf] ${words.toLowerCase()}: a stroke and the shot again`);
  }

  canTapIn() {
    const o = this.on;
    if (!o || o.phase !== 'address' || o.lie !== 'green') return false;
    const [x, z] = this.hole().pin;
    return Math.hypot(o.ball.x - x, o.ball.z - z) <= 0.3048;
  }

  tapIn() {
    if (this.dialog.open || !this.canTapIn()) return;
    const o = this.on, b = o.ball;
    const [x, z] = this.hole().pin;
    this.clearLandingPreview();
    o.strokes++;
    o.swings++;
    o.hangTime = 0;
    this.startRecording();
    b.x = x; b.z = z; b.y = turf(x, z) - 0.05;
    // Give the ghost two samples as with a played stroke.
    o.hangTime = 0.2;
    this.holed();
  }

  holed() {
    const o = this.on, h = this.hole(), b = o.ball;
    if (o.played.includes(o.hole)) return;
    this.finishRecording('Holed');
    if (o.settings.physics !== 'rapier') {
      b.x = h.pin[0]; b.z = h.pin[1]; b.y = turf(b.x, b.z) - 0.05;
    }
    b.vx = b.vy = b.vz = 0;
    o.phase = 'holed';
    o.wait = 3.2;
    const diff = o.strokes - h.par;
    const words = o.strokes === 1 ? 'Hole in one!' : RESULT[diff] || `${o.strokes} strokes`;
    const n = this.holeNumber();
    this.completeHole(n, h.par);
    this.notice(words, 2.8);
    if (this.soundOn()) sound.play(this.sounds.cup, { volume: 0.8 });
    rumble(0, 0.2, 0.35, 0.15);
    log(`[golf] holed out on ${n} in ${o.strokes} (par ${h.par})`);
    this.controls.hidden = this.meter.hidden = true;
    this.words.textContent = `Hole ${n} · ${o.strokes} · ${this.total()}${this.ghostScore()}`;
  }

  total() {
    const card = this.on.card;
    const s = card.reduce((t, c) => t + c.strokes, 0), d = s - card.reduce((t, c) => t + c.par, 0);
    return `${s} for ${card.length} ${card.length === 1 ? 'hole' : 'holes'} (${d === 0 ? 'even' : d > 0 ? `+${d}` : d})`;
  }

  next() {
    this.clearShotPath();
    this.on.flightPath = null;
    const o = this.on;
    if (o.phase === 'rest') {
      o.again = false;
      o.phi = 0;
      this.address();
    } else if (o.phase === 'holed') this.showScorecard();
  }

  completeHole(ref, par) {
    const o = this.on;
    o.card.push({ ref, par, strokes: o.strokes });
    o.played.push(o.hole);
    const holes = o.practice ? [] : roundHoles(this.hole().course, o.settings.holeSet);
    if (holes.length && holes.every(i => o.played.includes(i))) this.recordRoundResult(holes);
    else this.keep();
  }

  recordRoundResult(holes) {
    const o = this.on;
    if (o.roundBest !== undefined) return;
    o.roundBest = '';
    if (!o.unranked && !o.pickedUp && o.card.length === holes.length && holes.every((i) => o.played.includes(i))) {
      const course = this.hole().course, score = o.card.reduce((sum, entry) => sum + entry.strokes, 0);
      const all = load('golfDivisionBest') || {}, key = division(course, o.settings), best = bestFor(course, o.settings, all);
      if (!Number.isFinite(best) || score < best) {
        all[key] = score;
        save('golfDivisionBest', all);
        o.roundBest = 'New personal best';
      } else o.roundBest = `Personal best ${best}`;
      if (o.recordingComplete && (score < best || !Number.isFinite(best) || (score === best && !this.replayFor(course, o.settings)))) {
        save(`golfReplay:${key}`, { score, card: o.card, shots: o.recording });
      }
    }
    this.keep();
  }

  showScorecard() {
    const o = this.on, h = this.hole();
    const holes = o.practice ? [o.hole] : roundHoles(h.course, o.settings.holeSet);
    const at = holes.indexOf(o.hole) + 1;
    const next = [...holes.slice(at), ...holes.slice(0, at)].find(i => !o.played.includes(i));
    const final = !o.practice && next === undefined;
    o.phase = 'results';
    if (final) this.recordRoundResult(holes);
    const card = new Map(o.card.map(entry => [entry.ref, entry]));
    const showYardage = h.yardage !== undefined;
    let totalYardage = 0;
    const rows = holes.map(i => {
      const { ref, par, yardage } = holeAtTee(course().holes[i], o.settings.tees), score = card.get(ref);
      const holePar = score?.par ?? par;
      if (showYardage) totalYardage += yardage;
      return `<tr${i === o.hole ? ' class="golf-current-hole"' : ''}><th scope="row"${i === o.hole ? ' aria-current="true"' : ''}>${ref}</th>
        <td>${holePar}</td>${showYardage ? `<td>${yardage}</td>` : ''}<td>${score?.strokes ?? ''}</td><td>${score ? relativeScore(score.strokes, holePar) : ''}</td></tr>`;
    }).join('');
    const strokes = o.card.reduce((sum, entry) => sum + entry.strokes, 0);
    const par = o.card.reduce((sum, entry) => sum + entry.par, 0);
    const primary = o.practice ? 'Replay hole' : final ? 'Finish round' : 'Next hole';
    this.showDialog(final ? 'Round scorecard' : `Hole ${h.ref} · Scorecard`, `
      ${showYardage ? `<p>${o.settings.tees} tees · ${totalYardage.toLocaleString('en-US')} yd</p>` : ''}
      <div class="golf-scorecard-scroll" tabindex="0" aria-label="Hole scores"><table class="golf-scorecard">
        <thead><tr><th scope="col">Hole</th><th scope="col">Par</th>${showYardage ? '<th scope="col">Yds</th>' : ''}<th scope="col">Strokes</th><th scope="col">To par</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><th scope="row">Played</th><td>${par}</td>${showYardage ? '<td></td>' : ''}<td>${strokes}</td><td>${relativeScore(strokes, par)}</td></tr></tfoot>
      </table></div>
      ${final && o.roundBest ? '<p data-round-best></p>' : ''}
      <div class="golf-dialog-actions">
        <button type="button" data-advance autofocus>${primary}</button>
        ${o.practice ? '<button type="button" data-exit>Exit practice</button>' : ''}
      </div>`);
    if (final && o.roundBest) this.dialog.querySelector('[data-round-best]').textContent = o.roundBest;
    this.dialog.querySelector('[data-advance]').onclick = () => {
      if (this.on !== o || o.phase !== 'results') return;
      this.dialog.close();
      if (final) this.quit(`Round over · ${this.total()}`);
      else if (o.practice) {
        o.card = [];
        o.played = [];
        this.beginHole(o.hole, true);
      } else this.beginHole(next, false);
    };
    if (o.practice) this.dialog.querySelector('[data-exit]').onclick = () => this.quit();
    this.dialog.oncancel = (event) => event.preventDefault();
  }

  frameLanding(pos, look) {
    const preview = this.landingPreview();
    if (this.framedPreview !== preview) {
      const [x, , z] = preview.carry;
      const bounds = new THREE.Box3().setFromPoints([preview.carry, ...preview.rollout, preview.end]
        .map(([px, py, pz]) => new THREE.Vector3(px, Math.max(py, turf(px, pz)), pz)));
      this.landingCenter = bounds.getCenter(new THREE.Vector3());
      this.landingRadius = Math.max(4, bounds.max.distanceTo(this.landingCenter) + 2);
      this.landingDirection = Math.hypot(x - preview.start[0], z - preview.start[2]) > 0.1
        ? Math.atan2(z - preview.start[2], x - preview.start[0]) : this.on.aim;
      this.framedPreview = preview;
    }
    const { fov, aspect } = this.cameraSystem.camera;
    const vertical = fov * Math.PI / 360;
    const halfAngle = Math.min(vertical, Math.atan(Math.tan(vertical) * aspect));
    const distance = this.landingRadius / Math.sin(halfAngle);
    const center = this.landingCenter, direction = this.landingDirection;
    const x = center.x - Math.cos(direction) * distance * 0.5;
    const z = center.z - Math.sin(direction) * distance * 0.5;
    pos.set(x, Math.max(center.y + distance * Math.sqrt(0.75), turf(x, z) + 3), z);
    look.copy(center);
  }

  // the camera: behind the ball down the line while the player lines up, then after the ball as it flies and rolls
  camera(dt, pos, look) {
    const o = this.on;
    if (!o) return false;
    const b = o.ball, club = CLUBS[o.club];
    if (this.landingCameraActive()) {
      this.frameLanding(pos, look);
      return 6;
    }
    if (o.phase === 'address' || o.phase === 'power' || o.phase === 'accuracy' || o.phase === 'spin' || o.phase === 'down' || (o.phase === 'rest' && o.again)) {
      const d = o.dist, aim = o.aim;
      const cx = Math.cos(aim), cz = Math.sin(aim), back = club.putt ? 4 + Math.min(d, 15) * 0.15 : 9, side = 0;
      const px = b.x - cx * back - cz * side, pz = b.z - cz * back + cx * side;
      pos.set(px, Math.max(turf(px, pz), b.y) + (club.putt ? 2.2 + Math.min(d, 15) * 0.12 : 4.5), pz);
      const ahead = club.putt ? Math.min(d * 0.5, 4) : 6, lx = b.x + cx * ahead, lz = b.z + cz * ahead;
      look.set(lx, Math.max(turf(lx, lz), b.y) + 0.4, lz);
      return 4;
    }
    // following: behind the ball the way it's going, higher the farther it is from where it was hit
    const sp = Math.hypot(b.vx, b.vz);
    if (sp > 0.5) { o.camDir = Math.atan2(b.vz, b.vx); }
    const d = o.camDir ?? o.aim, cx = Math.cos(d), cz = Math.sin(d);
    const back = club.putt ? 3.5 : 11, px = b.x - cx * back, pz = b.z - cz * back;
    pos.set(px, Math.max(turf(px, pz) + (club.putt ? 1.6 : 3.2), b.y + (club.putt ? 1.2 : 2)), pz);
    look.set(b.x + cx * 2, b.y, b.z + cz * 2);
    return o.phase === 'flight' ? (club.putt ? 3 : 2.4) * ((o.fast || o.fastKey) ? 4 : 1) : 1.6;
  }

  snapshot() {
    const o = this.on;
    if (!o) return null;
    // the holes by course and number, not by place in the list, which a change to the course data can reorder
    const holes = course().holes, h = holes[o.hole];
    return { course: h.course, ref: h.ref, playedRefs: o.played.map((i) => holes[i]?.ref), card: o.card,
      ball: o.phase === 'flight' ? { x: o.from.x, z: o.from.z } : { x: o.ball.x, z: o.ball.z },
      aim: o.aim, again: o.again, club: CLUBS[o.club].id, trajectory: o.trajectory, spin: o.spin, shape: o.shape, timedSpin: o.timedSpin, settings: o.settings,
      swings: o.swings - (o.phase === 'flight' ? 1 : 0),
      strokes: o.strokes - (o.phase === 'flight' ? 1 : 0), practice: o.practice, legacy: o.legacy,
      recording: o.recording, recordingComplete: o.recordingComplete, ghostScore: o.ghost?.score,
      roundBest: o.roundBest, pickedUp: o.pickedUp, unranked: o.unranked, completedHole: o.phase === 'holed' || o.phase === 'results' };
  }
  async restore(s) {
    if (!s) return;
    const previous = this.on;
    if (s.settings?.physics === 'rapier') {
      const physics = await prepareGolfPhysics();
      if (this.on !== previous || !this.dialog.isConnected) return;
      if (physics !== 'rapier') {
        this.showDialog('Saved round uses Rapier physics', `
          <p>Rapier is unavailable on this host. You can continue unranked with legacy physics and no ghost.</p>
          <button type="button" data-continue>Continue unranked</button>
          <button type="button" data-close>Cancel</button>`);
        this.dialog.querySelector('[data-close]').onclick = () => this.dialog.close();
        this.dialog.querySelector('[data-continue]').onclick = () => {
          this.dialog.close();
          this.restore({ ...s, settings: { ...s.settings, physics: 'legacy' }, unranked: true,
            ghostScore: undefined, recordingComplete: false });
        };
        return;
      }
    }
    const holes = course().holes;
    const at = (ref) => holes.findIndex((h) => h.course === s.course && h.ref === ref);
    const i = s.course !== undefined ? at(s.ref) : s.hole;
    if (!Number.isFinite(i) || !holes[i]) return;
    const replay = s.ghostScore === undefined ? null : this.replayFor(holes[i].course, settingsFor(holes[i].course, s.settings));
    releaseRapierShot(this.on);
    this.start(i, s.settings, !!s.practice, true, replay?.score === s.ghostScore ? replay : null);
    const o = this.on;
    o.unranked = !!s.unranked;
    o.roundBest = typeof s.roundBest === 'string' ? s.roundBest : undefined;
    o.recording = s.recording || {};
    o.recordingComplete = !!s.recordingComplete;
    o.strokes = s.strokes | 0;
    o.swings = s.swings ?? o.recording[this.holeNumber()]?.length ?? 0;
    o.legacy = s.legacy ?? !s.settings;
    // Old scorecards did not distinguish pickups from hole-outs.
    o.pickedUp = s.pickedUp ?? (!s.settings && Array.isArray(s.card) && s.card.some((entry) => entry.strokes >= entry.par + 6));
    o.card = Array.isArray(s.card) ? s.card : [];
    o.played = Array.isArray(s.playedRefs) ? s.playedRefs.map(at).filter((k) => k >= 0) : Array.isArray(s.played) ? s.played : [];
    if (Number.isFinite(s.ball?.x) && Number.isFinite(s.ball?.z)) { o.ball.x = s.ball.x; o.ball.z = s.ball.z; o.ball.y = turf(s.ball.x, s.ball.z) + BALL_R; }
    o.again = !!s.again;
    this.address();
    const clubId = Number.isInteger(s.club) ? SAVED_CLUBS[s.club] : s.club;
    const club = CLUBS.findIndex(entry => entry.id === clubId);
    if (this.clubAllowed(club)) this.selectClub(club);
    if (Object.hasOwn(ANGLE, s.trajectory)) o.trajectory = this.trajectory.value = s.trajectory;
    if (Object.hasOwn(SPIN, s.spin)) o.spin = s.spin;
    if (!o.putt) {
      o.shape = Number.isFinite(s.shape) ? clamp(s.shape, -1, 1) : 0;
      this.shape.value = o.shape;
      o.timedSpin = s.timedSpin === true;
    }
    if (Number.isFinite(s.aim)) o.aim = s.aim;
    o.planted = null;
    this.place();
    this.say();
    if (s.completedHole) {
      o.phase = 'holed';
      o.wait = 0;
      this.controls.hidden = this.meter.hidden = true;
      this.previewGroup.visible = false;
      this.words.textContent = `Hole ${this.holeNumber()} · ${o.strokes} · ${this.total()}${this.ghostScore()}`;
      this.showScorecard();
    }
    this.keep();
  }
}

hot(import.meta).accept();
