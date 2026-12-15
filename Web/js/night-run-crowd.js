// Kerrytown Night Run's people: the starter on the line and the crowd along the course, on the game's own skinned
// people (pedestrians.js: PersonRig plants their feet, shifts their weight, turns them on the spot, hops and dives;
// PersonCrowd draws them all in one instanced draw per level of detail). What they do is planned in
// night-run-crowd-plan.js (no three.js there, so it's tested on its own); this puts it on the rigs and draws it.
// - THE STARTER: a woman in the event's amber-and-black jacket, jeans and boots, on Kingsley's centre line a few
//   metres past the line, facing the grid with a checkered flag in each hand: easy on her feet while they line up, the
//   right flag high at 3, both at 2, pumping at 1, then GO, a sweep of both flags down the road; side-on, she waves
//   the field through between the lanes and cheers them off, walks to the north curb once they've gone, watches and
//   applauds, and waves the winner in. A car coming at her and she dives clear (never struck, never solid).
// - THE CROWD: about 120 people in groups on the sidewalks by the start and finish, along N Fifth past the market and
//   round the outside of the Depot corner. Their weight shifts, their heads follow the nearest car, they clap, punch
//   the air, wave, point, hop, more the nearer and faster the cars go by (`onCheer(intensity, x, z)` for the sound).
//   Some hold up a phone with its light on; red road flares burn at the crowd's edges, smoke rising off them.
// Draws: the crowd (one per level of detail), the starter, her flags, the phones and flare sticks, the glows, the
// smoke. The scene's world matrices aren't kept up by three.js here (main.js): everything is drawn from identity
// transforms and its instance matrices or vertices written by hand.
import * as THREE from 'three/webgpu';
import { Fn, attribute, color, mix, step, smoothstep, abs, max, instancedBufferAttribute } from 'three/tsl';
import { PersonCrowd, PersonRig, PERSON_BONES as BONE, PERSON_STYLE, PEDESTRIAN_DIVE_DURATION } from './pedestrians.js';
import { GEO } from './city-geodata.js';
import { blockAt } from './city-config.js';
import {
  CROWD_MAX, planSpectators, StarterBrain, spectatorPose, makePose, cheerTarget, stepCheer, phaseBias, nearestCar,
  lookAngles, CAR_LOOK_HEIGHT, smooth, wrap
} from './night-run-crowd-plan.js';
const dist = (dx, dz) => Math.sqrt(dx * dx + dz * dz); // (Math.hypot allocates in V8's hot loops)

// (pedestrians.js's skeleton: the arm's lengths and its bind-pose tilt, the arm bones by side, left first)
const UPPER_ARM = 0.3, FOREARM = 0.255, ARM_BIND_ABDUCTION = 0.14, SIDES = [1, -1];
const UPPER = [BONE.UPPER_ARM_L, BONE.UPPER_ARM_R], FORE = [BONE.FOREARM_L, BONE.FOREARM_R];
const SIDEWALK_Y = 0.22; // a sidewalk over the road (city-config.js TOWN_BOUNDS.sidewalkHeight)
const FAR = 150; // m: nobody drawn or moved further from the camera than this
const SMOKE_MAX = 160, FLARE_SMOKE_EVERY = 0.24, SMOKE_LIFE = 3.4;
const WIND = [0.35, 0.12]; // m/s the smoke drifts
const AMBER = '#ffb21e', BLACK = '#0d0d0f';

const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0), NO_TURN = new THREE.Quaternion();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _qf = new THREE.Quaternion();
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _pc = new THREE.Vector3(), _sh = new THREE.Vector3();
const _tg = new THREE.Vector3(), _pole = new THREE.Vector3(), _fwd = new THREE.Vector3(), _hand = new THREE.Vector3();
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _col = new THREE.Color();
const _ang = [0, 0], _near = { d: 0 };
const ease = (dt, tau) => 1 - Math.exp(-dt / tau);
const clampAbs = (x, m) => (x < -m ? -m : x > m ? m : x);
const onSidewalk = (x, z) => { const b = blockAt(x, z); return !!b && !(b.park > 0.6 && !b.median); };

// --- the pictures --------------------------------------------------------------------------------------------------
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// the flag: amber and black checks, 6 x 4 (a black square's middle, at u 0.25, v 0.875, is the stick's colour)
const flagTexture = () => canvasTexture(192, 128, (g) => {
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? BLACK : AMBER; g.fillRect(i * 32, j * 32, 32, 32); }
});
const STICK_UV = [0.25, 0.875];
const glowTexture = () => canvasTexture(64, 64, (g, w, h) => {
  const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.2, 'rgba(255,255,255,0.7)'); r.addColorStop(0.55, 'rgba(255,255,255,0.14)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, h);
});
// a soft, lumpy puff
const smokeTexture = () => canvasTexture(64, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  for (const [x, y, r, a] of [[32, 34, 26, 0.5], [24, 28, 16, 0.35], [40, 26, 15, 0.35], [34, 42, 14, 0.3]]) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }
});

