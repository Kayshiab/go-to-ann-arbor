import { PersonCrowd, PersonRig, PERSON_STYLE } from './pedestrians.js';

export { PersonCrowd, PERSON_STYLE };

export function gameDayRig(seed, x, z, yaw, ground, style, scale = 1) {
  const rig = new PersonRig({ seed, scale, female: seed % 3 === 0, hair: (seed % 7) / 10 });
  rig.setStyle(style);
  rig.reset(x, z, yaw, (_owner, px, pz) => ground(px, pz));
  return rig;
}

export function disposeGameDayCrowd(crowd) {
  for (const lod of crowd.lods) {
    lod.mesh.removeFromParent();
    lod.mesh.geometry.dispose();
    lod.mesh.material.dispose();
    lod.pose.value.dispose?.();
  }
}
