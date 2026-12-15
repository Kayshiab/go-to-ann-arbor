import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { PERSON_BONES } from './pedestrians.js';

// The characters the player can be on foot (P switches). Each is the same skinned person, recolored through `costume`
// (read by the person material), with a few simple parts of its own hung on the skeleton. `fly`: Space rises, Q sinks.
// `run` (m/s) and `jump` (m/s off the ground) replace the human's. `fire`: Z held breathes it.
// `tongue`: Z shoots it out, to be pulled up to whatever building it sticks to (controllers.js shootTongue).
export const CHARACTERS = [
  { id: 'human', name: 'Human', help: 'No powers' },
  { id: 'angel', name: 'Angel', help: 'Hold Space to fly up, Q to come down, let go to glide', fly: true,
    colors: { coat: 0xf4f2ec, shirt: 0xe8c860, legs: 0xe9e6dd, shoe: 0xd9a925, sole: 0xf4e3a0, hair: 0xd8b25a } },
  { id: 'devil', name: 'Devil', help: 'Hold Z to breathe fire. Runs fast and jumps high', fire: true, run: 16, jump: 11,
    colors: { coat: 0x171314, shirt: 0x4a0d0a, legs: 0x1b1617, shoe: 0x0e0b0b, sole: 0x3a0c08, hair: 0x100808 },
    skin: 0xa51d12 },
  { id: 'frog', name: 'Frog', help: 'Face a building and press Z to grapple onto its roof', tongue: true, jump: 8,
    colors: { coat: 0x3f9a2c, shirt: 0x3f9a2c, legs: 0x378a26, shoe: 0x4cae36, sole: 0x2f7a20, hair: 0x3f9a2c },
    skin: 0x4cae36 }
];

const SAVED = 'go-to-ann-arbor.character';

export function createCostume() {
  // (skin has a switch of its own: not every costume changes it)
  const costume = { on: uniform(0), skinOn: uniform(0) };
  for (const part of ['coat', 'shirt', 'legs', 'shoe', 'sole', 'hair', 'skin']) costume[part] = uniform(new THREE.Color());
  return costume;
}

// One feather: a flat blade from the origin out along +x
function featherGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, 0.045);
  s.quadraticCurveTo(0.7, 0.075, 1, -0.01);
  s.quadraticCurveTo(0.65, -0.08, 0, -0.045);
  return new THREE.ShapeGeometry(s, 8);
}

// A wing reaching out along +x from its root: a long layer of feathers and a shorter one over it
function makeWing() {
  const wing = new THREE.Group();
  const geo = featherGeometry();
  const layers = [
    { count: 9, length: 0.95, z: 0, color: 0xf3f1ea },
    { count: 7, length: 0.6, z: -0.015, color: 0xffffff }
  ];
  for (const layer of layers) {
    const mat = new THREE.MeshStandardNodeMaterial({ color: layer.color, emissive: 0x0c0b09, roughness: 0.7, side: THREE.DoubleSide });
    for (let i = 0; i < layer.count; i++) {
      const t = i / (layer.count - 1);
      const feather = new THREE.Mesh(geo, mat);
      // from the long top feathers out to the side, round to the short ones hanging down by the root
      feather.rotation.z = 0.75 - t * 2.1;
      feather.scale.set(layer.length * (1 - t * 0.5), 1.5, 1);
      feather.position.set(0.02, 0.1 - t * 0.12, layer.z - i * 0.002);
      feather.castShadow = true;
      wing.add(feather);
    }
  }
  return wing;
}

// The angel's parts, each placed in the person's standing pose (metres, facing +z) and carried by its bone
function makeAngelParts() {
  const back = new THREE.Group();
  const wings = [1, -1].map((side) => {
    const root = new THREE.Group();
    root.position.set(side * 0.07, 1.34, -0.15);
    root.scale.x = side;
    root.add(makeWing());
    back.add(root);
    return root;
  });
  const head = new THREE.Group();
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.13, 0.018, 8, 32),
    new THREE.MeshBasicNodeMaterial({ color: 0xffd84a })
  );
  halo.rotation.x = Math.PI / 2;
  halo.position.set(0, 1.9, 0);
  head.add(halo);
  return { bones: [[PERSON_BONES.CHEST, back], [PERSON_BONES.HEAD, head]], wings, halo };
}

