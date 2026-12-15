import * as THREE from 'three/webgpu';

export function buildTrialStick(scene) {
  const root = new THREE.Group();
  root.name = 'DiagTrialStick';
  root.visible = false;
  const models = { bat: new THREE.Group(), sword: new THREE.Group() };
  for (const [name, model] of Object.entries(models)) {
    model.name = name;
    root.add(model);
  }
  const wood = new THREE.MeshStandardNodeMaterial({ color: 0x8a5632, roughness: 0.78 });
  const wrap = new THREE.MeshStandardNodeMaterial({ color: 0x302722, roughness: 0.92 });
  const band = new THREE.MeshStandardNodeMaterial({
    color: 0xd9a758, metalness: 0.48, roughness: 0.44, emissive: 0xffbd49, emissiveIntensity: 0
  });
  const blade = new THREE.MeshStandardNodeMaterial({ color: 0xc6d8e5, roughness: 0.32, metalness: 0.5 });
  function part(model, geometry, y, material) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    mesh.castShadow = true;
    model.add(mesh);
  }
  function section(model, top, bottom, length, y, material) {
    part(model, new THREE.CylinderGeometry(top, bottom, length, 9), y, material);
  }
  const { bat, sword } = models;
  section(bat, 0.052, 0.026, 1.53, 0.57, wood);
  section(bat, 0.034, 0.033, 0.37, -0.015, wrap);
  section(bat, 0.043, 0.043, 0.024, -0.19, wood);
  section(bat, 0.055, 0.055, 0.042, 1.19, band);
  part(sword, new THREE.BoxGeometry(0.076, 1.04, 0.038), 0.65, blade);
  part(sword, new THREE.BoxGeometry(0.24, 0.055, 0.065), 0.14, band);
  section(sword, 0.035, 0.037, 0.29, -0.025, wrap);
  section(sword, 0.043, 0.043, 0.05, -0.18, band);
  scene.add(root);

  const up = new THREE.Vector3(0, 1, 0);
  const tip = new THREE.Vector3();
  return {
    root,
    update(rig, visible) {
      const pose = rig.combatPose;
      const weapon = pose?.weapon ?? rig.trialWeapon;
      root.visible = !!(visible && rig.placed && rig.trialStickDirection && models[weapon]);
      if (!root.visible) return null;
      for (const [name, model] of Object.entries(models)) model.visible = name === weapon;
      const direction = rig.trialStickDirection;
      rig.handAt(1, root.position);
      root.scale.setScalar(rig.s);
      const charge = pose?.charging ? pose.charge : 0;
      band.emissiveIntensity = charge * 2.8;
      root.quaternion.setFromUnitVectors(up, direction);
      const reach = weapon === 'sword' ? 1.15 : 1.26;
      return pose?.charging ? tip.copy(root.position).addScaledVector(direction, reach * rig.s) : null;
    },
    dispose() {
      root.removeFromParent();
      root.traverse((part) => part.geometry?.dispose());
      wood.dispose();
      wrap.dispose();
      band.dispose();
      blade.dispose();
    }
  };
}
