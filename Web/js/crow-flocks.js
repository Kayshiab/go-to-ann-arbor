import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, cos, fract, max, mix, positionLocal, sin, smoothstep, uniform, vec3 } from 'three/tsl';
import { CROW_STEP, createFlockMotion, crowActivity } from './crow-flock-motion.js';

// The evening staging sites are over Central Campus, the Forest Hill Cemetery side of the Arb,
// and Kerrytown. Their flight envelopes leave room above the footpaths, campus roofs and tree crowns.
const SITES = [
  { name: 'Central Campus', x: 855, z: 15, rx: 100, rz: 104, altitude: 75, day: 0.13, dusk: 0.68, phase: 3.7, seed: 19847 },
  { name: 'Forest Hill', x: 1570, z: 190, rx: 106, rz: 77, altitude: 53, day: 0.10, dusk: 0.23, phase: 0.8, seed: 84637 },
  { name: 'Kerrytown', x: 5, z: -322, rx: 67, rz: 86, altitude: 63, day: 0.08, dusk: 0.09, phase: 2.6, seed: 18561 }
];
const ACTIVE_RANGE = 820;
const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const rotateZ = (p, a) => vec3(p.x.mul(cos(a)).sub(p.y.mul(sin(a))), p.x.mul(sin(a)).add(p.y.mul(cos(a))), p.z);

export function crowPopulation(value, tierLimit) {
  return /^\d+$/.test(value ?? '') ? Math.min(3072, Number(value)) : tierLimit;
}

// Metres, facing +z. The ribs give the belly and head volume, while the wing and tail
// outlines carry the silhouette at street distance. Each outer wing has five primary tips.
function crowGeometry() {
  const points = [], colors = [], wings = [], faces = [];
  const color = new THREE.Color();
  const vertex = (x, y, z, ink, wing = 0) => {
    const index = wings.length;
    points.push(x, y, z);
    color.setHex(ink);
    colors.push(color.r, color.g, color.b);
    wings.push(wing);
    return index;
  };
  const ribColors = [0x303642, 0x222732, 0x151821, 0x11131b, 0x151821, 0x222732];
  const ribs = [
    [-0.143, 0.006, 0.024, 0.026],
    [-0.060, -0.010, 0.068, 0.067],
    [0.064, -0.006, 0.062, 0.061],
    [0.127, 0.034, 0.040, 0.048],
    [0.173, 0.047, 0.031, 0.031]
  ];
  for (const [z, y, w, h] of ribs) {
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6;
      vertex(Math.sin(a) * w, y + Math.cos(a) * h, z, ribColors[i]);
    }
  }
  for (let j = 1; j < ribs.length; j++) {
    for (let i = 0; i < 6; i++) {
      const a = (j - 1) * 6 + i, b = (j - 1) * 6 + (i + 1) % 6;
      faces.push(a, b, a + 6, b, b + 6, a + 6);
    }
  }
  const rump = vertex(0, 0.002, -0.172, 0x171c25);
  const beak = vertex(0, 0.026, 0.237, 0x151921);
  const last = (ribs.length - 1) * 6;
  for (let i = 0; i < 6; i++) faces.push(rump, (i + 1) % 6, i, last + i, last + (i + 1) % 6, beak);

  function fan(center, outline, side, centerColor, edgeColor) {
    const pivot = vertex(center[0] * (side || 1), center[1], center[2], centerColor, side);
    const edge = outline.map(([x, y, z]) => vertex(x * (side || 1), y, z, edgeColor, side));
    for (let i = 0; i < edge.length; i++) faces.push(pivot, edge[i], edge[(i + 1) % edge.length]);
  }
  fan([0, 0.008, -0.19], [
    [-0.031, 0.013, -0.123], [0.031, 0.013, -0.123], [0.072, -0.003, -0.258],
    [0.042, -0.006, -0.282], [0, -0.008, -0.288], [-0.042, -0.006, -0.282], [-0.072, -0.003, -0.258]
  ], 0, 0x272c36, 0x191d27);
  const outline = [
    [0.047, 0.011, 0.081], [0.207, 0.035, 0.108], [0.304, 0.033, 0.086],
    [0.479, 0.022, 0.053], [0.453, 0.014, 0.026], [0.536, 0.012, 0.009],
    [0.478, 0.008, -0.014], [0.516, 0.003, -0.035], [0.441, 0.004, -0.048],
    [0.474, 0.002, -0.073], [0.397, 0.007, -0.083], [0.410, 0.008, -0.108],
    [0.305, 0.014, -0.122], [0.199, 0.015, -0.133], [0.047, 0.004, -0.083]
  ];
  for (const side of [-1, 1]) fan([0.244, 0.051, -0.014], outline, side, 0x333949, 0x181c27);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('crowInk', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('crowWing', new THREE.Float32BufferAttribute(wings, 1));
  geometry.setIndex(faces);
  return geometry;
}

