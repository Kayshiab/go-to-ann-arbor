import * as THREE from 'three/webgpu';
import { attributeArray, uniform, time, sin, fract, smoothstep } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stadiumGround } from './terrain.js';
import { STADIUM, N, radiiAt, FIELD_Y, WALL_TOP, SEAT_TOP, AISLE_IN, CONCOURSE } from './stadium-shape.js';
import { buildPersonGeometry, createPersonMaterial, PersonRig, PERSON_STYLE } from './pedestrians.js';
import { cityUniforms } from './tsl-materials.js';
import { TIER } from './device-tier.js';

// Fight Night at the Big House, layer 2: the crowd (docs/fight-night.md). Fans in the lower bowl along both sidelines,
// closest to the ring, and on folding chairs round it on the field; the end zones and the upper deck stay empty.
// Each fan is posed once, seated and cheering (pedestrians.js PersonRig.perch), into two pose buffers; the GPU moves
// each between the two by one excitement value, so 5,000 people cost two draws and nothing per frame on the CPU.

// How many fans, all told (fewer on a phone, a slow computer or the Xbox: device-tier.js)
const CROWD_SIZE = 5000;
// The show calls cheer() at its entrances, knockdowns and finish; leave the old demo timer off.
const AUTO_MOMENTS = false;

const ROWS = 72, AISLE_EVERY = 6;            // as landmarks.js builds the stands
const SEAT_GAP = 0.55;                        // a fan's width along a bench
const EMPTY = 0.08;                           // seats left empty here and there, so it doesn't look copy-pasted
const RINGSIDE = [10, 11.2, 12.4, 13.6];      // the folding chairs' rows: their distance from the ring's middle
const CHAIR_GAP = 0.62, RAMP_HALF = 2.6;      // and the aisle left for the ramp (fight-night-arena.js)

// the town's seated walkers' pose (pedestrian-system.js SIT_POSE), and standing up: both arms up, or clapping
const SIT = (hipY) => ({ hip: [0, hipY, -0.04], shoulder: [0, hipY + 0.52, -0.1], hand: [0.16, hipY + 0.13, 0.3],
  foot: [0.13, 0.07, Math.min(0.5, 0.2 + hipY * 0.62)], standing: false });
const ARMS_UP = { hip: [0, 0.95, 0], shoulder: [0, 1.45, 0.03], hand: [0.2, 1.9, 0.15],
  hands: [[0.26, 1.98, 0.14], [-0.26, 1.98, 0.14]], foot: [0.12, 0.07, 0.08], standing: true };
const CLAP = { hip: [0, 0.95, 0], shoulder: [0, 1.45, 0.04], hand: [0.05, 1.32, 0.3],
  hands: [[0.04, 1.34, 0.32], [-0.04, 1.34, 0.32]], foot: [0.12, 0.07, 0.08], standing: true };

// a seeded random, so the crowd sits the same way every time
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The excitement the fans react to: 0 settled .. 1 everyone up
const crowd = { built: false, level: 0.06, peak: 0, holdUntil: 0, clock: 0, nextMoment: 20, x: STADIUM.cx, y: 0, z: STADIUM.cz };
const uExcite = uniform(0.06);

// A big moment: the crowd rises to `strength` (0..1) and stays up `hold` seconds, then sits back down
function cheer(strength = 1, hold = 4) {
  crowd.peak = Math.max(crowd.peak, Math.min(1, strength));
  crowd.holdUntil = Math.max(crowd.holdUntil, crowd.clock + hold);
}

// Whether the fans are in (fight-night-play.js, from the evening's schedule: fight-night-schedule.js); out of
// hours the stands are empty and quiet
crowd.open = true;
function setCrowdOpen(on) { crowd.open = !!on; }

// For the sound (audio-outdoors.js): where the crowd is and how loud it's getting, or null before it's built or
// while the arena is shut
function fightCrowdSound() {
  return crowd.built && crowd.open ? { x: crowd.x, y: crowd.y, z: crowd.z, excitement: crowd.level } : null;
}

