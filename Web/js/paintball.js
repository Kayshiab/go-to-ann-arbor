import * as THREE from 'three/webgpu';
import { FOAM_RADIUS, stepFoamBall, sweepFoamBall } from './paintball-surface.js';
import { BLASTER_MUZZLE, FoamBlasterView } from './paintball-marker.js';

const MAGAZINE = 6;
const RELOAD_TIME = 0.75;
const FIRE_COOLDOWN = 0.17;
const AIM_DRAG_THRESHOLD = 5;
const BALL_SPEED = 18;
const BALL_LIFE = 4.5;
const TRAIL_LENGTH = 1.35;
const BALL_DRAW_RADIUS = FOAM_RADIUS * 1.3;
const MIN_FLIGHT_RADIUS_PX = 6;
const SETTLED_LIFE = 1.15;
const MAX_BALLS = 26;
const CENTER = new THREE.Vector2();

export class FoamBlaster {
  constructor({ scene, controller, cameraSystem, canvas, selectCamera, notice, blocked, playingActivity, ground, loadSurfaces, onWalkChange }) {
    Object.assign(this, { controller, cameraSystem, canvas, selectCamera, notice, blocked, playingActivity, ground, loadSurfaces, onWalkChange });
    this.group = new THREE.Group();
    this.aim = new THREE.Raycaster();
    this.group.name = 'Foam balls';
    scene.add(this.group);
    this.ball = new THREE.SphereGeometry(BALL_DRAW_RADIUS, 14, 10);
    this.foam = new THREE.MeshBasicMaterial({ color: 0xffed58, toneMapped: false });
    this.previousBallPosition = new THREE.Vector3();
    this.ballViewPosition = new THREE.Vector3();
    this.tailViewPosition = new THREE.Vector3();
    this.flightRay = new THREE.Ray();
    this.viewportHeight = 0;
    this.flightCanvas = document.getElementById('foam-flight');
    this.flightContext = this.flightCanvas?.getContext?.('2d');
    this.launcher = document.getElementById('btn-foam-blaster');
    this.hud = document.getElementById('foam-hud');
    this.reticle = document.getElementById('foam-reticle');
    this.marker = document.getElementById('foam-marker');
    this.viewModel = new FoamBlasterView(this.marker);
    this.reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)');
    this.ammoText = this.hud.querySelector('[data-ammo]');
    this.magazine = this.hud.querySelector('.foam-magazine');
    this.status = this.hud.querySelector('[role="status"]');
    this.reloadButton = this.hud.querySelector('button');
    this.ammo = MAGAZINE;
    this.equipped = false;
    this.reloading = 0;
    this.cooldown = 0;
    this.flash = 0;
    this.shots = [];
    this.nearby = (x, z, r) => controller.nearColliders(x, z, r);
    this.input = new AbortController();
    const options = { signal: this.input.signal };

    this.launcher.addEventListener('click', () => this.toggle(), options);
    this.reloadButton.addEventListener('click', () => this.reload(), options);
    window.addEventListener('resize', () => this.placeReticle(), options);
    if (typeof ResizeObserver !== 'undefined') {
      this.canvasResize = new ResizeObserver(() => this.placeReticle());
      this.canvasResize.observe(canvas);
    }

