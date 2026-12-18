import * as THREE from 'three/webgpu';
import { smoothstep, uniform } from 'three/tsl';
import { stadiumGround } from './terrain.js';
import { STADIUM, FIELD_Y } from './stadium-shape.js';
import { PersonRig, PersonCrowd, PERSON_STYLE } from './pedestrians.js';
import { cityUniforms } from './tsl-materials.js';
import { cheer } from './fight-night-crowd.js';
import { FIGHTERS, showState } from './fight-night-timeline.js';

const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a + (b - a) * t;
const UP = new THREE.Vector3(0, 1, 0);
const rampHeight = (z) => 0.4 + 0.4 * ease((z + 4.9) / 0.5) + 0.405 * ease((z + 3.9) / 0.5);

function guard() {
  return { hip: [0, 0.91, 0], shoulder: [0, 1.43, 0.08],
    hands: [[0.22, 1.4, 0.3], [-0.22, 1.36, 0.34]],
    foot: [0.18, 0.07, 0], feet: [[0.18, 0.07, 0.16], [-0.18, 0.07, -0.18]], standing: false };
}
function walk(p, t) {
  const step = Math.sin(t * Math.PI * 3);
  p.feet = [[0.15, 0.07 + Math.max(0, step) * 0.13, step * 0.3],
    [-0.15, 0.07 + Math.max(0, -step) * 0.13, -step * 0.3]];
  p.hands = [[0.24, 0.88, -step * 0.22], [-0.24, 0.88, step * 0.22]];
  p.hip[1] += Math.abs(step) * 0.025;
}
// Three moves to start with: jab, cross and front kick. A held guard separates every strike.
function strike(p, move, amount) {
  if (move === 2) {
    p.feet[0] = [0.15, mix(0.07, 0.95, amount), mix(0.16, 0.77, amount)];
    p.shoulder[2] -= amount * 0.18;
  } else {
    const hand = move === 0 ? 0 : 1;
    p.hands[hand] = [(hand ? -1 : 1) * 0.12, 1.38, mix(0.3, 0.83, amount)];
    p.shoulder[2] += amount * 0.1;
  }
}

// While the player has the ring (fight-night-play.js) the exhibition stands down; it starts over from the first
// entrance once they leave.
let held = false;
function holdShow(on) { held = !!on; }