// The starter's clothes over the crowd's shader (its colours come from each person's seed): an amber jacket, black
// over the shoulders, down the zip and at the cuffs, a reflective band round chest and sleeves; jeans; black boots
function dressStarter(mat) {
  const base = mat.colorNode;
  mat.colorNode = Fn(() => {
    const b = base.toVar();
    const skin = attribute('skin', 'vec4'), pos = attribute('position', 'vec3'), extra = attribute('extra', 'vec3');
    const part = skin.w, y = pos.y;
    const is = (id) => step(abs(part.sub(id)), 0.25);
    const amber = color(0xffb21e), black = color(0x131315), denim = color(0x2c4566), silver = color(0xc4c7cc);
    const jacket = mix(mix(amber, black, max(smoothstep(1.305, 1.325, y), step(abs(pos.x), 0.007).mul(step(0.0, pos.z)))), silver, step(abs(y.sub(1.07)), 0.016));
    const torso = mix(mix(denim, jacket, step(0.93, y)), b, step(1.485, y));
    const along = extra.z; // 0 at the shoulder, 1 at the wrist
    const sleeve = mix(mix(amber, black, max(step(along, 0.22), step(0.9, along))), silver, step(abs(along.sub(0.55)), 0.028));
    const legs = mix(denim, black, step(y, 0.3));
    const boots = mix(color(0x1b1816), color(0x0a0a0a), step(y, 0.022));
    let c = mix(b, torso, is(0));
    c = mix(c, legs, is(1));
    c = mix(c, boots, is(2));
    c = mix(c, sleeve, is(3));
    return mix(c, black, is(8));
  })();
}

// --- posing over the rig's own body ---------------------------------------------------------------------------------
// After the rig's update (its feet, legs, pelvis, chest, standing weight and breathing): the chest leant/turned, the head
// turned and nodded, and both arms reaching (two-bone IK, pedestrians.js limb) for the pose's hands, given in the
// person's own frame (x left, y up from the ground at `gy`, z ahead) for someone 1.75 m tall. `armW` < 1 eases the
// hands towards where the rig's own pose had them (a dive's).
function poseUpper(rig, pose, gy, turn, nod, armW = 1) {
  if (armW < 0.02) return;
  const a = rig.pose, s = rig.s, o = BONE.CHEST * 8;
  _qc.set(a[o], a[o + 1], a[o + 2], a[o + 3]);
  _pc.copy(rig.bind[BONE.CHEST]).applyQuaternion(_qc).multiplyScalar(a[o + 7]).add(_v.set(a[o + 4], a[o + 5], a[o + 6]));
  const lean = (pose.lean || 0) * armW, twist = (pose.twist || 0) * armW;
  if (lean || twist) {
    _qc.premultiply(_q.setFromAxisAngle(AY, twist)).multiply(_q2.setFromAxisAngle(AX, lean));
    rig.writeBone(BONE.CHEST, _qc, _pc);
  }
  _q.setFromAxisAngle(AY, rig.yaw + turn).multiply(_q2.setFromAxisAngle(AX, nod));
  if (armW < 1) { const oh = BONE.HEAD * 8; _q.copy(_qf.set(a[oh], a[oh + 1], a[oh + 2], a[oh + 3]).slerp(_q, armW)); }
  rig.writeBone(BONE.HEAD, _q, rig.jointFrom(BONE.CHEST, BONE.HEAD, _qc, _pc, _v));
  const sy = Math.sin(rig.yaw), cy = Math.cos(rig.yaw);
  const lift = rig.pelvisY - rig.standingHeight(gy); // hops and crouches carry the hands with them
  _fwd.set(sy, 0, cy);
  _q2.setFromAxisAngle(AY, rig.yaw);
  for (let i = 0; i < 2; i++) {
    const side = SIDES[i], h = pose.hands[i], lx = h[0] * s, lz = h[2] * s;
    _tg.set(rig.x + cy * lx + sy * lz, gy + lift + h[1] * s, rig.z - sy * lx + cy * lz);
    if (armW < 1) _tg.lerpVectors(rig.handAt(i, _hand), _tg, armW);
    rig.jointFrom(BONE.CHEST, UPPER[i], _qc, _pc, _sh);
    const out = pose.out[i] || 0;
    _pole.set(side * (0.6 + out), -1 + 0.6 * Math.min(1, out), -0.4).applyQuaternion(_q2);
    rig.limb(UPPER[i], FORE[i], _sh, _tg, UPPER_ARM * s, (FOREARM + 0.07) * s, _pole, _fwd, side * ARM_BIND_ABDUCTION);
  }
}

