import * as THREE from 'three/webgpu';

export function buildTrialPotions(scene) {
  const root = new THREE.Group();
  root.name = 'DiagTrialPotions';
  scene.add(root);

  const bottleShape = new THREE.LatheGeometry([
    [0, 0], [0.13, 0], [0.19, 0.08], [0.19, 0.28], [0.15, 0.37],
    [0.075, 0.43], [0.075, 0.52], [0, 0.52]
  ].map(([radius, y]) => new THREE.Vector2(radius, y)), 12);
  const stopperShape = new THREE.CylinderGeometry(0.095, 0.083, 0.09, 8);
  const ringShape = new THREE.TorusGeometry(0.33, 0.025, 5, 20);
  const stopperMaterial = new THREE.MeshStandardNodeMaterial({ color: 0xe2bf8b, roughness: 0.8 });
  const colors = { health: 0xff6a7b };
  const bottleMaterials = {};
  const ringMaterials = {};
  for (const [kind, color] of Object.entries(colors)) {
    bottleMaterials[kind] = new THREE.MeshStandardNodeMaterial({ color, emissive: color, emissiveIntensity: 0.7, roughness: 0.3 });
    ringMaterials[kind] = new THREE.MeshBasicNodeMaterial({ color, toneMapped: false });
  }

  return {
    root,
    add(kind, x, y, z) {
      const pickup = new THREE.Group();
      pickup.name = 'DiagHealthPotion';
      pickup.position.set(x, y, z);
      const bottle = new THREE.Group();
      const stopper = new THREE.Mesh(stopperShape, stopperMaterial);
      stopper.position.y = 0.54;
      bottle.add(new THREE.Mesh(bottleShape, bottleMaterials[kind]), stopper);
      const ring = new THREE.Mesh(ringShape, ringMaterials[kind]);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      pickup.add(bottle, ring);
      root.add(pickup);
      return pickup;
    },
    update(time) {
      for (const pickup of root.children) {
        const bottle = pickup.children[0];
        bottle.position.y = 0.29 + 0.085 * Math.sin(time * 4 + pickup.position.x);
        bottle.rotation.y = time * 1.8;
      }
    },
    dispose() {
      root.removeFromParent();
      for (const geometry of [bottleShape, stopperShape, ringShape]) geometry.dispose();
      for (const material of [stopperMaterial, ...Object.values(bottleMaterials), ...Object.values(ringMaterials)]) material.dispose();
    }
  };
}