    let press = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary) {
        press = null;
        return;
      }
      if (this.equipped && e.button === 0) press = { id: e.pointerId, x: e.clientX, y: e.clientY, dragged: false };
    }, options);
    canvas.addEventListener('pointermove', (e) => {
      if (press?.id !== e.pointerId || press.dragged) return;
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > AIM_DRAG_THRESHOLD) {
        press.dragged = true;
      } else {
        // Camera movement starts at the same threshold as the firing gesture.
        e.stopImmediatePropagation();
      }
    }, { ...options, capture: true });
    canvas.addEventListener('pointerup', (e) => {
      if (press?.id !== e.pointerId) return;
      if (!press.dragged && Math.hypot(e.clientX - press.x, e.clientY - press.y) <= AIM_DRAG_THRESHOLD) this.fire();
      press = null;
    }, { ...options, capture: true });
    for (const type of ['pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(type, (e) => { if (press?.id === e.pointerId) press = null; }, options);
    }
  }

  canEquip() {
    const person = this.controller.entities.person;
    return this.controller.activeMode === 'person' && !person.onBus && !person.chute
      && !person.fallen && !person.swimming && !person.launched && !person.swing && !person.sitting && !this.cameraSystem.flyover
      && !this.playingActivity() && !this.blocked();
  }

  toggle() {
    if (this.equipped) {
      this.stow();
      return;
    }
    if (!this.canEquip()) {
      this.notice('Equip the foam blaster while walking in the city.', 2.5);
      return;
    }
    this.previousCamera = this.cameraSystem.activePresetId;
    this.previousPitch = this.cameraSystem.orbitPitchOffset;
    this.cameraSystem.orbitPitchOffset = Math.atan2(18 * Math.sin(this.previousPitch) - 1.5, 40);
    this.selectCamera('pov', true);
    this.equipped = this.cameraSystem.steadyOrbit = true;
    this.controller.setAimWalking(true);
    this.onWalkChange();
    this.placeReticle();
    this.prefetchSurfaces();
    this.refresh();
    this.status.textContent = 'Foam blaster equipped. Move with WASD, drag to aim and click or press J to fire.';
  }

  stow() {
    if (!this.equipped) return;
    if (this.cameraSystem.activePresetId === 'pov') {
      this.cameraSystem.orbitPitchOffset = this.previousPitch;
      this.selectCamera(this.previousCamera, true);
    } else {
      this.cameraSystem.orbitPitchOffset = THREE.MathUtils.clamp(this.cameraSystem.orbitPitchOffset, -0.32, 0.68);
    }
    this.equipped = this.cameraSystem.steadyOrbit = false;
    this.controller.setAimWalking(false);
    this.onWalkChange();
    this.refresh();
  }

  prepareMovement() {
    if (!this.equipped) return;
    if (!this.canEquip() || this.cameraSystem.activePresetId !== 'pov') {
      this.stow();
      return;
    }
    // Fold look yaw into the walker before input is applied, preserving the rendered aim.
    const person = this.controller.entities.person;
    person.heading = THREE.MathUtils.euclideanModulo(person.heading + this.cameraSystem.orbitYawOffset, 2 * Math.PI);
    this.cameraSystem.orbitYawOffset = 0;
  }

  prefetchSurfaces() {
    const { x, z } = this.controller.entities.person.position;
    if (this.surfaceCenter && Math.hypot(x - this.surfaceCenter.x, z - this.surfaceCenter.z) < 18) return;
    this.surfaceCenter = { x, z };
    this.loadSurfaces(x, z, 100);
  }

  placeReticle() {
    if (!this.equipped) return;
    const rect = this.canvas.getBoundingClientRect();
    this.reticle.style.left = `${rect.left + rect.width / 2}px`;
    this.reticle.style.top = `${rect.top + rect.height / 2}px`;
    this.viewportHeight = rect.height;
    if (this.flightContext) {
      Object.assign(this.flightCanvas.style, {
        left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`,
      });
      this.flightCanvas.width = Math.max(1, Math.round(rect.width));
      this.flightCanvas.height = Math.max(1, Math.round(rect.height));
    }
    this.viewModel.fit(rect);
  }

  refresh() {
    this.launcher.setAttribute('aria-pressed', String(this.equipped));
    this.hud.hidden = this.reticle.hidden = this.marker.hidden = !this.equipped;
    this.canvas.classList.toggle('foam-aiming', this.equipped);
    this.magazine.style.setProperty('--foam-left', `${this.ammo / MAGAZINE * 100}%`);
    this.hud.toggleAttribute('data-empty', this.ammo === 0);
    this.ammoText.textContent = `${this.ammo} / ${MAGAZINE}`;
    this.reloadButton.disabled = this.ammo === MAGAZINE || this.reloading > 0;
    this.reloadButton.firstChild.textContent = this.reloading > 0 ? 'Reloading… ' : 'Reload ';
  }

  reload() {
    if (!this.equipped || !this.canEquip()) return false;
    if (this.ammo < MAGAZINE && !this.reloading) {
      this.reloading = RELOAD_TIME;
      this.reloadButton.style.setProperty('--reload-progress', '0%');
      this.refresh();
      this.status.textContent = 'Reloading foam balls.';
    }
    return true;
  }

  fire() {
    if (!this.equipped || !this.canEquip() || !this.cameraSystem.initialized
        || this.cameraSystem.activePresetId !== 'pov' || this.cooldown || this.reloading) return;
    if (!this.ammo) {
      this.notice('Out of foam balls. Reload with R.', 1.2);
      this.status.textContent = 'Out of foam balls. Reload.';
      return;
    }
    this.ammo--;
    this.cooldown = FIRE_COOLDOWN;
    this.refresh();

    const camera = this.cameraSystem.camera;
    camera.updateMatrixWorld();
    this.aim.setFromCamera(CENTER, camera);
    const sight = this.aim.ray;
    const muzzle = BLASTER_MUZZLE.clone().applyMatrix4(camera.matrixWorld);
    const toMuzzle = muzzle.clone().sub(sight.origin);
    const span = toMuzzle.length();
    // Check only the muzzle's clearance, so firing against a nearby wall cannot
    // spawn the ball through it. The rest of the flight is simulated as it happens.
    const bore = new THREE.Ray(sight.origin, toMuzzle.normalize());
    const cover = sweepFoamBall(bore, span, this.nearby, this.ground);
    const origin = cover ? bore.at(Math.max(0, cover.distance - 0.012), muzzle) : muzzle;
    const velocity = sight.at(8, new THREE.Vector3()).sub(origin).normalize().multiplyScalar(BALL_SPEED);
    const mesh = new THREE.Mesh(this.ball, this.foam);
    mesh.position.copy(origin);
    if (this.shots.length === MAX_BALLS) this.shots.shift().mesh.removeFromParent();
    this.group.add(mesh);
    this.shots.push({ mesh, tail: origin.clone(), velocity, remaining: BALL_LIFE, settled: false, fresh: true, nextSightCheck: 0 });
  }

  sizeBall(shot, camera) {
    const fade = Math.min(1, shot.remaining / 0.22);
    if (shot.settled || !this.viewportHeight) {
      shot.mesh.scale.setScalar(fade);
      return;
    }
    // Preserve a readable screen size in flight without bypassing the scene's depth test.
    const depth = -this.ballViewPosition.copy(shot.mesh.position).applyMatrix4(camera.matrixWorldInverse).z;
    const pixelsPerMeter = this.viewportHeight * camera.projectionMatrix.elements[5] / 2;
    const scale = THREE.MathUtils.clamp(MIN_FLIGHT_RADIUS_PX * depth / (pixelsPerMeter * BALL_DRAW_RADIUS), 1, 4.5);
    shot.mesh.scale.setScalar(scale * fade);
  }

  drawFlight(camera, dt) {
    const ctx = this.flightContext;
    if (!ctx) return;
    const { width, height } = this.flightCanvas;
    if (this.flightDrawn) ctx.clearRect(0, 0, width, height);
    this.flightDrawn = false;
    if (!this.equipped || document.body.classList.contains('hud-minimized')) return;
    const nearClip = camera.reversedDepth || camera.coordinateSystem === THREE.WebGPUCoordinateSystem ? 0 : -1;
    for (const shot of this.shots) {
      if (shot.fresh || shot.settled || shot.velocity.lengthSq() < 4) continue;
      const head = this.ballViewPosition.copy(shot.mesh.position).project(camera);
      if (Math.abs(head.x) >= 1 || Math.abs(head.y) >= 1 || head.z < nearClip || head.z > 1) continue;
      shot.nextSightCheck -= dt;
      // A brief sight check keeps the high-contrast accent from showing through cover.
      if (shot.nextSightCheck <= 0) {
        this.flightRay.origin.copy(camera.position);
        const direction = this.flightRay.direction.subVectors(shot.mesh.position, camera.position);
        const distance = direction.length();
        direction.normalize();
        shot.visibleInView = !sweepFoamBall(this.flightRay, Math.max(0, distance - 0.18), this.nearby, this.ground);
        shot.nextSightCheck = 0.07;
      }
      if (!shot.visibleInView) continue;

      const x = (head.x + 1) * width / 2, y = (1 - head.y) * height / 2;
      const tail = this.tailViewPosition.copy(shot.tail).project(camera);
      const dx = (x - (tail.x + 1) * width / 2), dy = (y - (1 - tail.y) * height / 2);
      const length = Math.hypot(dx, dy);
      ctx.globalAlpha = Math.min(1, shot.remaining / 0.22);
      if (length > 2 && tail.z >= nearClip && tail.z <= 1) {
        const extent = Math.min(length, 48) / length;
        ctx.beginPath();
        ctx.moveTo(x - dx * extent, y - dy * extent);
        ctx.lineTo(x, y);
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#ffb54c';
        ctx.lineWidth = 3.5;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(x, y, MIN_FLIGHT_RADIUS_PX, 0, 2 * Math.PI);
      ctx.fillStyle = '#fff27b';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#402509';
      ctx.stroke();
      this.flightDrawn = true;
    }
    ctx.globalAlpha = 1;
  }

  update(dt) {
    if (this.equipped) {
      if (!this.canEquip() || this.cameraSystem.activePresetId !== 'pov') this.stow();
      else this.prefetchSurfaces();
    }
    if (this.cooldown) {
      this.cooldown = Math.max(0, this.cooldown - dt);
    }
    if (this.reloading) {
      this.reloading = Math.max(0, this.reloading - dt);
      this.reloadButton.style.setProperty('--reload-progress', `${(1 - this.reloading / RELOAD_TIME) * 100}%`);
      if (!this.reloading) {
        this.ammo = MAGAZINE;
        this.refresh();
        this.status.textContent = 'Foam balls reloaded.';
      }
    }
    const camera = this.cameraSystem.camera;
    if (this.shots.length) camera.updateMatrixWorld();
    if (this.shots.length) this.shots = this.shots.filter((shot) => {
      if (shot.fresh) {
        shot.fresh = false;
        this.sizeBall(shot, camera);
        return true;
      }
      shot.remaining -= dt;
      if (shot.remaining <= 0) {
        shot.mesh.removeFromParent();
        return false;
      }
      if (!shot.settled) {
        const previous = this.previousBallPosition.copy(shot.mesh.position);
        const { bounced, settled, contacted } = stepFoamBall(shot.mesh.position, shot.velocity, dt, this.nearby, this.ground);
        if (contacted) {
          shot.tail.copy(shot.mesh.position);
          shot.nextSightCheck = 0;
        } else {
          shot.tail.lerp(previous, 1 - Math.exp(-dt * 14));
          const offset = this.tailViewPosition.subVectors(shot.tail, shot.mesh.position).clampLength(0, TRAIL_LENGTH);
          shot.tail.copy(shot.mesh.position).add(offset);
        }
        if (settled) {
          shot.settled = true;
          shot.remaining = Math.min(shot.remaining, SETTLED_LIFE);
        }
        if (bounced && this.equipped) {
          this.flash = 0.16;
          this.reticle.setAttribute('data-impact', '');
        }
      }
      this.sizeBall(shot, camera);
      return true;
    });
    this.drawFlight(camera, dt);
    if (this.equipped) {
      const moving = !this.reducedMotion?.matches;
      const recoil = moving ? Math.max(0, (this.cooldown - 0.075) / (FIRE_COOLDOWN - 0.075)) : 0;
      const reload = moving ? Math.sin(Math.PI * this.reloading / RELOAD_TIME) : 0;
      this.viewModel.draw(this.cameraSystem.camera.projectionMatrix, recoil, reload);
    }
    if (this.flash) {
      this.flash = Math.max(0, this.flash - dt);
      if (!this.flash) this.reticle.removeAttribute('data-impact');
    }
  }

  reset() {
    this.stow();
    this.ammo = MAGAZINE;
    this.reloading = this.cooldown = this.flash = 0;
    this.reticle.removeAttribute('data-impact');
    this.reloadButton.style.removeProperty('--reload-progress');
    for (const { mesh } of this.shots) mesh.removeFromParent();
    this.shots.length = 0;
    this.drawFlight(this.cameraSystem.camera, 0);
    this.refresh();
  }

  dispose() {
    this.input.abort();
    this.canvasResize?.disconnect();
    this.reset();
    this.group.removeFromParent();
    this.ball.dispose();
    this.foam.dispose();
  }
}