function crowMaterial(time, light) {
  const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  const pos = positionLocal;
  const origin = attribute('crowOrigin', 'vec4');
  const pose = attribute('crowPose', 'vec4');
  const wing = attribute('crowWing', 'float');
  material.colorNode = attribute('crowInk', 'vec3').mul(light);
  material.positionNode = Fn(() => {
    // Each bird has its own stroke rate and rhythm. A delayed wrist and swept tips soften the upstroke.
    const seed = pose.w;
    const stroke = time.mul(mix(2.75, 3.95, fract(seed.mul(19.71)))).add(seed.mul(13.7)).mul(TAU);
    const glide = sin(time.mul(mix(0.84, 1.51, fract(seed.mul(32.83)))).add(seed.mul(54)));
    const effort = mix(0.05, 1, smoothstep(-0.76, -0.24, glide));
    const beat = sin(stroke).mul(0.91).add(sin(stroke.mul(2)).mul(0.12)).mul(effort).add(0.12);
    const wrist = sin(stroke.sub(0.83)).mul(0.52).mul(effort).sub(0.09);
    const tips = max(abs(pos.x).sub(0.249), 0).mul(wing);
    const tipX = pos.x.add(tips.mul(cos(wrist).sub(1)));
    const tipY = pos.y.add(tips.mul(sin(wrist.mul(wing))));
    const tipZ = pos.z.sub(abs(tips).mul(sin(stroke.sub(0.46)).mul(0.5).add(0.5)).mul(effort).mul(0.34));
    const shoulder = wing.mul(0.052);
    const local = rotateZ(vec3(tipX.sub(shoulder), tipY, tipZ), beat.mul(wing)).add(vec3(shoulder, 0, 0));

    const rolled = rotateZ(local, pose.z);
    const pitchSin = sin(pose.y), pitchCos = cos(pose.y);
    const up = rolled.y.mul(pitchCos).add(rolled.z.mul(pitchSin));
    const forward = rolled.z.mul(pitchCos).sub(rolled.y.mul(pitchSin));
    const yawSin = sin(pose.x), yawCos = cos(pose.x);
    return origin.xyz.add(vec3(rolled.x.mul(yawCos).add(forward.mul(yawSin)), up,
      forward.mul(yawCos).sub(rolled.x.mul(yawSin))).mul(origin.w));
  })();
  return material;
}