// A bat's wing reaching out along +x from its root, scalloped underneath
function makeBatWing() {
  const s = new THREE.Shape();
  s.moveTo(0, 0.04);
  s.lineTo(0.28, 0.27);
  s.lineTo(0.62, 0.2);
  s.quadraticCurveTo(0.47, 0.11, 0.49, -0.07);
  s.quadraticCurveTo(0.35, 0.03, 0.29, -0.15);
  s.quadraticCurveTo(0.18, -0.03, 0.08, -0.17);
  s.lineTo(0, -0.05);
  const mat = new THREE.MeshStandardNodeMaterial({ color: 0x3d0907, roughness: 0.6, side: THREE.DoubleSide });
  const wing = new THREE.Mesh(new THREE.ShapeGeometry(s, 8), mat);
  wing.castShadow = true;
  return wing;
}

// A horn: a cone bent outwards as it goes up
function hornGeometry(side) {
  const geo = new THREE.ConeGeometry(0.028, 0.13, 10, 6).translate(0, 0.065, 0);
  const at = geo.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const up = at.getY(i) / 0.13;
    at.setX(i, at.getX(i) + side * up * up * 0.05);
  }
  geo.computeVertexNormals();
  return geo;
}

function makeDevilParts() {
  const dark = new THREE.MeshStandardNodeMaterial({ color: 0x1c0d0a, roughness: 0.45 });
  const red = new THREE.MeshStandardNodeMaterial({ color: 0x8c150d, roughness: 0.6 });
  const head = new THREE.Group();
  const eyeGeo = new THREE.SphereGeometry(0.009, 8, 6);
  const eyeMat = new THREE.MeshBasicNodeMaterial({ color: 0xffd21e });
  for (const side of [1, -1]) {
    const horn = new THREE.Mesh(hornGeometry(side), dark);
    horn.position.set(side * 0.055, 1.725, 0.035);
    horn.castShadow = true;
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(side * 0.031, 1.627, 0.092);
    head.add(horn, eye);
  }
  const back = new THREE.Group();
  const wings = [1, -1].map((side) => {
    const root = new THREE.Group();
    root.position.set(side * 0.07, 1.32, -0.15);
    root.scale.x = side;
    root.add(makeBatWing());
    back.add(root);
    return root;
  });
  const hips = new THREE.Group();
  const tail = new THREE.Group();
  tail.position.set(0, 0.94, -0.1);
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.22, -0.2), new THREE.Vector3(0, -0.45, -0.34),
    new THREE.Vector3(0, -0.42, -0.56), new THREE.Vector3(0, -0.24, -0.64)
  ]);
  const cord = new THREE.Mesh(new THREE.TubeGeometry(path, 32, 0.022, 8), red);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.14, 4), red);
  tip.position.copy(path.getPoint(1));
  tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), path.getTangent(1));
  tip.scale.z = 0.35;
  cord.castShadow = tip.castShadow = true;
  tail.add(cord, tip);
  hips.add(tail);
  return { bones: [[PERSON_BONES.HEAD, head], [PERSON_BONES.CHEST, back], [PERSON_BONES.PELVIS, hips]], wings, tail };
}

function makeFrogParts() {
  const green = new THREE.MeshStandardNodeMaterial({ color: 0x4cae36, roughness: 0.55 });
  const pale = new THREE.MeshStandardNodeMaterial({ color: 0xd9e88a, roughness: 0.6 });
  const white = new THREE.MeshStandardNodeMaterial({ color: 0xf6f6e8, emissive: 0x222220, roughness: 0.3 });
  const black = new THREE.MeshBasicNodeMaterial({ color: 0x0a0a0a });
  const ball = new THREE.SphereGeometry(1, 16, 12);
  const part = (group, mat, x, y, z, sx, sy = sx, sz = sx) => {
    const mesh = new THREE.Mesh(ball, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  };
  const head = new THREE.Group();
  for (const side of [1, -1]) {
    part(head, green, side * 0.062, 1.755, 0.025, 0.058);
    part(head, white, side * 0.062, 1.77, 0.06, 0.037);
    part(head, black, side * 0.062, 1.772, 0.095, 0.014);
  }
  part(head, black, 0, 1.558, 0.088, 0.062, 0.006, 0.018); // the wide mouth
  const throat = part(head, pale, 0, 1.515, 0.055, 0.055, 0.035, 0.045);
  const chest = new THREE.Group();
  part(chest, pale, 0, 1.2, 0.07, 0.105, 0.2, 0.07); // belly
  return { bones: [[PERSON_BONES.HEAD, head], [PERSON_BONES.CHEST, chest]], throat };
}

// The frog's tongue: a pink cord from the mouth to a sticky blob at its tip
function makeTongue() {
  const pink = new THREE.MeshStandardNodeMaterial({ color: 0xe8597a, emissive: 0x3a0c16, roughness: 0.4 });
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 8).translate(0, 0.5, 0), pink);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), pink);
  const group = new THREE.Group();
  group.add(cord, tip);
  group.visible = false;
  return { group, cord, tip };
}

