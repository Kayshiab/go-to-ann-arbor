import * as THREE from 'three/webgpu';
import { groundHeight } from './terrain.js';

// Lamp: the player's pistol, on foot (DESIGN.md). Q draws it: the right arm comes up level ahead with it in the hand
// (PersonRig.aim), and puts it away. E fires straight ahead: a flash, a tracer, the bang, a kick up of the arm and
// gun. The first person in its line (within RANGE) is knocked down (traffic.js knockBy), everyone near runs from it
// (scatterPeds), and the police hear of it (wanted.js gunfire, assault). Who's hit is told to `onHit` listeners
// (rob-pedestrian.js: the cash they drop).

const RANGE = 30;
const SCATTER = 35; // everyone within this of a shot runs from it
const RECOIL = 0.5, RECOIL_BACK = 7; // the kick (rad) and how fast it settles (per s)

function makePistol() {
  const g = new THREE.Group();
  g.name = 'PlayerPistol';
  const metal = new THREE.MeshStandardNodeMaterial({ color: 0x24262a, roughness: 0.35, metalness: 0.8 });
  const polymer = new THREE.MeshStandardNodeMaterial({ color: 0x111113, roughness: 0.7 });
  const part = (w, h, d, mat, x, y, z, rx = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    m.frustumCulled = false;
    g.add(m);
  };
  // in the hand's frame: +z out along the barrel, the grip down through the palm
  part(0.034, 0.036, 0.2, metal, 0, 0.045, 0.06); // slide
  part(0.016, 0.016, 0.03, metal, 0, 0.04, 0.17); // muzzle
  part(0.03, 0.022, 0.15, polymer, 0, 0.018, 0.045); // frame
  part(0.03, 0.11, 0.045, polymer, 0, -0.035, -0.015, -0.28); // grip
  part(0.006, 0.03, 0.04, polymer, 0, -0.002, 0.035); // trigger guard
  g.scale.setScalar(1.2);
  g.visible = false;
  return g;
}

function makeTracer() {
  const glow = new THREE.MeshBasicNodeMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.85, depthWrite: false });
  const geo = new THREE.BoxGeometry(0.02, 0.02, 1);
  geo.translate(0, 0, 0.5);
  const line = new THREE.Mesh(geo, glow);
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), glow);
  const g = new THREE.Group();
  g.name = 'PistolTracer';
  g.add(line, flash);
  g.visible = false;
  g.frustumCulled = line.frustumCulled = flash.frustumCulled = false;
  return { g, line };
}

function createGun({ scene, cm, traffic, audio, notice }) {
  for (const name of ['PlayerPistol', 'PistolTracer']) { const old = scene.getObjectByName(name); if (old) scene.remove(old); }
  const pistol = makePistol(), tracer = makeTracer();
  scene.add(pistol, tracer.g);
  const hand = new THREE.Vector3();
  const hits = [];
  let out = false, aim = 0, kick = 0, tracerT = 0;

  const person = () => cm.entities.person;
  const onFoot = () => cm.activeMode === 'person' && !person().fallen && !person().chute;

  function toggle() {
    if (!onFoot()) return false;
    out = !out;
    notice(out ? 'Gun out · E to shoot' : 'Gun away', 1.2);
    return true;
  }
  function holster() { out = false; }

  function bang(at) {
    if (!audio?.ready || !audio.enabled || audio.context?.state !== 'running') return;
    const ctx = audio.context, t = ctx.currentTime, sr = ctx.sampleRate;
    const buf = ctx.createBuffer(1, Math.floor(sr * 0.35), sr), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sr * 0.045));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    const gain = ctx.createGain();
    gain.gain.value = 0.9;
    src.connect(lp).connect(gain).connect(audio.mix);
    src.start(t);
    audio.cue('thud', at, 0.5);
  }

  // fired: false when there's no gun out to fire (E is then the jobs', jobs.js)
  function fire() {
    if (!out || !onFoot()) return false;
    const p = person(), h = p.heading, fx = Math.sin(h), fz = Math.cos(h);
    const ox = p.position.x, oz = p.position.z;
    let target = null, along = RANGE;
    for (const q of traffic.peds) {
      if (!q.placed || q.ragdoll) continue;
      const dx = q.x - ox, dz = q.z - oz, a = dx * fx + dz * fz;
      if (a < 0.4 || a > along || Math.abs(dx * fz - dz * fx) > 0.6) continue;
      target = q; along = a;
    }
    p.rig.handAt(1, hand);
    const mx = hand.x + fx * 0.28, my = hand.y + 0.06, mz = hand.z + fz * 0.28;
    tracer.g.position.set(mx, my, mz);
    tracer.g.rotation.set(0, h, 0);
    tracer.line.scale.z = Math.max(0.5, along - 0.3);
    tracer.g.visible = true;
    tracer.g.updateMatrixWorld(true);
    tracerT = 0.06;
    kick = RECOIL;
    bang({ x: mx, y: my, z: mz });
    traffic.offence('gunfire');
    traffic.scatterPeds?.(ox, oz, SCATTER);
    if (target) {
      traffic.knockBy(target.x, groundHeight(target.x, target.z) + 1, target.z, 0.6, fx * 9, fz * 9);
      traffic.offence('assault');
      for (const fn of hits) fn(target);
    }
    return true;
  }

  function update(dt) {
    const p = person();
    if (out && !onFoot()) out = false;
    aim += ((out ? 1 : 0) - aim) * Math.min(1, dt * 12);
    kick = Math.max(0, kick - dt * RECOIL_BACK * Math.max(kick, 0.05));
    p.rig.aim = aim + kick * 0.5;
    pistol.visible = out && aim > 0.5;
    if (pistol.visible) {
      p.rig.handAt(1, hand);
      pistol.position.copy(hand);
      pistol.rotation.set(-kick, p.heading, 0, 'YXZ');
      pistol.updateMatrixWorld(true);
    }
    if (tracerT > 0 && (tracerT -= dt) <= 0) tracer.g.visible = false;
  }

  return { toggle, holster, fire, update, onHit: (fn) => hits.push(fn), get out() { return out; } };
}

export { createGun };
