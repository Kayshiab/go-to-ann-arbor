import * as THREE from 'three/webgpu';
import { attribute, color, cos, float, mix, positionLocal, sin, smoothstep, time, uniform, uv, vec3 } from 'three/tsl';
import { TOUCH_DEVICE, TIER, XBOX } from './device-tier.js';
import { LIFT } from './ground-lifts.js';
import { golfTurfRings, layOutHoles, mowAngle } from './golf.js';
import { buildTuftGeometry } from './golf-tuft.js';
import { groundHeight, waterLevel } from './terrain.js';
import { cityUniforms, treeWind } from './tsl-materials.js';

const TILE = 4, BLADES = 4, GRID = 32, NEAR_REACH = 3;
const TIERS = { full: [96000, 1], light: [56000, 0.85], slow: [20000, 0.6] };
const GRASS = {
  green: { height: 0.005, width: 0.0007, clump: 0.006, reach: 5, share: 0.24, density: 1, lift: 0.014, dark: 0x39612a, light: 0x779744, wind: 0.00025 },
  tee: { height: 0.012, width: 0.0012, clump: 0.012, reach: 7, share: 0.18, density: 0.8, lift: 0.010, dark: 0x325b24, light: 0x779344, wind: 0.0009 },
  fairway: { height: 0.021, width: 0.0016, clump: 0.018, reach: 12, share: 0.32, density: 0.64, lift: 0.006, dark: 0x2c521f, light: 0x748e3a, wind: 0.0022 },
  rough: { height: 0.084, width: 0.0026, clump: 0.035, reach: 16, share: 0.26, density: 0.31, lift: 0, dark: 0x283f1d, light: 0x6e8637, wind: 0.009 }
};
const toRing = (flat) => Array.from({ length: flat.length / 2 }, (_, i) => ({ x: flat[2 * i], z: flat[2 * i + 1] }));
const key = (x, z) => `${x},${z}`;

function hash(x, z, salt) {
  let h = Math.imul(x, 0x1f123bb5) ^ Math.imul(z, 0x5f356495) ^ salt;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function contains(ring, x, z) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i];
    if ((a.z > z) !== (b.z > z) && x < a.x + (b.x - a.x) * (z - a.z) / (b.z - a.z)) inside = !inside;
  }
  return inside;
}

function segmentDistanceSq(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2;
}

function lineNear(line, x, z, radius) {
  for (let i = 2; i < line.length; i += 2) {
    if (segmentDistanceSq(x, z, line[i - 2], line[i - 1], line[i], line[i + 1]) <= radius * radius) return true;
  }
  return false;
}

function edgeNear(ring, x, z) {
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    if (segmentDistanceSq(x, z, ring[j].x, ring[j].z, ring[i].x, ring[i].z) <= 144) return true;
  }
  return false;
}

function regionsFor(golf) {
  return ['bunker', 'green', 'tee', 'fairway'].flatMap((surface) => {
    const field = { bunker: 'bunkers', green: 'greens', tee: 'tees', fairway: 'fairways' }[surface];
    return golf[field].map((rings) => {
      const shape = golfTurfRings(rings, surface, toRing);
      const rim = shape[0];
      return {
        surface, rim, holes: shape.slice(1),
        angle: mowAngle(rim) + (surface === 'green' ? Math.PI / 4 : 0),
        minX: Math.min(...rim.map(p => p.x)), maxX: Math.max(...rim.map(p => p.x)),
        minZ: Math.min(...rim.map(p => p.z)), maxZ: Math.max(...rim.map(p => p.z))
      };
    });
  });
}