// The seats: [x, y, z (world, the fan's feet), yaw (facing), hipY (seat over feet)], nearest the field first
function bowlSeats(G, target, rand) {
  const seats = [];
  const { cx, cz } = STADIUM;
  for (let k = 0; k < N; k++) {
    if (k % AISLE_EVERY === 0) continue; // the aisle
    const a0 = (k / N) * Math.PI * 2, a1 = ((k + 1) / N) * Math.PI * 2, am = (a0 + a1) / 2;
    // along the sidelines only (rays toward +x and -x), between about the goal lines
    const [rIn] = radiiAt(am);
    if (Math.abs(Math.sin(am)) * rIn > 46 || Math.abs(Math.cos(am)) < 0.45) continue;
    const [i0, o0] = radiiAt(a0), [i1, o1] = radiiAt(a1);
    for (let row = 1; row < ROWS * 0.45; row++) {
      // this row's tread (the bench) spans radius ra..rb at height yb; the fan's feet rest on the row below, at ya
      const t0 = row / ROWS, t1 = (row + 1) / ROWS;
      const ya = WALL_TOP + (SEAT_TOP - WALL_TOP) * t0, yb = WALL_TOP + (SEAT_TOP - WALL_TOP) * t1;
      const s = (i0 + i1) / 2 + AISLE_IN, e = (o0 + o1) / 2 - CONCOURSE;
      const ra = s + (e - s) * t0;
      const arc = ra * (a1 - a0), n = Math.max(1, Math.floor(arc / SEAT_GAP));
      for (let j = 0; j < n; j++) {
        if (rand() < EMPTY) continue;
        const a = a0 + (a1 - a0) * (j + 0.5 + (rand() - 0.5) * 0.25) / n, r = ra + 0.27;
        const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        seats.push({ row, x, y: G + ya, z, yaw: Math.atan2(target.x - x, target.z - z), hipY: yb - ya + 0.05 });
      }
    }
  }
  seats.sort((p, q) => p.row - q.row || p.x - q.x);
  return seats;
}

function ringsideSeats(turf, rand) {
  const P = STADIUM.pitch, yaw0 = Math.PI / 2 - P.angle, cs = Math.cos(yaw0), sn = Math.sin(yaw0);
  const seats = [];
  for (const d of RINGSIDE) {
    const per = Math.floor((2 * d) / CHAIR_GAP);
    for (let side = 0; side < 4; side++) {
      for (let j = 0; j < per; j++) {
        const u = -d + (j + 0.5) * (2 * d) / per;
        // the arena's frame: x across the field, z along it, -z the ramp's side
        const [lx, lz] = [[u, -d], [d, u], [-u, d], [-d, -u]][side];
        if (lz < 0 && Math.abs(lx) < RAMP_HALF) continue; // the ramp's aisle
        if (rand() < EMPTY * 0.5) continue;
        const x = P.cx + lx * cs + lz * sn, z = P.cz - lx * sn + lz * cs;
        seats.push({ x, y: turf, z, yaw: Math.atan2(P.cx - x, P.cz - z), hipY: 0.47, chair: true });
      }
    }
  }
  return seats;
}

// A folding chair: seat, back and four legs, its front toward +z
function chairGeometry() {
  const parts = [
    new THREE.BoxGeometry(0.44, 0.035, 0.42).translate(0, 0.45, 0),
    new THREE.BoxGeometry(0.44, 0.36, 0.03).translate(0, 0.7, -0.21),
    ...[[-0.2, -0.19], [0.2, -0.19], [-0.2, 0.19], [0.2, 0.19]].map(([x, z]) => new THREE.BoxGeometry(0.025, 0.45, 0.025).translate(x, 0.225, z)),
    ...[-0.2, 0.2].map((x) => new THREE.BoxGeometry(0.025, 0.42, 0.025).translate(x, 0.66, -0.21))
  ];
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return g;
}

