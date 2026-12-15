import * as THREE from 'three/webgpu';
import { uv, vec3, float, smoothstep, uniform } from 'three/tsl';
import { groundHeight } from './terrain.js';
import { log, random } from '../lamp-game.js';

// Lamp: the UFO. At night, a player standing still on foot for 30 s hears a hum, then a saucer comes down and
// circles them. It follows them for 20 s whatever they do, beaming up the street props around them (knockdowns.js
// take/carry/release), then locks on, beams the player up out of anything they're in, and lets them out high over
// a random spot in town under a parachute, everything it took raining down around them once they've landed. It
// talks in alien computer gibberish with English captions. Nothing on it flashes or blinks: every light and the
// screen fade ease over a second or more.

const STILL_FOR = 30;
const COOLDOWN = 30;
const HUM_FOR = 3;
const CIRCLE_FOR = 5;
const FOLLOW_FOR = 20;
const LOCK_FOR = 3;
const BEAM_FOR = 4;
const FADE = 1.1;
const LIFT_EVERY = 3.2;
const LIFT_FOR = 2.6;
const MAX_LIFTS = 5;
const LIFT_REACH = 30;
const FOLLOW_ALT = 30;
const LOCK_ALT = 22;
const DROP_HEIGHT = 230;
const GREEN = new THREE.Color(0x6bff8e);

const LIFT_LINES = ['Sample collected.', 'Fascinating object. Taking it.', 'Adding to the collection.',
  'This one is coming with us.', 'Earth artifact acquired.'];

function buildSaucer() {
  const root = new THREE.Group();
  root.name = 'UFO';
  const hullMat = new THREE.MeshStandardNodeMaterial({ color: 0x9aa3ad, metalness: 0.85, roughness: 0.32 });
  const hull = new THREE.Mesh(new THREE.SphereGeometry(6, 40, 16), hullMat);
  hull.scale.set(1, 0.24, 1);
  root.add(hull);
  const skirtMat = new THREE.MeshStandardNodeMaterial({ color: 0x5c636b, metalness: 0.7, roughness: 0.45 });
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.6, 0.9, 32), skirtMat);
  skirt.position.y = -1.1;
  root.add(skirt);
  const domeMat = new THREE.MeshStandardNodeMaterial({ color: 0xa8f0ff, emissive: 0x2a8f7a, emissiveIntensity: 0.6,
    metalness: 0.1, roughness: 0.08, transparent: true, opacity: 0.78 });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2.5, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
  dome.position.y = 0.9;
  root.add(dome);
  // the rim lights glow steadily: no blinking, no chase
  const lightMat = new THREE.MeshBasicNodeMaterial({ color: GREEN });
  lightMat.toneMapped = false;
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.28, 10, 6), lightMat, 16);
  const mtx = new THREE.Matrix4();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    bulbs.setMatrixAt(i, mtx.makeTranslation(Math.cos(a) * 5.75, -0.15, Math.sin(a) * 5.75));
  }
  root.add(bulbs);
  const glowMat = new THREE.MeshBasicNodeMaterial({ color: GREEN, transparent: true, opacity: 0.55 });
  glowMat.toneMapped = false;
  const glow = new THREE.Mesh(new THREE.CircleGeometry(3, 32), glowMat);
  glow.rotation.x = Math.PI / 2;
  glow.position.y = -1.56;
  root.add(glow);
  root.traverse((o) => { o.frustumCulled = false; });
  return root;
}

