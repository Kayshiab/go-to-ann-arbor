import * as THREE from 'three/webgpu';
import { attribute } from 'three/tsl';
import { PERSON_BONES } from './pedestrians.js';

const NUMBER_LIFE = 0.65;
const NUMBER_COUNT = 18;
const TRAIL_LIFE = 0.30;
const TRAIL_SAMPLES = 18;
const TRAIL_SAMPLE_INTERVAL = 0.015;
const IMPACT_LIFE = 0.34;
const clamp = (value) => Math.min(1, Math.max(0, value));

export function createCombatEffects(scene, canvas, isOpponent) {
  const root = new THREE.Group();
  root.name = 'CombatEffects';
  scene.add(root);

  const numberLayer = document.createElement('div');
  numberLayer.id = 'combat-numbers';
  numberLayer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(numberLayer);
  const numbers = Array.from({ length: NUMBER_COUNT }, () => {
    const element = document.createElement('span');
    element.className = 'combat-number';
    element.hidden = true;
    numberLayer.appendChild(element);
    return { element, position: new THREE.Vector3(), expires: 0, offset: 0 };
  });
  const healthBars = new Map();
  const screen = new THREE.Vector3();
  const head = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const inView = () => Math.abs(screen.x) <= 1 && Math.abs(screen.y) <= 1 && screen.z >= -1 && screen.z <= 1;
  let nextNumber = 0;
  let clock = 0;

  function damage(x, y, z, amount, rating, npc) {
    const mark = numbers[nextNumber];
    mark.offset = (nextNumber % 3 - 1) * 9;
    nextNumber = (nextNumber + 1) % NUMBER_COUNT;
    mark.position.set(x, y, z);
    mark.expires = clock + NUMBER_LIFE;
    mark.element.textContent = String(Math.ceil(amount));
    mark.element.classList.toggle('heavy', rating >= 5);
    if (!npc || npc.fighter.hp <= 0 || healthBars.has(npc)) return;
    const element = document.createElement('div');
    element.className = 'combat-enemy-health';
    element.hidden = true;
    const fill = document.createElement('span');
    element.appendChild(fill);
    numberLayer.prepend(element);
    healthBars.set(npc, { element, fill, fraction: -1 });
  }

  function updateHealthBars(camera, box, width, blindness, playerPosition) {
    for (const [npc, bar] of healthBars) {
      if (!npc.placed || !isOpponent(npc) || npc.fighter.hp <= 0) {
        bar.element.remove();
        healthBars.delete(npc);
        continue;
      }
      if (!box || !npc.rig.placed) {
        bar.element.hidden = true;
        continue;
      }
      npc.rig.boneTransform(PERSON_BONES.HEAD, head, rotation);
      if (blindness > 0.7 && head.distanceTo(playerPosition) > 2.15) {
        bar.element.hidden = true;
        continue;
      }
      screen.copy(head);
      screen.y += 0.3 * npc.rig.s;
      screen.applyMatrix4(camera.matrixWorldInverse);
      const behindCamera = screen.z >= 0;
      screen.applyMatrix4(camera.projectionMatrix);
      bar.element.hidden = behindCamera || !inView();
      if (bar.element.hidden) continue;
      const x = box.left + (screen.x * 0.5 + 0.5) * width;
      const y = box.top + (0.5 - screen.y * 0.5) * box.height;
      bar.element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      const fraction = clamp(npc.fighter.hp / npc.fighter.type.hp);
      if (fraction !== bar.fraction) {
        bar.fraction = fraction;
        bar.fill.style.transform = `scaleX(${fraction})`;
      }
    }
  }

  function updateNumbers(camera, box, width, blindness, playerPosition) {
    for (const mark of numbers) {
      if (!mark.expires) continue;
      const remaining = mark.expires - clock;
      if (remaining <= 0) mark.expires = 0;
      if (!box || remaining <= 0 || (blindness > 0.7 && mark.position.distanceTo(playerPosition) > 2.15)) {
        mark.element.hidden = true;
        continue;
      }
      screen.copy(mark.position).project(camera);
      if (!inView()) {
        mark.element.hidden = true;
        continue;
      }
      const age = 1 - remaining / NUMBER_LIFE;
      const x = box.left + (screen.x * 0.5 + 0.5) * width + mark.offset;
      const y = box.top + (0.5 - screen.y * 0.5) * box.height - age * 38;
      const scale = 1 + 0.18 * Math.max(0, 1 - age * 6);
      mark.element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%) scale(${scale})`;
      mark.element.style.opacity = String(clamp((1 - age) * 2.2));
      mark.element.hidden = false;
    }
  }

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.77, 1, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })
  );
  ring.name = 'SlamImpactRing';
  ring.visible = false;
  root.add(ring);
  let impactUntil = 0, impactSize = 0;

  function groundImpact(x, y, z, radius, color) {
    ring.position.set(x, y + 0.045, z);
    ring.material.color.setHex(color);
    impactSize = radius;
    impactUntil = clock + IMPACT_LIFE;
  }

  function slam(x, y, z, weapon, charge) {
    const sword = weapon === 'sword';
    groundImpact(x, y, z, (sword ? 1.47 : 1.85) * (0.86 + charge * 0.14), sword ? 0x9cecff : 0xffcd83);
  }

  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(TRAIL_SAMPLES * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const opacity = new THREE.BufferAttribute(new Float32Array(TRAIL_SAMPLES * 2), 1).setUsage(THREE.DynamicDrawUsage);
  const indices = [];
  for (let i = 0; i < (TRAIL_SAMPLES - 1) * 2; i += 2) indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('trailOpacity', opacity);
  geometry.setIndex(indices);
  geometry.setDrawRange(0, 0);
  const ribbonMaterial = new THREE.MeshBasicNodeMaterial({ color: 0x90ecff, transparent: true,
    side: THREE.DoubleSide, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
  ribbonMaterial.opacityNode = attribute('trailOpacity', 'float');
  const ribbon = new THREE.Mesh(geometry, ribbonMaterial);
  ribbon.name = 'SwordSweepTrail';
  ribbon.frustumCulled = false;
  ribbon.visible = false;
  root.add(ribbon);

  const samples = Array.from({ length: TRAIL_SAMPLES }, () => ({
    inner: new THREE.Vector3(), outer: new THREE.Vector3(), expires: 0
  }));
  let nextSample = 0, sampleCount = 0, nextSampleAt = 0, sweeping = false, loaded = false;
  const previous = { inner: new THREE.Vector3(), outer: new THREE.Vector3() };

  function addSample(inner, outer) {
    const sample = samples[nextSample];
    sample.inner.copy(inner);
    sample.outer.copy(outer);
    sample.expires = clock + TRAIL_LIFE;
    nextSample = (nextSample + 1) % TRAIL_SAMPLES;
    sampleCount = Math.min(TRAIL_SAMPLES, sampleCount + 1);
  }

  function updateRibbon(weaponRoot, rig) {
    const pose = rig.combatPose;
    const swing = weaponRoot.visible && (pose?.stickMode === 'sword' || pose?.stickMode === 'overhead');
    const inSweep = !!(swing && pose.sweeping);
    if (inSweep && !sweeping) {
      sampleCount = 0;
      nextSampleAt = 0;
      if (loaded) addSample(previous.inner, previous.outer);
    }
    if (swing) {
      previous.inner.copy(weaponRoot.position).addScaledVector(rig.trialStickDirection, 0.36 * rig.s);
      previous.outer.copy(weaponRoot.position).addScaledVector(rig.trialStickDirection, 1.21 * rig.s);
      if ((inSweep && clock >= nextSampleAt) || (sweeping && pose.swing === 1)) {
        addSample(previous.inner, previous.outer);
        nextSampleAt = clock + TRAIL_SAMPLE_INTERVAL;
      }
    }
    sweeping = inSweep;
    loaded = !!(swing && pose.swing === 0);

    let written = 0;
    for (let i = sampleCount; i > 0; i--) {
      const sample = samples[(nextSample - i + TRAIL_SAMPLES) % TRAIL_SAMPLES];
      if (sample.expires <= clock) continue;
      const remaining = clamp((sample.expires - clock) / TRAIL_LIFE);
      const vertex = written++ * 2;
      positions.setXYZ(vertex, sample.inner.x, sample.inner.y, sample.inner.z);
      positions.setXYZ(vertex + 1, sample.outer.x, sample.outer.y, sample.outer.z);
      opacity.setX(vertex, remaining * 0.23);
      opacity.setX(vertex + 1, remaining * 0.88);
    }
    sampleCount = written;
    ribbon.visible = written >= 2;
    if (ribbon.visible) {
      positions.needsUpdate = opacity.needsUpdate = true;
      geometry.setDrawRange(0, (written - 1) * 6);
    }
  }

  function update(dt, camera, { split, showNumbers, blindness, playerPosition, weaponRoot, rig }) {
    clock += dt;
    const hasNumbers = numbers.some((mark) => mark.expires > 0);
    const box = showNumbers && (healthBars.size || hasNumbers) ? canvas.getBoundingClientRect() : null;
    const width = box ? (split ? box.width * 0.5 : box.width) : 0;
    if (box) camera.updateMatrixWorld();
    updateHealthBars(camera, box, width, blindness, playerPosition);
    if (hasNumbers) updateNumbers(camera, box, width, blindness, playerPosition);
    updateRibbon(weaponRoot, rig);
    const remaining = (impactUntil - clock) / IMPACT_LIFE;
    ring.visible = remaining > 0;
    if (ring.visible) {
      ring.scale.setScalar(impactSize * (0.32 + 0.68 * (1 - remaining ** 2)));
      ring.material.opacity = 0.82 * remaining ** 1.4;
    }
  }

  function clear() {
    impactUntil = sampleCount = 0;
    sweeping = loaded = ring.visible = ribbon.visible = false;
    for (const mark of numbers) {
      mark.expires = 0;
      mark.element.hidden = true;
    }
    for (const bar of healthBars.values()) bar.element.remove();
    healthBars.clear();
  }

  return { root, update, damage, slam, groundImpact, clear,
    dispose() {
      numberLayer.remove();
      root.removeFromParent();
      ring.geometry.dispose();
      ring.material.dispose();
      geometry.dispose();
      ribbonMaterial.dispose();
    } };
}