function buildFightNightCrowd(group) {
  const G = stadiumGround();
  const P = STADIUM.pitch;
  const turf = G + FIELD_Y + 0.03;
  const scale = TIER.people >= 0.75 ? 1 : Math.max(0.2, TIER.people * 2);
  const total = Math.round(CROWD_SIZE * scale);
  const rand = rng(0xf16117);
  const ring = ringsideSeats(turf, rand).slice(0, Math.round(total * 0.12));
  const bowl = bowlSeats(G, { x: P.cx, z: P.cz }, rand).slice(0, total - ring.length);
  crowd.y = turf + 8;
  crowd.x = P.cx; crowd.z = P.cz;

  const root = new THREE.Object3D();
  const night = smoothstep(0.7, 1.45, cityUniforms.uInteriorGlow);
  // each fan's own: when they get up (some at the first cheer, some only for the biggest), and their sway
  const hash = (info, salt) => fract(sin(info.x.add(salt).mul(12.9898)).mul(43758.5453));
  const blend = (info) => {
    const th = hash(info, 7.0).mul(0.6).add(0.08);
    return smoothstep(th, th.add(0.22), uExcite);
  };
  const sway = (info) => sin(time.mul(hash(info, 13.0).mul(0.7).add(1.1)).add(hash(info, 19.0).mul(6.283)))
    .mul(uExcite.mul(0.05).add(0.022));

  const makeLevel = (seats, detail, name) => {
    if (!seats.length) return null;
    let stride = 0, sitData = null, upData = null;
    seats.forEach((s, i) => {
      const female = rand() < 0.45;
      const rig = new PersonRig({ seed: rand() * 1000, scale: 0.92 + rand() * 0.14, female, girth: 0.9 + rand() * 0.25,
        hair: female ? 0.4 + rand() * 0.6 : rand() * 0.45 });
      // dressed for a night out, about a third in maize or Michigan blue
      rig.setStyle((rand() < 0.34 ? PERSON_STYLE.MAIZE_BLUE : 0) + PERSON_STYLE.CASUAL);
      if (!stride) {
        stride = rig.pose.length;
        sitData = new Float32Array(stride * seats.length);
        upData = new Float32Array(stride * seats.length);
      }
      root.position.set(s.x, s.y, s.z);
      root.rotation.set(0, s.yaw, 0);
      root.updateMatrixWorld(true);
      rig.perch(root, SIT(s.hipY));
      sitData.set(rig.pose, i * stride);
      rig.perch(root, rand() < 0.6 ? ARMS_UP : CLAP);
      upData.set(rig.pose, i * stride);
    });
    const buffer = (data) => {
      const b = attributeArray(data.length / 4, 'vec4').setPBO(true).toReadOnly();
      b.value.array.set(data);
      b.value.needsUpdate = true;
      return b;
    };
    const sitPose = buffer(sitData), upPose = buffer(upData);
    const mat = createPersonMaterial(sitPose, detail, { blendPose: upPose, blend, sway });
    // lit by the arena at night (no real lights: fight-night-arena.js)
    mat.emissiveNode = mat.colorNode.mul(night.mul(0.28));
    const mesh = new THREE.Mesh(buildPersonGeometry(detail), mat);
    mesh.name = name;
    mesh.count = seats.length;
    // (its geometry's bounds are one person's at the origin: each section is culled by its own sphere in update())
    mesh.frustumCulled = false;
    mesh.castShadow = false; // (thousands of bodies drawn again in each shadow cascade cost more than they show)
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    const sphere = new THREE.Sphere().setFromPoints(seats.map((p) => new THREE.Vector3(p.x, p.y + 1, p.z)));
    sphere.radius += 1.5;
    return { mesh, sphere };
  };
  // the stands in four sections (west and east, north and south of midfield), each drawn only when the camera can
  // see it; ringside as one
  const quarter = (wx, sz) => bowl.filter((p) => (p.x < P.cx) === wx && (p.z < P.cz) === sz);
  const sections = [makeLevel(ring, 1, 'FightNightRingside'),
    ...[[true, true], [true, false], [false, true], [false, false]].map(([wx, sz], i) => makeLevel(quarter(wx, sz), 0, `FightNightCrowd${i}`))
  ].filter(Boolean);
  const frustum = new THREE.Frustum(), viewProj = new THREE.Matrix4();

  // the folding chairs under the ringside fans
  if (ring.length) {
    const chairs = new THREE.InstancedMesh(chairGeometry(), new THREE.MeshStandardNodeMaterial({ color: 0x2a2d33, metalness: 0.5, roughness: 0.45 }), ring.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
    ring.forEach((s, i) => chairs.setMatrixAt(i, m4.compose(v.set(s.x, s.y, s.z), q.setFromAxisAngle(up, s.yaw), one)));
    chairs.instanceMatrix.needsUpdate = true;
    chairs.computeBoundingSphere();
    chairs.name = 'FightNightChairs';
    chairs.receiveShadow = true;
    chairs.userData.cullDistance = 450;
    group.add(chairs);
  }
  crowd.built = true;
  console.info(`[fight-night] the crowd: ${bowl.length} in the stands, ${ring.length} ringside (CROWD_SIZE ${CROWD_SIZE}, ${TIER.name} tier)`);

  // Each frame: the excitement eased toward its target (up fast, down slow), a big moment now and then until the
  // show calls cheer(), and the crowd hidden from far across town
  function update(dt, camera) {
    crowd.clock += dt;
    if (AUTO_MOMENTS && crowd.clock > crowd.nextMoment) {
      cheer(0.55 + Math.random() * 0.45, 3 + Math.random() * 3);
      crowd.nextMoment = crowd.clock + 35 + Math.random() * 35;
    }
    if (crowd.clock > crowd.holdUntil) crowd.peak = 0;
    const target = Math.max(0.06, crowd.peak);
    const tau = target > crowd.level ? 0.5 : 2.2;
    crowd.level += (target - crowd.level) * (1 - Math.exp(-dt / tau));
    uExcite.value = crowd.level;
    if (camera) {
      const far = !crowd.open || Math.hypot(camera.position.x - crowd.x, camera.position.z - crowd.z) > 1400;
      if (!far) frustum.setFromProjectionMatrix(viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const s of sections) s.mesh.visible = !far && frustum.intersectsSphere(s.sphere);
    }
  }
  return { update, cheer };
}

export { buildFightNightCrowd, cheer, fightCrowdSound, setCrowdOpen, CROWD_SIZE };