// The devil's breath: a stream of glowing puffs from the mouth, each growing, cooling from yellow to red and gone
const FLAME = { count: 180, life: 0.45, speed: 10, perSecond: 360 };
class Breath {
  constructor(scene) {
    const geo = new THREE.IcosahedronGeometry(0.065, 1);
    this.heat = [0xffe27a, 0xff8a14, 0xd42806].map((color) => {
      const mat = new THREE.MeshBasicNodeMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false });
      mat.blending = THREE.AdditiveBlending;
      return mat;
    });
    this.puffs = Array.from({ length: FLAME.count }, () => {
      const mesh = new THREE.Mesh(geo, this.heat[0]);
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, age: FLAME.life, velocity: new THREE.Vector3() };
    });
    this.nextPuff = 0;
    this.owed = 0;
  }

  // `mouth` and `heading` while it's being breathed, or null: what's already out flies on
  update(dt, mouth, heading, carried) {
    this.owed = mouth ? this.owed + dt * FLAME.perSecond : 0;
    for (; this.owed >= 1; this.owed--) {
      const puff = this.puffs[this.nextPuff = (this.nextPuff + 1) % FLAME.count];
      const aim = heading + (Math.random() - 0.5) * 0.35;
      // (as fast again as the one breathing it is going, so running doesn't catch it up)
      const speed = FLAME.speed * (0.75 + Math.random() * 0.4) + carried;
      puff.velocity.set(Math.sin(aim) * speed, (Math.random() - 0.5) * 1.8, Math.cos(aim) * speed);
      puff.mesh.position.copy(mouth).addScaledVector(puff.velocity, Math.random() * dt);
      puff.age = 0;
    }
    for (const puff of this.puffs) {
      puff.age += dt;
      const { mesh } = puff;
      mesh.visible = puff.age < FLAME.life;
      if (!mesh.visible) continue;
      const t = puff.age / FLAME.life;
      mesh.position.addScaledVector(puff.velocity, dt);
      mesh.position.y += t * dt * 2; // flames rise
      mesh.scale.setScalar(0.4 + t * 3 * (1 - t * 0.5));
      mesh.material = this.heat[t < 0.25 ? 0 : t < 0.65 ? 1 : 2];
      mesh.updateMatrixWorld(true);
    }
  }
}

// Sets `object` to where a bone of the rig is, as the shader skins it: bind point turned, scaled, then moved
function followBone(object, rig, bone) {
  const a = rig.pose, o = bone * 8;
  object.quaternion.set(a[o], a[o + 1], a[o + 2], a[o + 3]);
  object.position.set(a[o + 4], a[o + 5], a[o + 6]);
  object.scale.setScalar(a[o + 7]);
}

const _head = new THREE.Object3D();
const _along = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

export class PlayerCharacter {
  constructor(scene, costume) {
    this.costume = costume;
    this.parts = { angel: makeAngelParts(), devil: makeDevilParts(), frog: makeFrogParts() };
    this.tongue = makeTongue();
    scene.add(this.tongue.group);
    this.breath = new Breath(scene);
    this.mouth = new THREE.Vector3();
    this.breathing = false;
    for (const set of Object.values(this.parts)) {
      for (const [, group] of set.bones) {
        group.visible = false;
        scene.add(group);
      }
    }
    // the puff of smoke a change of character goes up in
    this.puff = new THREE.Group();
    const puffGeo = new THREE.SphereGeometry(0.22, 10, 8);
    this.puffMat = new THREE.MeshBasicNodeMaterial({ color: 0xf2f2f2, transparent: true, depthWrite: false });
    for (let i = 0; i < 12; i++) {
      const ball = new THREE.Mesh(puffGeo, this.puffMat);
      const angle = i * 2.4;
      ball.userData.out = new THREE.Vector3(Math.cos(angle) * 0.7, (i / 11) * 1.6 - 0.2, Math.sin(angle) * 0.7);
      this.puff.add(ball);
    }
    this.puff.visible = false;
    scene.add(this.puff);
    this.puffTime = 1;
    this.time = 0;
    this.spread = 0; // wings: 0 folded .. 1 out
    this.beat = 0;
    let saved = null;
    try { saved = localStorage.getItem(SAVED); } catch { /* storage blocked: start as the human */ }
    this.wear(CHARACTERS.find((c) => c.id === saved) || CHARACTERS[0]);
  }

  get canFly() { return !!this.current.fly; }

  wear(character) {
    this.current = character;
    this.costume.on.value = character.colors ? 1 : 0;
    this.costume.skinOn.value = character.skin ? 1 : 0;
    if (character.skin) this.costume.skin.value.setHex(character.skin);
    for (const [part, hex] of Object.entries(character.colors || {})) this.costume[part].value.setHex(hex);
  }

