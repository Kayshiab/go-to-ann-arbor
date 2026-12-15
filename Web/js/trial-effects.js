import * as THREE from 'three/webgpu';
import { PERSON_BONES } from './pedestrians.js';

export function buildTrialEffects(scene) {
  const root = new THREE.Group();
  root.name = 'DiagTrialEffects';
  scene.add(root);
  const kits = new Map();
  const projectiles = new Map();
  const smoke = new Set();
  const materials = new Set();
  const geometries = new Set();

  function matte(color) {
    const material = new THREE.MeshStandardNodeMaterial({ color, roughness: 0.82 });
    materials.add(material);
    return material;
  }

  function glow(color) {
    const material = new THREE.MeshBasicNodeMaterial({ color, toneMapped: false, side: THREE.DoubleSide });
    materials.add(material);
    return material;
  }

  const canvas = matte(0x253d68), trim = matte(0x9b643a), gold = glow(0xffca59);
  const cloth = matte(0x1d2332), violet = matte(0x655486), stone = matte(0xa69b8b);
  const steel = glow(0xb5d8ef);
  const warningColors = { throw: gold, fireball: glow(0xff9240), heavy: glow(0xff6845), leap: glow(0xd39eff),
    bow: glow(0x5ce6d5), starFan: glow(0x84b8ff) };

  function mesh(geometry, material, x = 0, y = 0, z = 0) {
    geometries.add(geometry);
    const part = new THREE.Mesh(geometry, material);
    part.position.set(x, y, z);
    return part;
  }

  // Props share geometry and materials across all fighters and throws.
  const bag = new THREE.Group();
  bag.add(mesh(new THREE.BoxGeometry(0.34, 0.43, 0.20, 2, 2, 1), canvas));
  bag.add(mesh(new THREE.BoxGeometry(0.27, 0.16, 0.045), trim, 0, -0.09, 0.116));
  bag.add(mesh(new THREE.BoxGeometry(0.055, 0.05, 0.014), gold, 0.065, 0.055, 0.106));
  bag.add(mesh(new THREE.TorusGeometry(0.065, 0.013, 5, 12, Math.PI), cloth, 0, 0.215, 0));

  const mask = new THREE.Group();
  const faceCover = mesh(new THREE.SphereGeometry(1, 12, 8), cloth, 0, 0.105, 0.038);
  faceCover.scale.set(0.105, 0.073, 0.102);
  mask.add(faceCover);
  const band = mesh(new THREE.SphereGeometry(1, 12, 8), violet, 0, 0.204, 0);
  band.scale.set(0.112, 0.03, 0.104);
  mask.add(band);
  const sword = new THREE.Group();
  sword.add(mesh(new THREE.BoxGeometry(0.053, 0.89, 0.024), steel, 0, 0.46, 0));
  sword.add(mesh(new THREE.BoxGeometry(0.137, 0.024, 0.057), violet));
  sword.add(mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.13, 7), cloth, 0, -0.065, 0));

  const karambit = new THREE.Group();
  const hook = new THREE.Shape();
  hook.moveTo(-0.02, 0);
  hook.quadraticCurveTo(0.17, 0.08, 0.075, 0.28);
  hook.quadraticCurveTo(0.09, 0.11, -0.043, 0.075);
  hook.closePath();
  karambit.add(mesh(new THREE.ShapeGeometry(hook), steel));
  karambit.add(mesh(new THREE.BoxGeometry(0.048, 0.13, 0.032), violet, 0, -0.058, 0));
  const staff = new THREE.Group();
  staff.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.0, 8), trim, 0, 0.43, 0));
  for (const y of [-0.54, 1.4]) {
    staff.add(mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.085, 8), violet, 0, y, 0));
  }

  // The bow faces +Z. Its two string segments are fitted to the draw hand each frame.
  const bow = new THREE.Group();
  const bowTip = new THREE.Vector3(0, 0.58, -0.18);
  const limbPath = new THREE.Shape();
  limbPath.moveTo(-0.031, -0.04);
  limbPath.bezierCurveTo(-0.045, 0.24, -0.31, 0.44, bowTip.z, bowTip.y);
  limbPath.bezierCurveTo(-0.22, 0.45, 0.01, 0.28, 0.03, -0.04);
  limbPath.closePath();
  const limbGeometry = new THREE.ExtrudeGeometry(limbPath, { depth: 0.035, bevelEnabled: false, curveSegments: 12 });
  for (const side of [-1, 1]) {
    const limb = mesh(limbGeometry, trim, -0.0175);
    limb.rotation.y = -Math.PI / 2;
    limb.scale.y = side;
    bow.add(limb, mesh(new THREE.SphereGeometry(0.026, 8, 6), gold, 0, bowTip.y * side, bowTip.z));
  }
  bow.add(mesh(new THREE.CylinderGeometry(0.042, 0.039, 0.22, 8), cloth));
  const gripRing = new THREE.TorusGeometry(0.044, 0.009, 6, 12);
  gripRing.rotateX(Math.PI / 2);
  for (const y of [-0.11, 0.11]) bow.add(mesh(gripRing, gold, 0, y));
  const stringGeometry = new THREE.CylinderGeometry(0.006, 0.006, 1, 6);
  const bowStrings = [mesh(stringGeometry, steel), mesh(stringGeometry, steel)];
  bow.add(...bowStrings);
  const arrow = new THREE.Group();
  const shaft = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.8, 6), trim);
  shaft.rotation.x = Math.PI / 2;
  arrow.add(shaft);
  const tip = mesh(new THREE.ConeGeometry(0.04, 0.14, 5), steel, 0, 0, 0.46);
  tip.rotation.x = Math.PI / 2;
  arrow.add(tip);
  const feather = new THREE.Shape();
  feather.moveTo(0, -0.41);
  feather.lineTo(0.056, -0.36);
  feather.lineTo(0.045, -0.27);
  feather.lineTo(0, -0.21);
  feather.closePath();
  const vaneGeometry = new THREE.ShapeGeometry(feather);
  vaneGeometry.rotateX(Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    const vane = mesh(vaneGeometry, warningColors.bow);
    vane.rotation.z = i * Math.PI * 2 / 3;
    arrow.add(vane);
  }

  const wristband = mesh(new THREE.CylinderGeometry(0.057, 0.061, 0.08, 10), gold);
  const stoneProp = mesh(new THREE.DodecahedronGeometry(0.13), stone);
  const smokeProp = mesh(new THREE.IcosahedronGeometry(0.125, 0), violet);
  const starShape = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4, radius = i % 2 === 0 ? 0.155 : 0.052;
    const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius;
    if (i === 0) starShape.moveTo(x, y);
    else starShape.lineTo(x, y);
  }
  starShape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.023, 0, Math.PI * 2, true);
  starShape.holes.push(hole);
  const starProp = new THREE.Group();
  starProp.add(mesh(new THREE.ExtrudeGeometry(starShape, { depth: 0.013, bevelEnabled: false, curveSegments: 8 }), steel));
  starProp.add(mesh(new THREE.TorusGeometry(0.031, 0.007, 5, 12), warningColors.starFan));
  const fan = new THREE.Group();
  for (const side of [-1, 0, 1]) {
    const star = starProp.clone();
    star.position.set(side * 0.075, -Math.abs(side) * 0.056, Math.abs(side) * 0.025);
    star.rotation.z = side * 0.43;
    star.scale.setScalar(0.65);
    fan.add(star);
  }
  const wizardHat = new THREE.Group();
  wizardHat.add(mesh(new THREE.CylinderGeometry(0.24, 0.23, 0.028, 16), cloth, 0.25));
  const hatCrown = mesh(new THREE.ConeGeometry(0.145, 0.33, 12), violet, 0.41);
  hatCrown.rotation.z = 0.19;
  wizardHat.add(hatCrown, mesh(new THREE.CylinderGeometry(0.148, 0.154, 0.035, 14), gold, 0.278));
  const fireball = new THREE.Group();
  const fire = mesh(new THREE.SphereGeometry(0.24, 14, 10), warningColors.fireball);
  fire.scale.set(0.95, 0.92, 1.22);
  fireball.add(fire, mesh(new THREE.SphereGeometry(0.17, 12, 8), gold, 0, 0.025, 0.12));
  const ember = mesh(new THREE.ConeGeometry(0.16, 0.47, 12), warningColors.heavy, 0, 0, -0.17);
  ember.rotation.x = -Math.PI / 2;
  fireball.add(ember);
  const props = { stone: stoneProp, backpack: bag, star: starProp, smoke: smokeProp, arrow, fireball };
  const signalGeometry = new THREE.TorusGeometry(0.40, 0.024, 6, 25);
  geometries.add(signalGeometry);
  const puffGeometry = new THREE.IcosahedronGeometry(1, 2);
  geometries.add(puffGeometry);
  const fogMaterial = new THREE.MeshStandardNodeMaterial({ color: 0x655771, transparent: true, opacity: 0.64,
    roughness: 1, depthWrite: false, emissive: 0x1e1b2f });
  materials.add(fogMaterial);
  const rotation = new THREE.Quaternion();
  const offset = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const forward = new THREE.Vector3(0, 0, 1);
  const drawHand = new THREE.Vector3();
  const nock = new THREE.Vector3();
  const endpoint = new THREE.Vector3();
  const direction = new THREE.Vector3();
  let time = 0;

  function addFighter(npc, role) {
    if (!role) return;
    const group = new THREE.Group();
    group.name = 'TrialFighter-' + role;
    const warning = new THREE.Mesh(signalGeometry, gold);
    warning.rotation.x = -Math.PI / 2;
    warning.visible = false;
    group.add(warning);
    const gear = role === 'student' ? bag.clone() : role === 'ninja' ? mask.clone()
      : role === 'athlete' ? wristband.clone() : role === 'thrower' ? stoneProp.clone() : role === 'wizard' ? wizardHat.clone() : null;
    const specialty = npc.fighter.type.specialty;
    const weapon = role === 'ninja' ? ({
      sword, karambit, staff, archer: bow, smoke: smokeProp, shuriken: fan
    }[specialty] ?? sword).clone() : role === 'wizard' ? fireball.clone() : null;
    if (gear) group.add(gear);
    if (weapon) { weapon.name = role === 'wizard' ? 'HeldFireball' : (specialty ?? 'sword'); group.add(weapon); }
    const heldArrow = specialty === 'archer' ? arrow.clone() : null;
    const strings = heldArrow ? weapon.children.slice(-2) : null;
    if (heldArrow) {
      heldArrow.name = 'NockedArrow';
      heldArrow.visible = false;
      group.add(heldArrow);
    }
    kits.set(npc, { role, group, gear, weapon, warning, heldArrow, strings });
    root.add(group);
  }

  function removeFighter(npc) {
    kits.get(npc)?.group.removeFromParent();
    kits.delete(npc);
  }

  function addProjectile(shot) {
    const model = props[shot.kind].clone();
    model.name = 'TrialProjectile-' + shot.kind;
    projectiles.set(shot, model);
    root.add(model);
  }

  function removeProjectile(shot) {
    projectiles.get(shot)?.removeFromParent();
    projectiles.delete(shot);
  }

  function addSmoke(x, y, z, radius) {
    const cloud = new THREE.Group();
    cloud.name = 'TrialSmoke';
    cloud.position.set(x, y, z);
    const material = fogMaterial.clone();
    for (let i = 0; i < 18; i++) {
      const puff = new THREE.Mesh(puffGeometry, material);
      puff.rotation.y = i * 1.12;
      cloud.add(puff);
    }
    smoke.add({ cloud, material, age: 0, radius });
    root.add(cloud);
  }

  function removeSmoke(entry) {
    entry.cloud.removeFromParent();
    entry.material.dispose();
    smoke.delete(entry);
  }

  function clearAttacks() {
    for (const shot of projectiles.keys()) removeProjectile(shot);
    for (const entry of smoke) removeSmoke(entry);
  }

  function poseBow(rig, state, kit, pose) {
    const { weapon, heldArrow, strings } = kit;
    const drawing = pose?.trialAction === 'bow';
    rig.handAt(0, weapon.position);
    weapon.rotation.set(0, state.heading, -0.64 * (1 - (drawing ? pose.amount : 0)), 'YXZ');
    weapon.scale.setScalar(rig.s);
    nock.set(0, 0, bowTip.z);
    heldArrow.visible = drawing && !pose.released;
    if (heldArrow.visible) {
      rig.handAt(1, drawHand);
      nock.copy(drawHand).sub(weapon.position).applyQuaternion(rotation.copy(weapon.quaternion).invert()).divideScalar(rig.s);
      nock.z = Math.min(nock.z, bowTip.z);
      drawHand.copy(nock).multiplyScalar(rig.s).applyQuaternion(weapon.quaternion).add(weapon.position);
      direction.copy(weapon.position).sub(drawHand).normalize();
      heldArrow.position.copy(drawHand).addScaledVector(direction, 0.41 * rig.s);
      heldArrow.quaternion.setFromUnitVectors(forward, direction);
      heldArrow.scale.setScalar(rig.s);
    }
    for (let i = 0; i < strings.length; i++) {
      endpoint.copy(bowTip);
      if (i === 1) endpoint.y *= -1;
      direction.copy(endpoint).sub(nock);
      strings[i].scale.y = direction.length();
      strings[i].position.copy(endpoint).lerp(nock, 0.5);
      strings[i].quaternion.setFromUnitVectors(up, direction.normalize());
    }
  }

  function update(dt) {
    time += dt;
    for (const [npc, kit] of kits) {
      const { rig, combat: state } = npc;
      const { group, gear, weapon, role, warning } = kit;
      group.visible = npc.placed && rig.placed && !!state;
      if (!group.visible) continue;
      const pose = rig.combatPose;
      const signal = pose?.warning ?? (state.tackle?.windup > 0 ? 'heavy' : null);
      warning.visible = !!signal && !npc.ragdoll;
      if (warning.visible) {
        warning.material = warningColors[signal];
        warning.position.set(npc.x, state.y + 0.025, npc.z);
        const scale = pose?.warningRadius ? pose.warningRadius / 0.4 : (0.9 + Math.sin(time * 20) * 0.11) * rig.s;
        warning.scale.setScalar(scale);
      }
      if (!gear) continue;
      gear.scale.setScalar(rig.s);
      gear.visible = role === 'student' ? !state.bagMissing
        : role !== 'thrower' || (state.action?.key === 'stone' && !state.action.landed);
      if (role === 'wizard') {
        rig.boneTransform(PERSON_BONES.HEAD, gear.position, gear.quaternion);
        weapon.visible = !npc.ragdoll && pose?.warning === 'fireball';
        if (weapon.visible) {
          rig.handAt(1, weapon.position);
          weapon.position.y += 0.16 * rig.s;
          weapon.scale.setScalar(rig.s * (0.23 + 0.54 * pose.amount));
        }
      } else if (role === 'ninja') {
        rig.boneTransform(PERSON_BONES.HEAD, gear.position, gear.quaternion);
        if (kit.heldArrow) poseBow(rig, state, kit, npc.ragdoll ? null : pose);
        else {
          rig.handAt(1, weapon.position);
          rig.boneTransform(PERSON_BONES.FOREARM_R, offset, rotation);
          weapon.quaternion.copy(rotation);
          weapon.rotateX(Math.PI * 0.55);
          if (pose?.trialAction === 'starFan') weapon.rotateZ((pose.swing - 0.5) * (pose.beat === 1 ? -1.6 : 1.6));
          weapon.scale.setScalar(rig.s);
        }
      } else if (role === 'student' && pose?.trialAction !== 'throw' && pose?.trialAction !== 'slash') {
        rig.boneTransform(PERSON_BONES.CHEST, gear.position, gear.quaternion);
        gear.position.add(offset.set(0, 0.13, -0.213).multiplyScalar(rig.s).applyQuaternion(gear.quaternion));
        gear.rotateY(Math.PI);
      } else {
        rig.boneTransform(PERSON_BONES.FOREARM_R, offset, gear.quaternion);
        rig.handAt(1, gear.position);
        if (role === 'athlete') gear.position.add(offset.set(0, 0.074 * rig.s, 0).applyQuaternion(gear.quaternion));
      }
    }
    for (const [shot, model] of projectiles) {
      model.position.set(shot.x, shot.y, shot.z);
      const yaw = Math.atan2(shot.vx, shot.vz);
      if (shot.kind === 'arrow' || shot.kind === 'fireball') model.rotation.set(-Math.atan2(shot.vy, Math.hypot(shot.vx, shot.vz)), yaw, 0, 'YXZ');
      else model.rotation.set(shot.age * 8, yaw, shot.age * (shot.kind === 'star' ? 29 : 6));
    }
    for (const entry of smoke) {
      const { cloud, material, radius } = entry;
      entry.age += dt;
      const age = entry.age, life = 3.8;
      if (age >= life) { removeSmoke(entry); continue; }
      const bloom = Math.min(1, age / 0.55);
      material.opacity = 0.65 * bloom * (1 - Math.max(0, (age - 1.65) / (life - 1.65)));
      for (let i = 0; i < cloud.children.length; i++) {
        const puff = cloud.children[i], angle = i * 2.4;
        const spread = radius * (0.12 + (i % 5) * 0.13) * bloom + age * 0.25;
        puff.position.set(Math.sin(angle) * spread, 0.5 + bloom * (i % 3) * 0.55 + age * 0.19, Math.cos(angle) * spread);
        puff.scale.setScalar((1.05 + (i % 5) * 0.16) * (0.32 + bloom));
      }
    }
  }

  return { root, addFighter, removeFighter, addProjectile, removeProjectile, addSmoke, clearAttacks, update,
    dispose() {
      clearAttacks();
      kits.clear();
      root.removeFromParent();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
    } };
}