function makeLayer(surface, style, count, reach, focus, camera, thinning, dense) {
  const geometry = buildTuftGeometry({
    blades: BLADES, rows: [0, 0.48], clumpRadius: style.clump, height: style.height,
    halfWidth: style.width, seed: 0x9d2b + Math.round(style.reach)
  });
  const roots = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('grassRoot', roots);
  const root = attribute('grassRoot', 'vec4');
  const material = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.92 });
  const cameraOffset = camera.sub(focus);
  const lengthSquared = cameraOffset.dot(cameraOffset).max(0.001);
  const nearest = focus.add(cameraOffset.mul(root.xy.sub(focus).dot(cameraOffset).div(lengthSquared).clamp(0, 1)));
  const distance = root.xy.sub(nearest).length();
  const fadeStart = dense ? Math.max(reach * 0.75, Math.min(NEAR_REACH, reach - 0.25)) : reach * 0.75;
  const coverage = float(1).sub(smoothstep(fadeStart, reach, distance));
  const ballDistance = root.xy.sub(focus).length();
  const nearBall = surface === 'rough' ? mix(float(1), smoothstep(0.06, 0.16, ballDistance), thinning) : float(1);
  // A value above one marks the second placement in each near-ball cell.
  const closeCoverage = dense ? root.z.greaterThanEqual(1)
    .select(float(1).sub(smoothstep(2.3, NEAR_REACH, ballDistance)), float(1)) : float(1);
  const visible = root.z.fract().lessThan(coverage.mul(nearBall).mul(closeCoverage)
    .mul(float(1).sub(cityUniforms.uSnow.clamp(0, 1))));
  const t = uv().y;
  const gust = sin(time.mul(1.8).add(root.x.mul(1.8)).add(root.y.mul(0.7))).mul(0.5).add(0.5);
  const wind = gust.mul(style.wind).mul(t.mul(t)).mul(treeWind.strength);
  const c = cos(root.w), s = sin(root.w);
  const windX = treeWind.dir.x.mul(c).sub(treeWind.dir.y.mul(s));
  const windZ = treeWind.dir.x.mul(s).add(treeWind.dir.y.mul(c));
  const bend = vec3(windX.mul(wind).add(t.mul(t).mul(style.height * 0.32)), 0, windZ.mul(wind));
  material.positionNode = visible.select(positionLocal.add(bend), vec3(0));
  const blade = mix(color(style.dark), color(style.light), t.mul(0.72).add(0.14));
  material.colorNode = mix(blade, mix(color(0x685a38), color(0xa3915d), t), cityUniforms.uLawnDormant);
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.name = `GolfGrass-${surface}`;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.count = 0;
  return { mesh, roots, count, reach };
}

export class GolfGrass {
  constructor(parent, data) {
    this.group = new THREE.Group();
    this.group.name = 'GolfGrass';
    parent.add(this.group);
    const settings = new URLSearchParams(globalThis.location?.search);
    const choice = settings.get('golfBlades');
    this.dense = choice !== 'base';
    this.config = choice !== '0' && !TOUCH_DEVICE && !XBOX && data && TIERS[TIER.name];
    this.reachScale = settings.get('golfBladeReach') === 'short' ? 0.8 : 1;
    this.data = data;
    this.group.visible = false;
    this.tiles = new Map();
    this.focus = uniform(new THREE.Vector2());
    this.camera = uniform(new THREE.Vector2());
    this.thinning = uniform(0);
    this.matrix = new THREE.Matrix4();
    this.scale = new THREE.Vector3();
  }

  build() {
    const [budget, scale] = this.config;
    const golf = layOutHoles(this.data);
    this.regions = regionsFor(golf);
    this.paths = golf.paths || [];
    this.layers = {};
    for (const [surface, style] of Object.entries(GRASS)) {
      const capacity = Math.floor(budget * (this.dense ? 2 : 1) * style.share / BLADES);
      const baseReach = style.reach * scale;
      const reach = NEAR_REACH + (baseReach - NEAR_REACH) * this.reachScale;
      const layer = makeLayer(surface, style, capacity, reach, this.focus, this.camera, this.thinning, this.dense);
      this.layers[surface] = layer;
      this.group.add(layer.mesh);
    }
  }

  clear() {
    this.tiles.clear();
    this.focusKey = null;
    this.group.visible = false;
    for (const layer of Object.values(this.layers || {})) layer.mesh.count = 0;
  }