// --- the flags: a short stick in each of her hands, a checkered cloth on its top that streams and flutters -----------
const FLAG_C = 6, FLAG_R = 2, FLAG_W = 0.46, FLAG_H = 0.3, STICK = 0.58;
const CLOTH_V = (FLAG_C + 1) * (FLAG_R + 1), FLAG_V = CLOTH_V + 8;
function flagGeometry() {
  const pos = new Float32Array(FLAG_V * 2 * 3), uv = new Float32Array(FLAG_V * 2 * 2), idx = [];
  for (let f = 0; f < 2; f++) {
    const b = f * FLAG_V;
    for (let r = 0; r <= FLAG_R; r++) for (let c = 0; c <= FLAG_C; c++) {
      const k = b + r * (FLAG_C + 1) + c;
      uv[k * 2] = c / FLAG_C; uv[k * 2 + 1] = 1 - r / FLAG_R;
      if (r < FLAG_R && c < FLAG_C) { const a = k, n = k + FLAG_C + 1; idx.push(a, n, a + 1, a + 1, n, n + 1); }
    }
    for (let k = 0; k < 8; k++) { uv[(b + CLOTH_V + k) * 2] = STICK_UV[0]; uv[(b + CLOTH_V + k) * 2 + 1] = STICK_UV[1]; }
    const s = b + CLOTH_V;
    idx.push(s, s + 1, s + 2, s + 2, s + 1, s + 3, s + 4, s + 5, s + 6, s + 6, s + 5, s + 7);
  }
  const g = new THREE.BufferGeometry();
  const pa = new THREE.BufferAttribute(pos, 3);
  pa.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', pa);
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  return g;
}
const _st = new THREE.Vector3(), _fly = new THREE.Vector3(), _nr = new THREE.Vector3(), _tip = new THREE.Vector3(), _bot = new THREE.Vector3();
const _hv = new THREE.Vector3(), _w = new THREE.Vector3();