  // On to the next character, or the one named (`id`, from the Character menu), remembered for next time
  next(position, id = null) {
    const c = CHARACTERS.find((o) => o.id === id) || CHARACTERS[(CHARACTERS.indexOf(this.current) + 1) % CHARACTERS.length];
    this.wear(c);
    try { localStorage.setItem(SAVED, c.id); } catch { /* not remembered */ }
    this.puff.position.set(position.x, position.y + 0.3, position.z);
    this.puffTime = 0;
    return c;
  }

  // Each frame: the parts follow the person's pose, shown only while they're on foot (`onFoot`). `breathe`: the power
  // button is held, for the one who breathes fire.
  update(dt, person, onFoot, breathe = false) {
    this.time += dt;
    this.puffTime += dt;
    this.puff.visible = this.puffTime < 0.5;
    if (this.puff.visible) {
      const t = this.puffTime / 0.5;
      this.puffMat.opacity = 0.8 * (1 - t);
      for (const ball of this.puff.children) {
        ball.position.copy(ball.userData.out).multiplyScalar(0.3 + t * 0.7);
        ball.scale.setScalar(0.6 + t);
      }
    }
    for (const [id, set] of Object.entries(this.parts)) {
      const shown = onFoot && this.current.id === id;
      for (const [bone, group] of set.bones) {
        group.visible = shown;
        if (shown) followBone(group, person.rig, bone);
      }
    }
    if (onFoot && this.current.id === 'angel') this.moveWings(dt, person);
    if (onFoot && this.current.id === 'devil') this.moveTail(person);
    if (onFoot && this.current.id === 'frog') {
      const puffed = 1 + Math.max(0, Math.sin(this.time * 3)) * 0.35;
      this.parts.frog.throat.scale.set(0.055 * puffed, 0.035 * puffed, 0.045 * puffed);
    }
    if (!onFoot) person.grapple = null;
    this.drawTongue(person);
    this.breathing = !!(breathe && onFoot && this.current.fire && !person.fallen);
    if (this.breathing) this.findMouth(person);
    this.breath.update(dt, this.breathing ? this.mouth : null, person.heading, Math.max(0, person.speed));
    // (the city's scene doesn't update its objects' matrices itself)
    if (this.puff.visible) this.puff.updateMatrixWorld(true);
    for (const set of Object.values(this.parts)) {
      for (const [, group] of set.bones) if (group.visible) group.updateMatrixWorld(true);
    }
  }

  // The mouth, carried by the head as the shader carries it
  findMouth(person) {
    followBone(_head, person.rig, PERSON_BONES.HEAD);
    return this.mouth.set(0, 1.55, 0.14).multiplyScalar(_head.scale.x).applyQuaternion(_head.quaternion).add(_head.position);
  }

  drawTongue(person) {
    const { group, cord, tip } = this.tongue;
    group.visible = !!person.grapple;
    if (!group.visible) return;
    const mouth = this.findMouth(person);
    _along.subVectors(person.grapple.tip, mouth);
    const length = _along.length();
    cord.position.copy(mouth);
    cord.scale.set(1, Math.max(0.01, length), 1);
    cord.quaternion.setFromUnitVectors(_up, _along.normalize());
    tip.position.copy(person.grapple.tip);
    group.updateMatrixWorld(true);
  }

  moveTail(person) {
    const { wings, tail } = this.parts.devil;
    const walking = Math.min(1, Math.abs(person.speed) / 4);
    tail.rotation.y = Math.sin(this.time * (2 + walking * 6)) * (0.25 + walking * 0.2);
    wings.forEach((wing, i) => {
      const side = i ? -1 : 1;
      wing.rotation.set(0, side * (0.7 + Math.sin(this.time * 1.7) * 0.12), side * 0.15);
    });
  }

  moveWings(dt, person) {
    const { wings, halo } = this.parts.angel;
    const flying = !!person.flying;
    const rising = flying && person.verticalVel > 0.5;
    this.spread += ((flying ? 1 : 0) - this.spread) * Math.min(1, dt * 7);
    this.beat += dt * (rising ? 11 : 2.5);
    const flap = Math.sin(this.beat) * (rising ? 0.55 : flying ? 0.1 : 0.03);
    wings.forEach((wing, i) => {
      const side = i ? -1 : 1;
      // folded: swept back and hanging; spread: out to the side
      wing.rotation.set(0, side * (1.25 - 0.95 * this.spread), side * (-0.55 + 0.75 * this.spread + flap));
    });
    halo.position.y = 1.9 + Math.sin(this.time * 2.4) * 0.015;
  }
}