function createUfo({ scene, cm, knockdowns, lighting, audio, view, busy, forceOnFoot, dropAt, placeName, onHold }) {
  for (const old of scene.children.filter((c) => c.name === 'UFO' || c.name === 'UFOBeam' || c.name === 'UFOPool')) scene.remove(old);
  document.getElementById('ufo-caption')?.remove();
  document.getElementById('ufo-fade')?.remove();

  const saucer = buildSaucer();
  saucer.visible = false;
  scene.add(saucer);

  const beamLevel = uniform(0);
  const beamMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  beamMat.blending = THREE.AdditiveBlending;
  beamMat.toneMapped = false;
  beamMat.colorNode = vec3(0.32, 1.0, 0.5).mul(float(0.035).add(uv().y.pow(2).mul(0.09))).mul(beamLevel);
  const beam = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 28, 1, true).translate(0, -0.5, 0), beamMat);
  beam.name = 'UFOBeam';
  beam.frustumCulled = false;
  beam.visible = false;
  scene.add(beam);

  const poolMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  poolMat.blending = THREE.AdditiveBlending;
  poolMat.toneMapped = false;
  const pr = uv().sub(0.5).length().mul(2);
  poolMat.colorNode = vec3(0.32, 1.0, 0.5).mul(float(0.22).mul(float(1).sub(smoothstep(0.55, 1.0, pr)))).mul(beamLevel);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), poolMat);
  pool.name = 'UFOPool';
  pool.frustumCulled = false;
  pool.visible = false;
  scene.add(pool);

  const spot = new THREE.SpotLight(GREEN, 0, 90, 0.5, 0.6, 1.4);
  spot.castShadow = false;
  saucer.add(spot);
  saucer.add(spot.target);
  spot.position.set(0, -1.6, 0);
  spot.target.position.set(0, -40, 0);

  const caption = document.createElement('div');
  caption.id = 'ufo-caption';
  caption.className = 'ufo-caption';
  caption.setAttribute('role', 'status');
  caption.setAttribute('aria-live', 'polite');
  document.body.appendChild(caption);
  const fade = document.createElement('div');
  fade.id = 'ufo-fade';
  fade.className = 'ufo-fade';
  document.body.appendChild(fade);
  let captionTimer = 0;

  const st = {
    phase: 'idle', t: 0, still: 0, cooldown: 0, lastX: NaN, lastZ: NaN,
    pos: new THREE.Vector3(), vel: new THREE.Vector3(), angle: 0, spinY: 0, beam: 0,
    nextLift: 0, lifting: null, taken: [], lifts: 0, dropped: false, landed: 0, lineAt: 0
  };
  const sound = createSound(audio);

  const player = () => cm.entities.person;
  const target = () => cm.getActiveEntity().position;
  const night = () => (lighting.uNightFactor?.value ?? 0) > 0.5;
  // the way the camera looks, flat: the saucer keeps out ahead of the player there, where the chase camera sees it
  const fwd = new THREE.Vector3();
  function ahead(dist) {
    const cam = view?.();
    if (cam) cam.getWorldDirection(fwd); else fwd.set(0, 0, 1);
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, 1);
    return fwd.normalize().multiplyScalar(dist);
  }

  function say(text, secs = 4) {
    caption.textContent = `[ALIEN] ${text}`;
    caption.classList.add('show');
    captionTimer = secs;
    sound.gibberish(text.length);
    log(`[ufo] "${text}"`);
  }

  function go(phase) {
    st.phase = phase;
    st.t = 0;
    log(`[ufo] ${phase}`);
  }

  function start() {
    if (st.phase !== 'idle') return false;
    const at = target();
    st.pos.set(at.x + 40, at.y + 260, at.z + 40);
    st.vel.set(0, 0, 0);
    st.angle = Math.atan2(40, 40);
    st.taken = [];
    st.lifts = 0;
    st.lifting = null;
    st.dropped = false;
    go('hum');
    sound.start();
    say('Specimen detected. Beginning survey.');
    return true;
  }

  // Where the saucer wants to be, and how fast it may get there (m/s)
  function steer(dt, gx, gy, gz, maxSpeed, ease) {
    const dx = gx - st.pos.x, dy = gy - st.pos.y, dz = gz - st.pos.z;
    const k = Math.min(1, dt * ease);
    st.vel.x += (dx * ease - st.vel.x) * k;
    st.vel.y += (dy * ease - st.vel.y) * k;
    st.vel.z += (dz * ease - st.vel.z) * k;
    const v = st.vel.length();
    if (v > maxSpeed) st.vel.multiplyScalar(maxSpeed / v);
    st.pos.addScaledVector(st.vel, dt);
  }

  function aimBeam(tx, ty, tz, width) {
    const top = new THREE.Vector3(st.pos.x, st.pos.y - 1.5, st.pos.z);
    const dir = new THREE.Vector3(tx - top.x, ty - top.y, tz - top.z);
    const len = Math.max(1, dir.length());
    beam.position.copy(top);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
    beam.scale.set(width, len, width);
    beam.updateMatrixWorld(true);
    pool.position.set(tx, groundHeight(tx, tz) + 0.08, tz);
    pool.scale.setScalar(width * 1.1);
    pool.updateMatrixWorld(true);
    spot.target.position.set(tx - st.pos.x, ty - st.pos.y, tz - st.pos.z);
  }

  function findProp() {
    const at = target();
    let best = null, bestD = Infinity;
    for (const c of cm.nearColliders(at.x, at.z, LIFT_REACH)) {
      if (!knockdowns.liftable(c)) continue;
      const it = c.knock, d = Math.hypot(it.x - at.x, it.z - at.z);
      if (d < 3 || d > LIFT_REACH) continue;
      const score = d + random() * 8;
      if (score < bestD) { bestD = score; best = c; }
    }
    return best;
  }

  function updateLift(dt) {
    const L = st.lifting;
    if (!L) {
      st.nextLift -= dt;
      if (st.nextLift <= 0 && st.lifts < MAX_LIFTS) {
        st.nextLift = LIFT_EVERY;
        const c = findProp();
        const item = c && knockdowns.take(c);
        if (item) {
          st.lifting = { item, t: 0, x: item.fly.x, y: item.fly.y, z: item.fly.z };
          st.lifts++;
          sound.lift();
        }
      }
      return false;
    }
    L.t += dt;
    const u = Math.min(1, L.t / LIFT_FOR), e = u * u * (3 - 2 * u);
    const x = L.x + (st.pos.x - L.x) * e, y = L.y + (st.pos.y - 1.5 - L.y) * e, z = L.z + (st.pos.z - L.z) * e;
    knockdowns.carry(L.item, x, y, z, dt * 1.6, u > 0.85 ? Math.max(0.001, 1 - (u - 0.85) / 0.15) : 1);
    aimBeam(L.x, groundHeight(L.x, L.z), L.z, 3.2);
    if (u >= 1) {
      st.taken.push(L.item);
      st.lifting = null;
      say(LIFT_LINES[(st.lifts - 1) % LIFT_LINES.length], 3);
    }
    return true;
  }

  function rainDown() {
    const p = player().position;
    const n = st.taken.length;
    st.taken.forEach((item, i) => {
      const a = (i / Math.max(1, n)) * Math.PI * 2 + random() * 0.8;
      const r = 8 + random() * 7;
      const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      knockdowns.release(item, x, groundHeight(x, z) + 32 + random() * 10, z, (random() - 0.5) * 2, -2, (random() - 0.5) * 2);
    });
    if (n) log(`[ufo] ${n} things rain down`);
    st.taken = [];
  }

  function hideAll() {
    saucer.visible = beam.visible = pool.visible = false;
    spot.intensity = 0;
    beamLevel.value = 0;
    st.beam = 0;
  }

  function update(dt) {
    if (captionTimer > 0 && (captionTimer -= dt) <= 0) caption.classList.remove('show');
    st.t += dt;
    const p = player();
    if (st.phase === 'idle') {
      if (st.cooldown > 0) { st.cooldown -= dt; st.still = 0; return; }
      const moved = Math.hypot(p.position.x - st.lastX, p.position.z - st.lastZ);
      st.lastX = p.position.x; st.lastZ = p.position.z;
      const ok = cm.activeMode === 'person' && night() && !p.chute && !p.fallen && !p.beamed && !busy();
      st.still = ok && !(moved > 0.02) && Math.abs(p.speed || 0) < 0.05 ? st.still + dt : 0;
      if (st.still >= STILL_FOR) { st.still = 0; start(); }
      return;
    }

    const at = target();
    const ground = groundHeight(at.x, at.z);
    let wantBeam = 0;
    st.spinY += dt * 0.9;

    if (st.phase === 'hum') {
      sound.level(st.t / HUM_FOR * 0.6);
      if (st.t >= HUM_FOR) { go('circling'); saucer.visible = true; }
    } else if (st.phase === 'circling') {
      const u = Math.min(1, st.t / CIRCLE_FOR);
      st.angle += dt * 0.9;
      const r = 30 - 12 * u, alt = 80 - 48 * u, f = ahead(20);
      steer(dt, at.x + f.x + Math.cos(st.angle) * r, Math.max(ground, at.y) + alt, at.z + f.z + Math.sin(st.angle) * r, 90, 1.6);
      sound.level(0.6 + 0.2 * u);
      if (st.t >= CIRCLE_FOR) { go('following'); st.nextLift = 1.2; }
    } else if (st.phase === 'following') {
      st.angle += dt * 0.5;
      const f = ahead(22);
      steer(dt, at.x + f.x + Math.cos(st.angle) * 6, Math.max(ground, at.y) + FOLLOW_ALT, at.z + f.z + Math.sin(st.angle) * 6, 70, 1.4);
      if (updateLift(dt)) wantBeam = 1;
      sound.level(0.8);
      if (st.t >= FOLLOW_FOR && !st.lifting) {
        go('lockon');
        if (cm.activeMode !== 'person') forceOnFoot();
        say('Primary specimen acquired.');
      }
    } else if (st.phase === 'lockon') {
      const f = ahead(7);
      steer(dt, at.x + f.x, Math.max(ground, at.y) + LOCK_ALT, at.z + f.z, 70, 2.2);
      wantBeam = 1;
      aimBeam(at.x, ground, at.z, 3.6);
      if (st.t >= LOCK_FOR) {
        if (cm.activeMode !== 'person') forceOnFoot();
        cm.beamHold();
        onHold?.(true);
        st.from = p.position.clone();
        st.lookAhead = null;
        go('beam');
        sound.lift();
        say('Please remain calm. Resistance is pointless.');
      }
    } else if (st.phase === 'beam') {
      const u = Math.min(1, st.t / BEAM_FOR), e = u * u * (3 - 2 * u);
      if (!st.lookAhead) st.lookAhead = ahead(7).clone();
      steer(dt, st.from.x + st.lookAhead.x, st.from.y + LOCK_ALT, st.from.z + st.lookAhead.z, 20, 2);
      p.position.set(st.from.x + (st.pos.x - st.from.x) * e, st.from.y + (st.pos.y - 2 - st.from.y) * e, st.from.z + (st.pos.z - st.from.z) * e);
      wantBeam = 1;
      aimBeam(st.from.x, groundHeight(st.from.x, st.from.z), st.from.z, 3.6);
      if (st.t >= BEAM_FOR) { go('inside'); fade.classList.add('show'); }
    } else if (st.phase === 'inside') {
      p.position.set(st.pos.x, st.pos.y, st.pos.z);
      if (st.t >= FADE + 0.3 && !st.dropped) {
        st.dropped = true;
        const spotAt = dropAt();
        const g = groundHeight(spotAt.x, spotAt.z);
        cm.beamDrop(spotAt.x, g + DROP_HEIGHT, spotAt.z);
        onHold?.(false);
        st.pos.set(spotAt.x + 30, g + DROP_HEIGHT + 40, spotAt.z + 20);
        st.vel.set(0, 0, 0);
        fade.classList.remove('show');
        say(`Specimen released over ${placeName(spotAt.x, spotAt.z)}.`, 5);
        go('drop');
      }
    } else if (st.phase === 'drop') {
      steer(dt, p.position.x + 30, p.position.y + 40, p.position.z + 20, 40, 1);
      const down = !p.chute && !p.beamed;
      if (down) st.landed += dt; else st.landed = 0;
      if (st.landed > 0.4 || st.t > 60) {
        rainDown();
        if (st.t <= 60) say('Returning your belongings. Thank you for your cooperation.');
        go('leave');
      }
    } else if (st.phase === 'leave') {
      st.vel.y += dt * 30;
      st.pos.addScaledVector(st.vel, dt);
      sound.level(Math.max(0, 0.8 - st.t * 0.25));
      if (st.t >= 5) {
        hideAll();
        sound.stop();
        st.cooldown = COOLDOWN;
        go('idle');
        return;
      }
    }

    // the beam eases on and off over about a second
    st.beam += (wantBeam - st.beam) * Math.min(1, dt * 1.6);
    beamLevel.value = st.beam;
    beam.visible = pool.visible = st.beam > 0.01;
    spot.intensity = st.beam * 900;
    saucer.position.set(st.pos.x, st.pos.y + Math.sin(st.spinY * 1.3) * 0.4, st.pos.z);
    saucer.rotation.set(0, st.spinY, 0);
    saucer.updateMatrixWorld(true);
  }

  function summon() {
    if (st.phase !== 'idle') return false;
    st.cooldown = 0;
    return start();
  }

  function reset() {
    hideAll();
    sound.stop();
    caption.classList.remove('show');
    fade.classList.remove('show');
    for (const item of st.taken) knockdowns.release(item, item.fly.ox, item.fly.oy + 1, item.fly.oz, 0, 0, 0);
    st.taken = [];
    if (st.lifting) knockdowns.release(st.lifting.item, st.lifting.x, st.lifting.y, st.lifting.z, 0, 0, 0);
    st.lifting = null;
    if (player().beamed) {
      const p = player().position;
      cm.beamDrop(p.x, Math.max(p.y, groundHeight(p.x, p.z) + 1), p.z);
    }
    onHold?.(false);
    st.phase = 'idle';
    st.cooldown = 0;
  }

  return {
    update, summon, reset,
    get phase() { return st.phase; },
    get holdsPlayer() { return st.phase === 'lockon' || st.phase === 'beam' || st.phase === 'inside'; },
    get stillFor() { return st.still; }
  };
}

