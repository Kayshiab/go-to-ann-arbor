import * as THREE from 'three/webgpu';

// What the player holds in Build Mode: a pickaxe, or a paintball gun in the colour of the one selected. Each is a small
// model set in front of the chest from the player's position, animated by itself (the pickaxe swings, the gun kicks
// back, pointing where the crosshair does), with two grip points the rig's arms are put on (PersonRig.holdGrips).

// Where each tool rests, in the player's own frame (across: the right hand is negative, up, ahead): in front of the
// chest so both hands, which the rig puts on the tool's grip points (PersonRig.holdGrips), are well within reach.
const PICK_AT = [-0.04, 1.2, 0.3];  // the pickaxe turns about the upper (left) hand
const GUN_AT = [-0.04, 1.15, 0.15]; // the gun's grip, the right hand
const SWING = 0.25, KICK = 0.1;     // s
const REST = 0.6;                   // rad, the pickaxe held up and forward
const FADE = 0.2, BLEND = 0.15;     // s: the arms to the tool and back, and from one tool's grips to another's
const MAX_PITCH = 35 * Math.PI / 180;
const MAX_YAW = 40 * Math.PI / 180; // the gun's turn from the body's heading (further, the arms cross or lock straight)

export class HeldItems {
  constructor(scene) {
    // the scene outlives a change to the code: take away what a previous run left in it
    for (const old of scene.children.filter((c) => c.name === 'HeldItems')) scene.remove(old);
    const mat = (color, rough = 0.7, metal = 0) => new THREE.MeshStandardNodeMaterial({ color, roughness: rough, metalness: metal });
    this.group = new THREE.Group();
    this.group.name = 'HeldItems';
    this.group.visible = false;
    scene.add(this.group);
    this.hand = new THREE.Group(); // at the hand, turned with the player
    this.group.add(this.hand);

    // a pickaxe, its grip at the origin, standing up along +y
    this.pickaxe = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.75, 0.035), mat(0x8a5a2b, 0.85));
    handle.position.y = 0.28;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.045, 0.05), mat(0x9aa0a6, 0.4, 0.8));
    head.position.y = 0.66;
    const tips = [];
    for (const s of [-1, 1]) {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 6), mat(0x9aa0a6, 0.4, 0.8));
      tip.rotation.z = -s * Math.PI / 2;
      tip.position.set(s * 0.26, 0.66, 0);
      tips.push(tip);
    }
    this.pickInner = new THREE.Group(); // (the handle's own frame: the right hand at its origin, the left 25 cm up)
    this.pickInner.position.y = -0.25;
    this.pickInner.add(handle, head);
    for (const t of tips) this.pickInner.add(t);
    this.pickaxe.add(this.pickInner);
    this.hand.add(this.pickaxe);

    // a paintball gun, its grip at the origin, pointing along +z: a body in the gun's colour, a barrel, a hopper on top
    this.gun = new THREE.Group();   // at the hand, turned to where the camera looks
    this.gunInner = new THREE.Group(); // what kicks back along the barrel
    this.gun.add(this.gunInner);
    this.gunMat = mat(0xFFCB05, 0.4);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.13, 0.3), this.gunMat);
    body.position.z = 0.1;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.3, 10), mat(0x22252a, 0.5, 0.6));
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.035, 0.38);
    const hopper = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), mat(0x2a2f36, 0.3));
    hopper.position.set(0, 0.12, 0.06);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.05), mat(0x22252a, 0.7));
    grip.position.set(0, -0.12, 0);
    this.gunInner.add(body, barrel, hopper, grip);
    this.hand.add(this.gun);
    this.gun.position.set(...GUN_AT);
    this.pickaxe.position.set(...PICK_AT);
    this.gunGrips = [new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0, -0.04, 0.26)]; // right on the grip, left under the barrel
    this.pickGrips = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.25, 0)];

    this.swingT = Infinity;
    this.kickT = Infinity;
    this.tool = 'gun';
    this.weight = 0;
    this.blendT = Infinity;
    this.aimYaw = 0; this.aimPitch = 0;
    this.gripsWorld = [new THREE.Vector3(), new THREE.Vector3()]; // [right, left] in the world, for PersonRig.holdGrips
    this._prev = [new THREE.Vector3(), new THREE.Vector3()];
    this._d = new THREE.Vector3();
    this._p = new THREE.Vector3();
    this._at = new THREE.Vector3(); // the player's position when the grips were last worked out
  }

  swing() { this.swingT = 0; }
  kick() { this.kickT = 0; }

  // each frame (before the body moves): `on` whether to show anything, `tool` 'gun' | 'pickaxe' | other, `color` the
  // gun's, `camera` to aim by. State and timers only: place() puts the meshes, once the body is posed
  update(dt, player, on, tool, color, camera) {
    const show = on && (tool === 'gun' || tool === 'pickaxe');
    if (show && tool !== this.tool) { // the other tool: the hands glide from where they are to its grips
      // (kept from where the player was, so the hands don't trail behind a running body through the glide)
      this._prev[0].subVectors(this.gripsWorld[0], this._at); this._prev[1].subVectors(this.gripsWorld[1], this._at);
      this.blendT = this.weight > 0 ? 0 : Infinity;
      this.tool = tool;
    }
    this.weight = Math.max(0, Math.min(1, this.weight + (show ? dt : -dt) / FADE));
    this.group.visible = false; // (place() shows it: only a walking body, whose arms hold it, is drawn with it)
    if (this.weight <= 0) { this.swingT = this.kickT = Infinity; return; }
    this.swingT += dt; this.kickT += dt; this.blendT += dt;
    if (show && tool === 'gun') {
      this.gunMat.color.copy(color);
      // pointed where the camera looks, yaw and pitch, whichever way the body faces
      const d = camera.getWorldDirection(this._d);
      this.aimYaw = Math.atan2(d.x, d.z);
      this.aimPitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, -Math.asin(Math.max(-1, Math.min(1, d.y))) * 0.7));
    }
  }

  // after the rig is posed (controllers.js): put the tool at the player and work out where the hands go
  place(player) {
    if (this.weight <= 0) return;
    const gun = this.tool === 'gun';
    this.group.visible = true;
    this.group.position.copy(player.position);
    this.hand.rotation.set(0, player.heading, 0); // (the body's way: the tool's place turns with it)
    this.pickaxe.visible = !gun;
    this.gun.visible = gun;
    if (gun) {
      let yaw = this.aimYaw - player.heading;
      yaw -= Math.round(yaw / (2 * Math.PI)) * 2 * Math.PI;
      this.gun.rotation.set(this.aimPitch, Math.max(-MAX_YAW, Math.min(MAX_YAW, yaw)), 0, 'YXZ');
      const k = this.kickT < KICK ? Math.sin(this.kickT / KICK * Math.PI) : 0;
      this.gunInner.position.z = -0.07 * k;
      this.gunInner.rotation.x = -0.18 * k;
    } else {
      const s = this.swingT < SWING ? Math.sin(this.swingT / SWING * Math.PI) : 0;
      // up and forward at rest, over and down through the swing
      this.pickaxe.rotation.set(REST + 1.3 * s, 0, 0);
    }
    // (the scene doesn't update its children's world matrices itself, scene.matrixWorldAutoUpdate being off: this group's)
    this.group.updateMatrixWorld(true);
    const frame = gun ? this.gunInner : this.pickInner, grips = gun ? this.gunGrips : this.pickGrips;
    const k = this.blendT < BLEND ? this.blendT / BLEND : 1, e = k * k * (3 - 2 * k);
    for (let i = 0; i < 2; i++) {
      this._d.copy(grips[i]).applyMatrix4(frame.matrixWorld);
      if (e < 1) this._d.lerpVectors(this._p.addVectors(this._prev[i], player.position), this._d, e);
      this.gripsWorld[i].copy(this._d);
    }
    this._at.copy(player.position);
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }
}