function buildFightNightShow(group) {
  const P = STADIUM.pitch, yaw = Math.PI / 2 - P.angle;
  const turf = stadiumGround() + FIELD_Y + 0.03;
  const frame = new THREE.Group();
  frame.position.set(P.cx, turf, P.cz); frame.rotation.y = yaw;
  group.add(frame); frame.updateMatrixWorld(true);
  const night = smoothstep(0.7, 1.45, cityUniforms.uInteriorGlow);
  const actors = [...FIGHTERS, { seed: 113, color: '#eeeeee' }].map((f, i) => {
    const root = new THREE.Object3D(); frame.add(root);
    const rig = new PersonRig({ seed: f.seed, female: f.female, girth: i < 2 ? 1.08 : 0.95, hair: 0.12 });
    rig.setStyle(PERSON_STYLE.CASUAL);
    const people = new PersonCrowd(1, { farDistance: Infinity, castShadow: false, outfit: f.color, backpack: false });
    for (const mesh of people.meshes) {
      mesh.name = i < 2 ? f.name : 'Fight Night referee';
      mesh.material.emissiveNode = mesh.material.colorNode.mul(night.mul(0.45));
      group.add(mesh);
    }
    const gloves = i < 2 ? [0, 1].map(() => {
      const glove = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 6),
        new THREE.MeshStandardNodeMaterial({ color: f.color, roughness: 0.7 }));
      group.add(glove); return glove;
    }) : [];
    return { root, rig, people, gloves };
  });

  // The card lives in the scene so rebuilding a city part cannot leave an HTML overlay behind.
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 256;
  const ctx = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // City-part disposal releases materials; release this part's canvas texture with its material.
  const card = new THREE.Sprite(new THREE.SpriteNodeMaterial({ map: texture, depthTest: false, transparent: true }));
  card.material.addEventListener('dispose', () => texture.dispose());
  card.position.set(0, 7, 0); card.scale.set(12, 3, 1); frame.add(card);
  let lastCaption = '';
  function caption(title, subtitle, color = '#ffcb05') {
    const key = title + subtitle;
    if (key === lastCaption) return;
    lastCaption = key;
    ctx.clearRect(0, 0, 1024, 256); ctx.fillStyle = '#07101eee'; ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = color; ctx.fillRect(0, 0, 1024, 8);
    ctx.textAlign = 'center'; ctx.font = 'bold 44px sans-serif'; ctx.fillText(title, 512, 110);
    ctx.fillStyle = '#ffffff'; ctx.font = '30px sans-serif'; ctx.fillText(subtitle, 512, 180);
    texture.needsUpdate = true;
  }

  // One moving cone and one instanced spark draw replace real lights and per-particle objects.
  const beamMat = new THREE.MeshBasicNodeMaterial({ color: '#bceeff', transparent: true,
    depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  beamMat.opacityNode = night.mul(0.08);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 1.3, 1, 12, 1, true), beamMat);
  frame.add(beam);
  const flash = uniform(0);
  const sparkMat = new THREE.MeshBasicNodeMaterial({ color: '#ffbd56', transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending });
  sparkMat.opacityNode = flash;
  const sparks = new THREE.InstancedMesh(new THREE.SphereGeometry(0.065, 4, 3), sparkMat, 64);
  sparks.frustumCulled = false; frame.add(sparks);
  const dummy = new THREE.Object3D(), from = new THREE.Vector3(), to = new THREE.Vector3();
  let start = null, previous = '';

  function update(elapsed, camera) {
    if (held) {
      start = null; previous = '';
      for (const actor of actors) { actor.people.begin(); actor.people.end(); for (const glove of actor.gloves) glove.visible = false; }
      frame.visible = false;
      return;
    }
    if (start === null) start = elapsed;
    const s = showState(elapsed - start), t = s.t;
    const entering = s.name === 'entranceA' || s.name === 'entranceB';
    const active = s.name === 'entranceB' ? 1 : 0;
    if (s.key !== previous) {
      previous = s.key;
      if (entering) cheer(0.85, 5);
      if (s.name === 'knockdown' || s.name === 'finish') cheer(1, 5);
      if (s.name === 'winner') cheer(1, 8);
    }
    const near = !camera || camera.position.distanceToSquared(frame.position) < 500 * 500;
    frame.visible = near;
    const poses = [guard(), guard(), guard()];
    const pos = [[-1.7, 1.205, 0], [1.7, 1.205, 0], [0, 1.205, 2.1]];
    const rot = [[0, Math.PI / 2, 0], [0, -Math.PI / 2, 0], [0, Math.PI, 0]];
    const visible = [true, s.name !== 'entranceA', true];
    let title = 'COPPER COMET  vs  BLUE SHIFT', subtitle = 'Exhibition · Fight Night at the Big House';
    if (entering) {
      const u = clamp(t / 24), z = mix(-47, -2.1, u);
      pos[active] = [0, rampHeight(z), z];
      // Bend under the lowest rope on the way in, then settle in the corner.
      walk(poses[active], t);
      if (z > -3.6 && z < -2.7) { poses[active].hip[1] = 0.3; poses[active].shoulder = [0, 0.65, 0.45]; }
      rot[active][1] = 0;
      if (t > 24) {
        const u = ease((t - 24) / 4);
        pos[active][0] = mix(0, active ? 1.7 : -1.7, u);
        pos[active][2] = mix(-2.1, 0, u); rot[active][1] = (active ? -1 : 1) * Math.PI / 2 * u;
      }
      title = FIGHTERS[active].name; subtitle = 'Entering the ring';
    }
    if (s.name === 'circle' || s.name === 'exchange' || s.name === 'rally') {
      const a = s.name === 'circle' ? Math.sin(t * Math.PI / 6) * 0.8 : Math.sin(t * Math.PI / 3) * 0.14;
      const r = s.name === 'circle' ? 1.7 : mix(s.name === 'rally' ? 1.65 : 1.7, 0.58, ease(t / 2));
      for (let i = 0; i < 2; i++) {
        const side = i ? 1 : -1;
        pos[i] = [side * Math.cos(a) * r, 1.205, side * Math.sin(a) * r];
        rot[i][1] = Math.atan2(-pos[i][0], -pos[i][2]);
      }
      if (s.name === 'circle') poses.forEach((p, i) => { if (i < 2) walk(p, t * 0.5); });
      else {
        const beat = Math.floor(t / 3), phase = (t % 3) / 3;
        const last = t > s.duration - 1;
        const hit = last ? ease((t - s.duration + 1) / 0.8) : Math.sin(clamp((phase - 0.25) / 0.35) * Math.PI);
        const attacker = last ? 0 : beat % 2;
        strike(poses[attacker], last ? 1 : beat % 3, hit);
        poses[1 - attacker].shoulder[2] -= hit * 0.2;
      }
    }
    const down = ['knockdown', 'count', 'recover', 'finish', 'finalCount', 'winner'].includes(s.name);
    if (down) {
      const fall = ['knockdown', 'finish'].includes(s.name) ? ease(t) : s.name === 'recover' ? 1 - ease(t / 3) : 1;
      const falling = s.name === 'knockdown' || s.name === 'finish';
      pos[0] = [falling ? mix(-0.58, -1.65, ease(t)) : -1.65, 1.205, 0];
      pos[1] = [0.58 + fall * 0.63, 1.205 + fall * 0.17, 0];
      if (falling) strike(poses[0], 1, 1 - ease(t));
      if (s.name === 'recover') pos[1][0] = mix(1.21, 1.65, ease(t / 3));
      rot[1][0] = -fall * Math.PI / 2;
      if (s.name === 'count' || s.name === 'finalCount') {
        title = `REFEREE COUNT · ${Math.min(Math.floor(t) + 1, s.name === 'count' ? 8 : 10)}`;
        subtitle = s.name === 'count' ? 'Blue Shift is trying to rise' : 'Copper Comet waits in the neutral corner';
        poses[2].hands[0] = [0.35, 1.2 + Math.sin(t * Math.PI * 2) * 0.35, 0.4];
      }
      if (s.name === 'winner') {
        title = 'WINNER · COPPER COMET'; subtitle = 'Mara Vale wins by count-out';
        poses[0].hands = [[0.3, 1.95, 0], [-0.3, 1.95, 0]];
        // The defeated fighter rises before leaving; no reset across the canvas.
        rot[1][0] *= 1 - ease(t / 5);
        pos[1][1] -= 0.17 * ease(t / 5);
      }
    }
    if (s.name === 'exit') {
      title = 'THANK YOU, ANN ARBOR'; subtitle = 'Next exhibition coming up';
      for (let i = 0; i < 2; i++) {
        const u = clamp((t - i * 2) / 24), z = mix(0, -47, u);
        pos[i] = [mix(i ? 1.21 : -1.65, i ? 0.35 : -0.35, ease(u * 12)), rampHeight(z), z];
        rot[i] = [0, Math.PI, 0]; walk(poses[i], t);
        if (z < -2.7 && z > -3.6) { poses[i].hip[1] = 0.3; poses[i].shoulder = [0, 0.65, 0.45]; }
      }
    }
    if (s.name === 'interval') { visible[0] = visible[1] = false; title = 'FIGHT NIGHT · LIVE'; subtitle = 'Next exhibition in a few seconds'; }
    caption(title, subtitle, entering ? FIGHTERS[active].color : undefined);
    actors.forEach((actor, i) => {
      actor.root.position.set(...pos[i]); actor.root.rotation.set(...rot[i]); actor.root.updateMatrixWorld(true);
      actor.people.begin();
      if (near && visible[i]) { actor.rig.perch(actor.root, poses[i]); actor.people.add(actor.rig); }
      actor.people.end();
      for (let hand = 0; hand < actor.gloves.length; hand++) {
        const glove = actor.gloves[hand]; glove.visible = near && visible[i];
        if (glove.visible) { actor.rig.handAt(hand, glove.position); glove.updateMatrixWorld(true); }
      }
    });
    beam.visible = entering;
    if (entering) {
      from.set(0, 10, -48); to.set(...pos[active]);
      beam.position.copy(from).add(to).multiplyScalar(0.5);
      beam.scale.y = from.distanceTo(to);
      beam.quaternion.setFromUnitVectors(UP, from.sub(to).normalize()); beam.updateMatrixWorld(true);
    }
    sparks.visible = entering && t < 3;
    if (sparks.visible) {
      flash.value = 1 - t / 3;
      for (let i = 0; i < 64; i++) {
        const age = (t + i * 0.017) % 0.9, angle = i * 2.399;
        dummy.position.set((i % 2 ? 2 : -2) + Math.cos(angle) * age, 0.4 + age * (6 + i % 4) - 4.9 * age * age, -46 + Math.sin(angle) * age);
        dummy.updateMatrix(); sparks.setMatrixAt(i, dummy.matrix);
      }
      sparks.instanceMatrix.needsUpdate = true;
    }
    frame.updateMatrixWorld(true);
  }
  return { update };
}
export { buildFightNightShow, holdShow, guard, walk, strike, rampHeight };