// Alien sounds, synthesized: a low wobbling hum, a rising tone as the beam lifts, and computer gibberish (random
// blips and warbles) for each captioned line. Played through the city's audio mix, so its volume and mute apply.
function createSound(getAudio) {
  let ctx = null, out = null, hum = null;
  const ready = () => {
    const a = getAudio?.();
    if (!a?.context || !(a.mix || a.master)) return false;
    if (ctx !== a.context) { ctx = a.context; out = a.mix || a.master; hum = null; }
    return ctx.state === 'running';
  };

  function start() {
    if (!ready() || hum) return;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    const oscs = [55, 57.5, 110.4].map((f, i) => {
      const o = ctx.createOscillator();
      o.type = i === 2 ? 'sine' : 'sawtooth';
      o.frequency.value = f;
      o.connect(filter);
      o.start();
      return o;
    });
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = 0.7;
    depth.gain.value = 18;
    lfo.connect(depth).connect(oscs[0].frequency);
    lfo.start();
    filter.connect(gain).connect(out);
    hum = { gain, oscs: [...oscs, lfo] };
  }

  function level(v) {
    if (!hum || !ready()) return;
    hum.gain.gain.setTargetAtTime(Math.max(0, Math.min(1, v)) * 0.22, ctx.currentTime, 0.3);
  }

  function stop() {
    if (!hum) return;
    const h = hum;
    hum = null;
    if (ctx) {
      h.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
      for (const o of h.oscs) o.stop(ctx.currentTime + 1.5);
    }
  }

  function lift() {
    if (!ready()) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(900, t + 2.4);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.08, t + 0.4);
    g.gain.linearRampToValueAtTime(0, t + 2.6);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 2.7);
  }

  function gibberish(chars) {
    if (!ready()) return;
    let t = ctx.currentTime + 0.05;
    const n = Math.min(26, 6 + Math.round(chars / 3));
    const band = ctx.createBiquadFilter(), g = ctx.createGain();
    band.type = 'bandpass';
    band.frequency.value = 1400;
    band.Q.value = 1.2;
    g.gain.value = 0.11;
    band.connect(g).connect(out);
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(), e = ctx.createGain();
      const len = 0.04 + random() * 0.07, f = 500 + random() * 1600;
      o.type = random() < 0.5 ? 'square' : 'triangle';
      o.frequency.setValueAtTime(f, t);
      if (random() < 0.35) o.frequency.exponentialRampToValueAtTime(f * (0.5 + random()), t + len);
      e.gain.setValueAtTime(0, t);
      e.gain.linearRampToValueAtTime(1, t + 0.008);
      e.gain.setValueAtTime(1, t + len - 0.01);
      e.gain.linearRampToValueAtTime(0, t + len);
      o.connect(e).connect(band);
      o.start(t);
      o.stop(t + len + 0.02);
      t += len + (random() < 0.2 ? 0.09 : 0.015);
    }
  }

  return { start, level, stop, lift, gibberish };
}

export { createUfo };