  tile(tx, tz, hole, extra = false) {
    const left = tx * TILE, top = tz * TILE;
    const local = this.regions.filter(r => r.maxX >= left - 12 && r.minX <= left + TILE + 12 &&
      r.maxZ >= top - 12 && r.minZ <= top + TILE + 12);
    if (!local.length) return [];
    const paths = this.paths.filter(path => lineNear(path, left + TILE / 2, top + TILE / 2, 5));
    const result = [];
    const dense = local.some(r => r.surface === 'green' && r.maxX >= left && r.minX <= left + TILE &&
      r.maxZ >= top && r.minZ <= top + TILE);
    const resolution = dense ? GRID * 2 : GRID;
    const salt = extra ? 107 : 0;
    for (let ix = 0; ix < resolution; ix++) for (let iz = 0; iz < resolution; iz++) {
      const u = tx * resolution + ix, v = tz * resolution + iz;
      const x = left + (ix + hash(u, v, 5 + salt)) * TILE / resolution;
      const z = top + (iz + hash(u, v, 13 + salt)) * TILE / resolution;
      const region = local.find(r => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ && contains(r.rim, x, z));
      if (region && (region.surface === 'bunker' || region.holes.some(r => contains(r, x, z)))) continue;
      const surface = region?.surface || 'rough';
      if (dense && surface !== 'green' && ((ix | iz) & 1)) continue;
      const style = GRASS[surface];
      const seed = hash(u, v, 25 + salt);
      const clumps = surface === 'rough' ? 0.55 + 0.45 * Math.sin(x * 2.3) * Math.sin(z * 1.7) : 1;
      if (seed > style.density * clumps) continue;
      if (!region && (!lineNear(hole.line, x, z, 30) || !local.some(r => r.surface !== 'bunker' && edgeNear(r.rim, x, z)))) continue;
      if ((x - hole.pin[0]) ** 2 + (z - hole.pin[1]) ** 2 < 0.16 ** 2 ||
          paths.some(path => lineNear(path, x, z, 1.3))) continue;
      const ground = groundHeight(x, z), water = waterLevel(x, z);
      if (water != null && ground < water) continue;
      const baseAngle = region?.angle ?? 0;
      const bands = Math.floor((-x * Math.sin(baseAngle) + z * Math.cos(baseAngle) + 2) / 4);
      const yaw = -baseAngle + (surface === 'fairway' && bands % 2 ? Math.PI : 0) +
        (hash(u, v, 33 + salt) - 0.5) * (surface === 'rough' ? 6.28 : 1.4);
      result.push({ surface, x, y: ground + LIFT.lawn + style.lift, z, yaw,
        scale: 0.7 + hash(u, v, 42 + salt) * 0.65, fade: hash(u, v, 89 + salt) + Number(extra) });
    }
    return result;
  }

