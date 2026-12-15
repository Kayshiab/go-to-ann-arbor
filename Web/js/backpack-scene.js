import * as THREE from 'three/webgpu';
import { PersonRig, PersonCrowd } from './pedestrians.js';
import { groundHeight } from './terrain.js';
import { student, backpack } from './backpack-quest.js';

export function buildBackpackScene(scene) {
  const rig = new PersonRig({ seed: 42, scale: 1, hair: 0.4, girth: 1 });
  const crowd = new PersonCrowd(1, { farDistance: Infinity });
  crowd.meshes.forEach((m) => scene.add(m));
  const floor = (_, x, z) => groundHeight(x, z);
  rig.update(0.016, student.x, student.z, Math.PI, floor);
  crowd.begin();
  crowd.add(rig, 0);
  crowd.end();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#ffcb05';
  pen.beginPath();
  pen.arc(64, 64, 53, 0, Math.PI * 2);
  pen.fill();
  pen.lineWidth = 7;
  pen.strokeStyle = '#162d44';
  pen.stroke();
  pen.font = 'bold 90px sans-serif';
  pen.textAlign = 'center';
  pen.fillStyle = '#162d44';
  pen.fillText('!', 64, 95);
  const pin = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas) }),
  );
  pin.position.set(
    student.x,
    groundHeight(student.x, student.z) + 2.35,
    student.z,
  );
  pin.scale.setScalar(0.85);
  scene.add(pin);
  const bag = new THREE.Group();
  function packPart(w, h, d, y, z, color) {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(1, 18, 14),
      new THREE.MeshStandardMaterial({ color }),
    );
    m.scale.set(w, h, d);
    m.position.set(0, y, z);
    bag.add(m);
  }
  packPart(0.26, 0.35, 0.18, 0.35, 0, 0xffcb05);
  packPart(0.21, 0.15, 0.1, 0.23, 0.15, 0xd49518);
  const loop = new THREE.Mesh(
    new THREE.TorusGeometry(0.09, 0.02, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0x34312d }),
  );
  loop.position.y = 0.69;
  bag.add(loop);
  bag.position.set(
    backpack.x,
    groundHeight(backpack.x, backpack.z),
    backpack.z,
  );
  bag.visible = false;
  scene.add(bag);
  return { pin, bag, crowd };
}