function createSite(group, site, limit, shape, material, groundHeight) {
  let ground = -Infinity;
  for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
    ground = Math.max(ground, groundHeight(site.x + x * (site.rx + 45), site.z + z * (site.rz + 45)));
  }
  const y = ground + site.altitude;
  const geo = new THREE.InstancedBufferGeometry().copy(shape);
  const origin = new THREE.InstancedBufferAttribute(new Float32Array(limit * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const pose = new THREE.InstancedBufferAttribute(new Float32Array(limit * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('crowOrigin', origin);
  geo.setAttribute('crowPose', pose);
  geo.instanceCount = 0;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(site.x, y, site.z), 200);
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = `Crow flock · ${site.name}`;
  mesh.visible = false;
  group.add(mesh);
  return { ...site, y, limit, mesh, origin, pose, motion: createFlockMotion({ ...site, y }, limit), active: false };
}

function drawSite(site, fraction) {
  const { birds } = site.motion;
  const { mesh, origin, pose } = site;
  let count = 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const b of birds) {
    if (b.life < 0.025) continue;
    const x = lerp(b.px, b.x, fraction), y = lerp(b.py, b.y, fraction), z = lerp(b.pz, b.z, fraction);
    const vx = lerp(b.pvx, b.vx, fraction), vy = lerp(b.pvy, b.vy, fraction), vz = lerp(b.pvz, b.vz, fraction);
    const scale = b.scale * b.life * b.life * (3 - 2 * b.life);
    origin.setXYZW(count, x, y, z, scale);
    pose.setXYZW(count, Math.atan2(vx, vz), Math.atan2(vy, Math.hypot(vx, vz)), lerp(b.lastRoll, b.roll, fraction), b.phase);
    count++;
    minX = Math.min(minX, x); minY = Math.min(minY, y); minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); maxZ = Math.max(maxZ, z);
  }
  mesh.geometry.instanceCount = count;
  mesh.visible = count > 0;
  if (!count) return;
  const bounds = mesh.geometry.boundingSphere;
  bounds.center.set((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5);
  bounds.radius = 1 + 0.5 * Math.hypot(maxX - minX, maxY - minY, maxZ - minZ);
  for (const buffer of [origin, pose]) {
    buffer.clearUpdateRanges();
    buffer.addUpdateRange(0, count * 4);
    buffer.needsUpdate = true;
  }
}

const near = (view, site, range) => view && (view.x - site.x) ** 2 + (view.y - site.y) ** 2 + (view.z - site.z) ** 2 < range * range;

export function createCrowFlocks(group, cap, groundHeight) {
  group.name = 'American crow flocks';
  if (!cap) return { setTime() {}, update() {} };
  const time = uniform(0), light = uniform(1);
  const material = crowMaterial(time, light);
  const shape = crowGeometry();
  const sites = [];
  let share = 0, allocated = 0;
  for (const site of SITES) {
    share += site.dusk;
    const total = Math.round(cap * share);
    if (total > allocated) sites.push(createSite(group, site, total - allocated, shape, material, groundHeight));
    allocated = total;
  }
  shape.dispose();
  let activity = { day: 0, dusk: 0 };
  let elapsed = 0, remainder = 0;

  function update(dt, view, secondView, nightFactor = 0) {
    elapsed += dt;
    remainder += dt;
    const steps = Math.floor(remainder / CROW_STEP);
    remainder -= steps * CROW_STEP;
    const fraction = remainder / CROW_STEP;
    const stepTime = elapsed - remainder - steps * CROW_STEP;
    time.value = elapsed;
    light.value = 1 - nightFactor * 0.68;

    for (const site of sites) {
      const { mesh, motion } = site;
      const range = ACTIVE_RANGE + (site.active ? 110 : 0);
      const withinReach = near(view, site, range) || near(secondView, site, range);
      const passing = 0.76 + 0.24 * Math.sin(elapsed * 0.041 + site.phase);
      const target = Math.min(site.limit, Math.round(lerp(cap * site.day * activity.day * passing, site.limit, activity.dusk)));
      if (!withinReach) {
        if (site.active) {
          motion.reset(stepTime, 0, activity.dusk);
          mesh.visible = false;
          mesh.geometry.instanceCount = 0;
        }
        site.active = false;
        continue;
      }
      if (!site.active) {
        motion.reset(stepTime, target, activity.dusk);
        site.active = true;
      }
      if (!motion.birds.length && !target) continue;
      for (let i = 1; i <= steps; i++) motion.step(stepTime + i * CROW_STEP, target, activity.dusk);
      drawSite(site, fraction);
    }
  }

  return { setTime(preset, now, sun) { activity = crowActivity(preset, now, sun); }, update };
}