export class RaceCrowd {
  /**
   * @param {object} o - scene; ground(x, z): the road's height (cm.getGroundHeight(x, z, 'car')); optional
   *   footGround(x, z): where feet stand (up on a sidewalk; else the road's height, raised on the town's blocks); seed
   */
  constructor({ scene, ground, footGround = null, seed = 7 }) {
    this.scene = scene;
    this.ground = ground || (() => 0);
    this.footGround = footGround || ((x, z) => this.ground(x, z) + (onSidewalk(x, z) ? SIDEWALK_Y : 0));
    this.seed = seed;
    this.onCheer = null; // (intensity 0..1, x, z): a group of the crowd cheering, for the sound
    this.group = new THREE.Group();
    this.group.name = 'NightRunCrowd';
    this.group.visible = false;
    this.group.matrixAutoUpdate = false;
    scene.add(this.group);
    this.t = 0; this.frame = 0; this.phase = 'idle'; this.phaseT = 0; this.count = 0;
    this.people = []; this.groups = []; this.flares = [];
    this.stats = { updated: 0, drawn: 0 };
    const add = (m, name) => { m.name = name; m.matrixAutoUpdate = false; m.frustumCulled = false; this.group.add(m); return m; };

    // the crowd, and the starter apart (her own clothes)
    this.crowd = new PersonCrowd(CROWD_MAX, { farDistance: 34 });
    this.crowd.meshes.forEach((m) => add(m, `NightRunCrowd ${m.name}`));
    this.starterCrowd = new PersonCrowd(1, { farDistance: Infinity });
    dressStarter(this.starterCrowd.meshes[0].material);
    this.starterCrowd.meshes.forEach((m) => add(m, 'NightRunStarter'));
    this.starter = new PersonRig({ seed: 4242, scale: 0.97, female: true, girth: 0.96, hair: 0.85, armSwing: 1.05 });
    this.starter.setStyle(PERSON_STYLE.CASUAL);
    this.st = { turn: 0, nod: 0, prev: [new THREE.Vector3(), new THREE.Vector3()], vel: [new THREE.Vector3(), new THREE.Vector3()], seen: false };
    this.starterGround = (o, x, z) => this.footGround(x, z);
    this.personGround = (p) => p.gy;

    // her flags
    this.tex = { flag: flagTexture(), glow: glowTexture(), smoke: smokeTexture() };
    this.flagGeo = flagGeometry();
    this.flagMat = new THREE.MeshBasicNodeMaterial({ map: this.tex.flag, side: THREE.DoubleSide, color: 0xdedede });
    this.flags = add(new THREE.Mesh(this.flagGeo, this.flagMat), 'NightRunFlags');
    this.flags.castShadow = this.flags.receiveShadow = false;

    // phones and flare sticks (boxes, by colour), the glows (phone lights, flares: additive), the flares' smoke
    this.boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.planeGeo = new THREE.PlaneGeometry(1, 1);
    this.solidMat = new THREE.MeshBasicNodeMaterial({ color: 0xffffff });
    this.glowMat = new THREE.MeshBasicNodeMaterial({ map: this.tex.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.smokeFade = new THREE.InstancedBufferAttribute(new Float32Array(SMOKE_MAX), 1);
    this.smokeFade.setUsage(THREE.DynamicDrawUsage);
    this.smokeMat = new THREE.MeshBasicNodeMaterial({ map: this.tex.smoke, transparent: true, depthWrite: false });
    this.smokeMat.opacityNode = instancedBufferAttribute(this.smokeFade); // (times the puff's own alpha)
    const inst = (geo, mat, n, name) => {
      const m = add(new THREE.InstancedMesh(geo, mat, n), name);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < n; i++) { m.setMatrixAt(i, ZERO); m.setColorAt(i, _col.setRGB(1, 1, 1)); }
      m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      m.castShadow = m.receiveShadow = false;
      return m;
    };
    this.solids = inst(this.boxGeo, this.solidMat, 48, 'NightRunPhones');
    this.glows = inst(this.planeGeo, this.glowMat, 48, 'NightRunGlows');
    this.smoke = inst(this.planeGeo, this.smokeMat, SMOKE_MAX, 'NightRunSmoke');
    this.smoke.renderOrder = 2;
    this.puffs = Array.from({ length: SMOKE_MAX }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0, spin: 0, size: 0, live: false, was: false }));
    this.nextPuff = 0;
    this.pose = makePose();
    this.sPose = makePose();
    this.group.updateMatrixWorld(true);
  }

  // Everyone out for `course` (night-run-course.js), and the caller's own `spots` ([{ x, z, count?, heading? }])
  build(course, spots = []) {
    this.clear();
    this.course = course;
    const lights = [];
    const L = GEO.streetlights || [];
    for (let i = 0; i + 1 < L.length; i += 4) lights.push([L[i], L[i + 1], 0.8]);
    const near = lights.filter(([x, z]) => {
      for (let k = 0; k < course.lap.length; k += 2) if (Math.abs(course.lap[k] - x) < 160 && Math.abs(course.lap[k + 1] - z) < 160) return true;
      return false;
    });
    const plan = planSpectators(course, { roads: GEO.roads, onSidewalk, avoid: near, spots, seed: this.seed });
    const f = course.finish;
    this.people = plan.people.map((p) => {
      const rig = new PersonRig({ seed: p.seed, scale: p.scale, female: p.female, girth: p.girth, hair: p.hair, armSwing: 1, stride: 1 });
      rig.setStyle(p.style);
      return {
        plan: p, rig, x: p.x, z: p.z, face: p.face, gy: this.footGround(p.x, p.z), e: 0, turn: 0, nod: 0, bodyOff: 0,
        acc: 0, posed: false, phone: -1, dFinish: dist(p.x - f.x, p.z - f.z), group: p.group
      };
    });
    this.groups = plan.groups.map((g) => ({ x: g.x, z: g.z, members: g.members, level: 0, last: 0, cool: 0 }));
    // the phones: a box and a light each (the flares' sticks and glows after them)
    let n = 0;
    for (const p of this.people) if (p.plan.phone >= 0 && n < 36) p.phone = n++;
    this.phoneCount = n;
    this.flares = plan.flares.map((fl, i) => ({ ...fl, y: this.footGround(fl.x, fl.z), slot: n + i, smokeAt: i * 0.05 }));
    for (const fl of this.flares) {
      if (fl.slot >= 48) continue;
      _q.setFromAxisAngle(AY, fl.yaw).multiply(_q2.setFromAxisAngle(AX, Math.PI / 2 - 0.12));
      this.solids.setMatrixAt(fl.slot, _m.compose(_p.set(fl.x, fl.y + 0.03, fl.z), _q, _s.set(0.035, 0.24, 0.035)));
      this.solids.setColorAt(fl.slot, _col.setRGB(1, 0.16, 0.08));
    }
    for (let i = 0; i < 48; i++) if (i < n) this.solids.setColorAt(i, _col.setRGB(0.07, 0.07, 0.08));
    this.solids.count = this.glows.count = Math.min(48, n + this.flares.length);
    this.solids.instanceMatrix.needsUpdate = this.solids.instanceColor.needsUpdate = true;
    for (const pf of this.puffs) { pf.live = false; pf.was = true; }
    this.brain = new StarterBrain(course, { diveDuration: PEDESTRIAN_DIVE_DURATION });
    this.brain.setPhase(this.phase, { count: this.count });
    this.starter.placed = false;
    this.st.seen = false;
    this.group.updateMatrixWorld(true);
  }

  clear() {
    this.people = []; this.groups = []; this.flares = [];
    for (let i = 0; i < 48; i++) { this.solids.setMatrixAt(i, ZERO); this.glows.setMatrixAt(i, ZERO); }
    this.solids.instanceMatrix.needsUpdate = this.glows.instanceMatrix.needsUpdate = true;
  }

  // The race's step: 'idle' | 'reveal' | 'countdown' (info.count 3, 2, 1) | 'go' | 'running' | 'finished'
  setPhase(phase, info = {}) {
    const count = phase === 'countdown' ? (info.count ?? 3) : 0;
    if (phase === this.phase && count === this.count) return;
    this.phase = phase; this.count = count; this.phaseT = 0;
    this.brain?.setPhase(phase, info);
    const f = this.course?.finish;
    if (f && (phase === 'go' || phase === 'finished')) {
      this.onCheer?.(phase === 'go' ? 1 : 0.95, f.x, f.z);
      // (the crowd's own groups by the line are in that roar: they don't cheer again until they swell beyond it)
      for (const g of this.groups) if (dist(g.x - f.x, g.z - f.z) < 90) { g.last = 1; g.cool = 3; }
    }
  }

  show(on) { this.group.visible = !!on; }

  /**
   * Each frame: `cars` [{ x, z, speed, heading }] (the player's and the rivals'), `camera` (for who's near, and to turn
   * the glows and smoke to face it)
   */
  update(dt, cars = [], camera = null) {
    if (!this.group.visible || !this.brain) return;
    dt = Math.min(Math.max(dt, 0), 0.1);
    this.t += dt; this.phaseT += dt; this.frame++;
    const e = camera?.matrixWorld?.elements;
    const cx = e ? e[12] : 0, cz = e ? e[14] : 0;
    let fx = e ? -e[8] : 0, fz = e ? -e[10] : 1; // the way it looks, flat
    const fl = dist(fx, fz) || 1; fx /= fl; fz /= fl;
    const camQ = camera?.quaternion || NO_TURN;
    this.updateStarter(dt, cars, cx, cz);
    this.updateCrowd(dt, cars, cx, cz, fx, fz);
    this.updateLights(dt, camQ, cx, cz);
    this.updateCheers(dt);
  }

  updateStarter(dt, cars, cx, cz) {
    const b = this.brain.step(dt, cars), rig = this.starter, st = this.st;
    const far = dist(b.x - cx, b.z - cz) > FAR;
    if (far && st.seen) { this.starterCrowd.begin(); this.starterCrowd.end(); this.hideFlags(); return; }
    rig.update(dt, b.x, b.z, b.heading, this.starterGround, null, 0, true, b.diveTime);
    const gy = this.footGround(rig.x, rig.z);
    // where she looks: a car, else straight ahead
    const c = b.look >= 0 ? cars[b.look] : null;
    if (c) lookAngles(rig.x, rig.z, rig.yaw, c.x, c.z, this.ground(c.x, c.z) + CAR_LOOK_HEIGHT, gy + 1.58 * rig.s, _ang);
    else { _ang[0] = 0; _ang[1] = 0.05; }
    st.turn += (_ang[0] - st.turn) * ease(dt, 0.12);
    st.nod += (_ang[1] - st.nod) * ease(dt, 0.15);
    // walking: her arms swing with the stride
    const P = this.sPose, B = b.pose;
    for (let i = 0; i < 2; i++) { P.hands[i][0] = B.hands[i][0]; P.hands[i][1] = B.hands[i][1]; P.hands[i][2] = B.hands[i][2]; P.out[i] = B.out[i]; }
    P.lean = B.lean; P.flag = B.flag;
    if (b.key === 'walk' && rig.gait > 0.05) {
      const sw = 0.16 * rig.thighSplit * rig.gait;
      P.hands[0][2] -= sw; P.hands[1][2] += sw;
    }
    P.twist = clampAbs(st.turn * 0.3, 0.35);
    poseUpper(rig, P, gy, st.turn * 0.75, st.nod, b.armWeight);
    this.starterCrowd.begin();
    this.starterCrowd.add(rig, 0);
    this.starterCrowd.end();
    this.updateFlags(dt, rig, P.flag);
    st.seen = true;
  }

  hideFlags() {
    const a = this.flagGeo.attributes.position;
    a.array.fill(0);
    a.needsUpdate = true;
  }

  updateFlags(dt, rig, energy0) {
    const a = this.flagGeo.attributes.position, arr = a.array, s = rig.s, st = this.st, t = this.t;
    const sy = Math.sin(rig.yaw), cy = Math.cos(rig.yaw);
    for (let f = 0; f < 2; f++) {
      rig.handAt(f, _hand);
      // how fast the hand goes (for the cloth to trail it)
      _hv.subVectors(_hand, st.prev[f]).divideScalar(Math.max(dt, 1e-3));
      if (_hv.lengthSq() > 400) _hv.set(0, 0, 0); // (a jump: placed, or the first frame)
      st.vel[f].lerp(_hv, ease(dt, 0.06));
      st.prev[f].copy(_hand);
      // the stick: on from the fist, the way the forearm points and forward of it
      const o = FORE[f] * 8, pa = rig.pose;
      _qf.set(pa[o], pa[o + 1], pa[o + 2], pa[o + 3]);
      _st.set(0, -0.8, 0).applyQuaternion(_qf).add(_v.set(0, 0, 0.6).applyQuaternion(_qf)).normalize();
      _tip.copy(_hand).addScaledVector(_st, STICK * s);
      _bot.copy(_hand).addScaledVector(_st, -0.07 * s);
      // the cloth streams away from the way the hand moves, behind her in the breeze, hanging when it's still
      const speed = st.vel[f].length(), energy = Math.min(1, speed / 3 + energy0 * 0.45 + 0.1);
      _w.copy(st.vel[f]).multiplyScalar(-0.5).add(_v.set(-sy * 0.5 + 0.25, 0, -cy * 0.5 + 0.1));
      _w.y -= 1.4 * (1 - energy);
      _fly.copy(_w).addScaledVector(_st, -_w.dot(_st));
      if (_fly.lengthSq() < 1e-4) _fly.set(cy, 0, -sy).addScaledVector(_st, -_st.dot(_v.set(cy, 0, -sy)));
      _fly.normalize();
      _nr.crossVectors(_st, _fly).normalize();
      const amp = 0.025 + 0.05 * energy, w = 6 + 9 * energy, base = f * FLAG_V;
      for (let r = 0; r <= FLAG_R; r++) {
        const v = r / FLAG_R;
        for (let c = 0; c <= FLAG_C; c++) {
          const u = c / FLAG_C, k = (base + r * (FLAG_C + 1) + c) * 3;
          const wave = amp * Math.pow(u, 1.2) * Math.sin(9 * u - w * t + v * 0.7 + f * 1.7);
          const sag = 0.06 * u * u * (1 - energy);
          const ax = _tip.x - _st.x * (0.02 + v * FLAG_H) * s, ay = _tip.y - _st.y * (0.02 + v * FLAG_H) * s, az = _tip.z - _st.z * (0.02 + v * FLAG_H) * s;
          arr[k] = ax + (_fly.x * u * FLAG_W + _nr.x * wave) * s;
          arr[k + 1] = ay + (_fly.y * u * FLAG_W + _nr.y * wave - sag) * s;
          arr[k + 2] = az + (_fly.z * u * FLAG_W + _nr.z * wave) * s;
        }
      }
      // the stick: two thin strips crossed along it
      const sb = (base + CLOTH_V) * 3, wd = 0.011 * s;
      for (let q = 0; q < 2; q++) {
        const d = q ? _nr : _fly;
        for (let e = 0; e < 2; e++) {
          const end = e ? _tip : _bot;
          for (let sgn = 0; sgn < 2; sgn++) {
            const k = sb + (q * 4 + e * 2 + sgn) * 3, m = sgn ? wd : -wd;
            arr[k] = end.x + d.x * m; arr[k + 1] = end.y + d.y * m; arr[k + 2] = end.z + d.z * m;
          }
        }
      }
    }
    a.needsUpdate = true;
  }

  updateCrowd(dt, cars, cx, cz, fx, fz) {
    const people = this.people;
    let updated = 0, drawn = 0, fresh = 0;
    this.crowd.begin();
    for (let i = 0; i < people.length; i++) {
      const p = people[i], dx = p.x - cx, dz = p.z - cz, d = dist(dx, dz);
      p.acc += dt;
      // how excited (everyone, seen or not): the cars going by, and the race itself
      p.e = stepCheer(p.e, Math.max(cheerTarget(p.x, p.z, cars), phaseBias(this.phase, this.phaseT, p.dFinish, this.count)), dt);
      // too far, or well behind the camera: not drawn, not moved (caught up when next seen)
      if (d > FAR || (d > 14 && (dx * fx + dz * fz) / d < -0.3)) { if (p.phone >= 0 && p.shown) this.hidePhone(p); p.shown = false; continue; }
      // (the nearest every frame, the rest every few; the first time, a few each frame, never all at once)
      const every = d < 12 ? 1 : d < 30 ? 2 : d < 60 ? 3 : d < 100 ? 4 : 6;
      if (!p.posed) { if (fresh >= 16) continue; fresh++; }
      if (!p.posed || (this.frame + i) % every === 0) { this.updatePerson(p, Math.min(p.acc, 0.1), cars); p.acc = 0; updated++; }
      this.crowd.add(p.rig, d);
      p.shown = true;
      drawn++;
    }
    this.crowd.end();
    this.stats.updated = updated; this.stats.drawn = drawn;
  }

  updatePerson(p, dt, cars) {
    const rig = p.rig, P = this.pose, plan = p.plan;
    // what they look at: the nearest car, else up the road where the cars come from, glancing about
    const ci = nearestCar(p.x, p.z, cars, 160, _near);
    let tx, tz, ty;
    if (ci >= 0) { tx = cars[ci].x; tz = cars[ci].z; ty = p.gy - SIDEWALK_Y + CAR_LOOK_HEIGHT; }
    else {
      const gl = Math.sin(this.t * 0.31 + plan.seed) * 6 + Math.sin(this.t * 0.13 + plan.seed * 0.7) * 4;
      tx = plan.watchX + gl * Math.cos(p.face); tz = plan.watchZ - gl * Math.sin(p.face); ty = p.gy + 1;
    }
    // the body comes round after a head that's turned well away for a while
    const want = wrap(Math.atan2(tx - p.x, tz - p.z) - p.face);
    p.bodyOff += ((Math.abs(want) > 0.6 ? clampAbs(want * 0.55, 0.8) : 0) - p.bodyOff) * ease(dt, 1.3);
    lookAngles(p.x, p.z, rig.yaw, tx, tz, ty, p.gy + 1.6 * rig.s, _ang);
    p.turn += (_ang[0] - p.turn) * ease(dt, 0.13);
    p.nod += (_ang[1] - p.nod) * ease(dt, 0.16);
    spectatorPose(plan, this.t, p.e, p.turn, P);
    P.twist = clampAbs(p.turn * 0.3, 0.3);
    rig.update(dt, p.x, p.z, wrap(p.face + p.bodyOff), this.personGround, p, P.hop, true);
    poseUpper(rig, P, p.gy, p.turn * 0.75, p.nod, 1);
    p.posed = true;
    if (p.phone >= 0) this.placePhone(p);
  }

  // a phone in their hand, its light on, held up the way they look
  placePhone(p) {
    const rig = p.rig, h = rig.handAt(p.plan.phone, _hand);
    const yaw = rig.yaw + p.turn * 0.8;
    _q.setFromAxisAngle(AY, yaw).multiply(_q2.setFromAxisAngle(AX, -0.15 + p.nod * 0.5));
    _p.copy(h).addScaledVector(AY, 0.05 * rig.s);
    this.solids.setMatrixAt(p.phone, _m.compose(_p, _q, _s.set(0.07, 0.14, 0.012)));
    this.solids.instanceMatrix.needsUpdate = true;
    p.lightX = _p.x + Math.sin(yaw) * 0.03; p.lightY = _p.y + 0.05; p.lightZ = _p.z + Math.cos(yaw) * 0.03;
  }
  hidePhone(p) {
    this.solids.setMatrixAt(p.phone, ZERO);
    this.glows.setMatrixAt(p.phone, ZERO);
    this.solids.instanceMatrix.needsUpdate = this.glows.instanceMatrix.needsUpdate = true;
  }

  // the glows face the camera; the flares flicker and smoke
  updateLights(dt, camQ, cx, cz) {
    const t = this.t, glows = this.glows;
    for (const p of this.people) {
      if (p.phone < 0 || !p.shown || !p.posed) continue;
      const k = 0.3 * (0.96 + 0.04 * Math.sin(t * 9 + p.phone));
      glows.setMatrixAt(p.phone, _m.compose(_p.set(p.lightX, p.lightY, p.lightZ), camQ, _s.set(k, k, k)));
      glows.setColorAt(p.phone, _col.setRGB(0.85, 0.92, 1));
    }
    for (const fl of this.flares) {
      if (fl.slot >= 48) continue;
      const far = dist(fl.x - cx, fl.z - cz) > FAR;
      const n = 0.5 * Math.sin(t * 23 + fl.seed) + 0.3 * Math.sin(t * 37.7 + fl.seed * 2) + 0.2 * Math.sin(t * 7.3 + fl.seed);
      const k = 0.8 + 0.2 * n;
      glows.setMatrixAt(fl.slot, far ? ZERO : _m.compose(_p.set(fl.x, fl.y + 0.12, fl.z), camQ, _s.setScalar(1.1 * k)));
      glows.setColorAt(fl.slot, _col.setRGB(1.4 * k, 0.28 * k, 0.12 * k));
      // smoke off it
      fl.smokeAt -= dt;
      if (!far && fl.smokeAt <= 0) { fl.smokeAt += FLARE_SMOKE_EVERY; this.puff(fl); }
    }
    glows.instanceMatrix.needsUpdate = true;
    glows.instanceColor.needsUpdate = true;
    // the smoke: rising, drifting, spreading and thinning out
    const sm = this.smoke, fade = this.smokeFade.array;
    let any = false;
    for (let i = 0; i < SMOKE_MAX; i++) {
      const pf = this.puffs[i];
      if (!pf.live) { if (pf.was) { sm.setMatrixAt(i, ZERO); fade[i] = 0; pf.was = false; any = true; } continue; }
      pf.age += dt;
      if (pf.age >= pf.life) { pf.live = false; pf.was = true; continue; }
      const u = pf.age / pf.life;
      pf.vy *= 1 - 0.25 * dt;
      pf.x += (pf.vx + WIND[0] * u) * dt; pf.y += pf.vy * dt; pf.z += (pf.vz + WIND[1] * u) * dt;
      const size = pf.size * (0.35 + 1.3 * Math.sqrt(u));
      _q.copy(camQ).multiply(_q2.setFromAxisAngle(AZ, pf.spin + pf.age * 0.4));
      sm.setMatrixAt(i, _m.compose(_p.set(pf.x, pf.y, pf.z), _q, _s.set(size, size, size)));
      const red = 1 - smooth(0, 0.35, u);
      sm.setColorAt(i, _col.setRGB(0.22 + 0.55 * red, 0.2 + 0.08 * red, 0.22 + 0.05 * red));
      fade[i] = 0.5 * smooth(0, 0.08, u) * (1 - smooth(0.35, 1, u));
      pf.was = true; any = true;
    }
    if (any) { sm.instanceMatrix.needsUpdate = true; sm.instanceColor.needsUpdate = true; this.smokeFade.needsUpdate = true; }
  }

  puff(fl) {
    const pf = this.puffs[this.nextPuff];
    this.nextPuff = (this.nextPuff + 1) % SMOKE_MAX;
    const r = Math.sin(this.t * 91.7 + fl.seed * 13.1), r2 = Math.sin(this.t * 53.3 + fl.seed * 7.7);
    Object.assign(pf, { x: fl.x, y: fl.y + 0.15, z: fl.z, vx: r * 0.12, vy: 0.55 + 0.15 * r2, vz: r2 * 0.12, age: 0, life: SMOKE_LIFE * (0.85 + 0.15 * r), spin: r * 3, size: 0.55 + 0.15 * r2, live: true });
  }

  // a group's cheer, for the sound: once as it swells (a car coming by), again only if it swells further or stays
  // loud a good while; the whole race's own (GO, the finish) from setPhase
  updateCheers(dt) {
    for (const g of this.groups) {
      g.level = 0;
      for (const i of g.members) if (this.people[i].e > g.level) g.level = this.people[i].e;
      g.cool -= dt;
      g.last = Math.max(0, g.last - dt * 0.12);
      if (g.level > 0.45 && g.cool <= 0 && (g.level > g.last + 0.2 || (g.level > 0.8 && g.cool < -2.5))) {
        this.onCheer?.(Math.min(1, g.level), g.x, g.z);
        g.cool = 2; g.last = g.level;
      }
    }
  }

  // one of each shader, made only to compile (main.js compileLater, detached: they're thrown away after)
  toPrepare() {
    const out = [];
    for (const m of [...this.crowd.meshes, ...this.starterCrowd.meshes]) {
      const c = new THREE.Mesh(m.geometry.clone(), m.material);
      c.castShadow = m.castShadow; c.receiveShadow = m.receiveShadow;
      out.push(c);
    }
    out.push(new THREE.Mesh(this.flagGeo.clone(), this.flagMat));
    for (const [geo, mat] of [[this.boxGeo, this.solidMat], [this.planeGeo, this.glowMat], [this.planeGeo, this.smokeMat]]) {
      const m = new THREE.InstancedMesh(geo.clone(), mat, 1);
      m.setColorAt(0, _col.setRGB(1, 1, 1));
      out.push(m);
    }
    return out;
  }

  dispose() {
    this.clear();
    this.group.removeFromParent();
    for (const m of [...this.crowd.meshes, ...this.starterCrowd.meshes]) { m.geometry.dispose(); m.material.dispose(); }
    for (const m of [this.solids, this.glows, this.smoke]) m.dispose();
    this.flagGeo.dispose(); this.boxGeo.dispose(); this.planeGeo.dispose();
    for (const m of [this.flagMat, this.solidMat, this.glowMat, this.smokeMat]) m.dispose();
    for (const t of Object.values(this.tex)) t.dispose();
    this.brain = null;
  }
}
