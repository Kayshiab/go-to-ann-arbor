import * as THREE from 'three/webgpu';
import { load, save } from '../lamp-game.js';
import { groundHeight } from './terrain.js';
import { PIONEER_TRACK_CENTER } from './football-fields.js';
import { LIFT } from './ground-lifts.js';

const [cx, cz] = PIONEER_TRACK_CENTER;
const rings = [
  { radius: 4, color: 0xffcb05, label: 'Bullseye!' },
  { radius: 12, color: 0x00274c, label: 'Inner ring!' },
  { radius: 24, color: 0xffcb05, label: 'Outer ring!' }
];
const bestKey = 'parachute-darts-best';

// Lay the rings on the track infield, following the same terrain as its grass.
function makeTarget() {
  const target = new THREE.Group();
  let inside = 0;
  for (const { radius, color } of rings) {
    const geometry = new THREE.RingGeometry(inside, radius, 64, 4);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(cx, 0, cz);
    const vertices = geometry.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      vertices.setY(i, groundHeight(vertices.getX(i), vertices.getZ(i)) + LIFT.lawn + 0.12);
    }
    target.add(new THREE.Mesh(geometry, new THREE.MeshBasicNodeMaterial({ color })));
    inside = radius;
  }
  return target;
}

export class ParachuteDarts {
  constructor(scene, controller, launch) {
    this.scene = scene;
    this.controller = controller;
    this.launch = launch;
    this.panel = document.getElementById('darts-panel');
    this.status = document.getElementById('darts-status');
    this.bestLabel = document.getElementById('darts-best');
    this.retry = document.getElementById('darts-retry');
    const play = document.getElementById('play-darts');
    play.onclick = this.retry.onclick = () => this.start();
    document.getElementById('darts-exit').onclick = () => this.close();
    const saved = load(bestKey);
    this.best = Number.isFinite(saved) && saved >= 0 ? saved : null;
  }

  start() {
    if (!this.target) {
      this.target = makeTarget();
      this.marker = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.5, 8),
        new THREE.MeshBasicNodeMaterial({ color: 0xff5533 }));
      this.marker.rotation.z = Math.PI;
      this.target.add(this.marker);
    }
    this.scene.add(this.target);
    this.marker.visible = false;
    this.target.updateMatrixWorld(true);
    this.panel.hidden = false;
    this.retry.hidden = true;
    this.showBest();
    const { chute, jump } = this.launch(cx, cz + 102, groundHeight(cx, cz) + 160, Math.PI);
    this.chute = chute;
    chute.viewGround = true;
    chute.onLanding = (position, safe) => this.land(position, safe);
    this.status.textContent = jump + ' to open or fold the chute. Steer toward the maize and blue target.';
    document.activeElement?.blur();
  }

  land({ x, y, z }, safe) {
    this.chute = null;
    this.marker.position.set(x, Math.max(y, groundHeight(x, z) + LIFT.lawn) + 1.45, z);
    this.marker.visible = true;
    this.marker.updateMatrixWorld(true);
    const distance = Math.hypot(x - cx, z - cz);
    const ring = rings.find(r => distance <= r.radius);
    if (!safe) {
      this.status.textContent = 'Hard landing! Open the chute earlier for a score.';
    } else {
      this.status.textContent = ring ? ring.label + ' ' + distance.toFixed(1) + ' m from center.'
        : 'Missed by ' + (distance - rings[rings.length - 1].radius).toFixed(1) + ' m.';
      if (this.best === null || distance < this.best) {
        this.best = distance;
        save(bestKey, distance);
      }
    }
    this.showBest();
    this.retry.hidden = false;
  }

  showBest() {
    this.bestLabel.hidden = this.best === null;
    if (this.best !== null) this.bestLabel.textContent = 'Closest landing · ' + this.best.toFixed(1) + ' m from center';
  }

  update() {
    if (this.panel.hidden) return;
    const p = this.controller.entities.person;
    if (this.controller.activeMode !== 'person' || (this.chute && p.chute !== this.chute)) this.close();
  }

  dispose() {
    this.close();
    this.target?.traverse(object => {
      object.geometry?.dispose();
      object.material?.dispose();
    });
  }

  close() {
    if (this.chute) {
      this.chute.onLanding = null;
      this.chute.viewGround = false;
      this.chute = null;
    }
    this.target?.removeFromParent();
    this.panel.hidden = true;
  }
}