  update(ball, camera, hole, phase, lie) {
    if (!this.config) return;
    if (ball.y - groundHeight(ball.x, ball.z) > 8) {
      this.group.visible = false;
      return;
    }
    if (!this.layers) this.build();
    this.group.visible = true;
    this.focus.value.set(ball.x, ball.z);
    const dx = camera.x - ball.x, dz = camera.z - ball.z;
    const cameraScale = Math.min(1, 12 / (Math.hypot(dx, dz) || 1));
    this.camera.value.set(ball.x + dx * cameraScale, ball.z + dz * cameraScale);
    this.thinning.value = Number(phase === 'address' && lie === 'rough');
    const [cx, cz] = this.camera.value;
    const bx = Math.floor(ball.x / TILE), bz = Math.floor(ball.z / TILE);
    const nearKey = this.dense ? `:${Math.floor(ball.x)},${Math.floor(ball.z)}` : '';
    const focusKey = `${bx},${bz}:${Math.floor(cx / TILE)},${Math.floor(cz / TILE)}${nearKey}`;
    if (focusKey === this.focusKey && this.complete) return;
    this.focusKey = focusKey;
    const reach = this.layers.rough.reach + TILE * Math.SQRT2;
    const visible = [];
    for (let tx = Math.floor((Math.min(cx, ball.x) - reach) / TILE); tx <= (Math.max(cx, ball.x) + reach) / TILE; tx++) {
      for (let tz = Math.floor((Math.min(cz, ball.z) - reach) / TILE); tz <= (Math.max(cz, ball.z) + reach) / TILE; tz++) {
        const x = (tx + 0.5) * TILE, z = (tz + 0.5) * TILE;
        const distance = segmentDistanceSq(x, z, ball.x, ball.z, cx, cz);
        if (distance < reach * reach) visible.push({ tx, tz, distance, ballDistance: (x - ball.x) ** 2 + (z - ball.z) ** 2, id: key(tx, tz) });
      }
    }
    visible.sort((a, b) => a.distance - b.distance || a.ballDistance - b.ballDistance);
    visible.length = Math.min(128, visible.length);
    let builds = 0;
    const near = [];
    const tileBuffer = NEAR_REACH + Math.SQRT2;
    this.complete = true;
    for (const { tx, tz, id } of visible) {
      const x = Math.max(tx * TILE, Math.min((tx + 1) * TILE, ball.x));
      const z = Math.max(tz * TILE, Math.min((tz + 1) * TILE, ball.z));
      const close = this.dense && (x - ball.x) ** 2 + (z - ball.z) ** 2 < tileBuffer ** 2;
      let tile = this.tiles.get(id);
      if (!tile && builds < 4) {
        tile = { base: this.tile(tx, tz, hole), extra: null };
        builds++;
      }
      if (tile && close && !tile.extra && builds < 4) {
        tile.extra = this.tile(tx, tz, hole, true);
        builds++;
      }
      if (!tile || (close && !tile.extra)) this.complete = false;
      if (!tile) continue;
      this.tiles.delete(id);
      this.tiles.set(id, tile);
      if (close) near.push(tile);
    }
    while (this.tiles.size > 128) this.tiles.delete(this.tiles.keys().next().value);
    this.pack(visible, near, ball, cx, cz);
  }

  pack(visible, near, ball, cx, cz) {
    for (const layer of Object.values(this.layers)) layer.mesh.count = 0;
    const place = (tuft) => {
      const { mesh, roots, count, reach } = this.layers[tuft.surface];
      const index = mesh.count;
      if (index >= count || segmentDistanceSq(tuft.x, tuft.z, ball.x, ball.z, cx, cz) > (reach + TILE) ** 2) return;
      this.matrix.makeRotationY(tuft.yaw).scale(this.scale.setScalar(tuft.scale))
        .setPosition(tuft.x, tuft.y, tuft.z);
      mesh.setMatrixAt(index, this.matrix);
      roots.setXYZW(index, tuft.x, tuft.z, tuft.fade, tuft.yaw);
      mesh.count++;
    };
    // Include a margin for ball movement within a tile; the shader applies the exact radius.
    const close = (tuft) => (tuft.x - ball.x) ** 2 + (tuft.z - ball.z) ** 2 <= (NEAR_REACH + Math.SQRT2) ** 2;
    for (const tile of near) for (const tuft of tile.base) if (close(tuft)) place(tuft);
    for (const tile of near) for (const tuft of tile.extra || []) if (close(tuft)) place(tuft);
    const nearTiles = new Set(near);
    for (const { id } of visible) {
      const tile = this.tiles.get(id);
      if (!tile) continue;
      for (const tuft of tile.base) if (!nearTiles.has(tile) || !close(tuft)) place(tuft);
    }
    for (const { mesh, roots } of Object.values(this.layers)) {
      mesh.instanceMatrix.clearUpdateRanges();
      roots.clearUpdateRanges();
      if (!mesh.count) continue;
      mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
      roots.addUpdateRange(0, mesh.count * 4);
      mesh.instanceMatrix.needsUpdate = roots.needsUpdate = true;
    }
  }

  dispose() {
    this.clear();
    this.group.removeFromParent();
    for (const { mesh } of Object.values(this.layers || {})) {
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}
