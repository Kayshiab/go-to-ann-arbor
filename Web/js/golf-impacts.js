import * as THREE from 'three/webgpu';
import { LIFT } from './ground-lifts.js';

const surfaceLift = { rough: LIFT.lawn, fairway: LIFT.lawn + 0.006, tee: LIFT.lawn + 0.010, green: LIFT.lawn + 0.014 };

export class TurfImpacts {
  constructor(parent, height) {
    this.height = height;
    this.next = 0;
    const markGeometry = new THREE.CircleGeometry(1, 12);
    markGeometry.rotateX(-Math.PI / 2);
    const debrisGeometry = new THREE.IcosahedronGeometry(1, 0);
    this.pool = Array.from({ length: 8 }, () => {
      const mark = new THREE.Mesh(markGeometry, new THREE.MeshBasicNodeMaterial({
        color: 0x483722, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2
      }));
      const debris = new THREE.InstancedMesh(debrisGeometry, new THREE.MeshStandardNodeMaterial({ color: 0x56602d }), 7);
      debris.frustumCulled = false;
      parent.add(mark, debris);
      return { mark, debris, age: 3 };
    });
    this.matrix = new THREE.Matrix4();
    this.clear();
  }

  clear() {
    for (const effect of this.pool) {
      effect.age = 3;
      effect.mark.visible = effect.debris.visible = false;
    }
  }

  add(x, z, lie, aim) {
    const effect = this.pool[this.next];
    this.next = (this.next + 1) % this.pool.length;
    const divot = aim !== undefined;
    const y = this.height(x, z) + surfaceLift[lie];
    Object.assign(effect, { x, y, z, age: 0, divot, aim: aim ?? 0 });
    effect.mark.position.set(x, y + 0.012, z);
    const normal = new THREE.Vector3(this.height(x - 0.12, z) - this.height(x + 0.12, z), 0.24,
      this.height(x, z - 0.12) - this.height(x, z + 0.12)).normalize();
    effect.mark.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
    effect.mark.rotateY(-effect.aim);
    effect.mark.scale.set(divot ? 0.16 : 0.065, 1, divot ? 0.057 : 0.065);
    this.paint(effect);
  }

  paint(effect) {
    const { age, mark, debris, divot, aim, x, y, z } = effect;
    mark.visible = age < 3;
    mark.material.opacity = 0.85 * Math.min(1, (3 - age) / 1.4);
    debris.visible = age < 0.45;
    if (!debris.visible) return;
    for (let i = 0; i < debris.count; i++) {
      const angle = aim + (divot ? (i - 3) * 0.4 : i * 2.4);
      const distance = age * (divot ? 1.25 : 0.53) * (0.5 + i / 7);
      const size = (divot ? 0.026 : 0.015) * (1 - age);
      this.matrix.makeScale(size, size * 0.55, size).setPosition(x + Math.cos(angle) * distance,
        y + 0.015 + age * (1.25 - age * 2.8), z + Math.sin(angle) * distance);
      debris.setMatrixAt(i, this.matrix);
    }
    debris.instanceMatrix.needsUpdate = true;
  }

  update(dt) {
    for (const effect of this.pool) {
      if (effect.age >= 3) continue;
      effect.age += dt;
      this.paint(effect);
    }
  }
}
