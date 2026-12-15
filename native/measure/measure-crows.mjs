// Time the production flock update and instance packing at 60 Hz, without a browser.
// Run from the repository root with Node 22.15 or newer.
import { registerHooks } from 'node:module';
import { performance } from 'node:perf_hooks';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';

const web = new URL('../../Web/', import.meta.url);
const three = new URL('three-fork/three.webgpu.js', web).href;
const tsl = new URL('three-fork/three.tsl.js', web).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three/webgpu') return { url: three, shortCircuit: true };
    if (specifier === 'three/tsl') return { url: tsl, shortCircuit: true };
    return next(specifier, context);
  }
});
const { Group } = await import(three);
const { createCrowFlocks, crowPopulation } = await import(new URL('js/crow-flocks.js', web));
const { crowActivity } = await import(new URL('js/crow-flock-motion.js', web));

const elevation = gunzipSync(readFileSync(new URL('data/elevation.bin.gz', web)));
const [x0, z0, gridStep, cols, , base] = Array.from({ length: 6 }, (_, i) => elevation.readFloatLE(4 + i * 4));
const ground = (x, z) => {
  const ix = Math.round((x - x0) / gridStep), iz = Math.round((z - z0) / gridStep);
  return base + elevation.readUInt16LE(28 + (iz * cols + ix) * 2) * 0.01;
};
const campus = { x: 845, y: 42, z: 242 };
const mainStreet = { x: -23, y: 32, z: 228 };
const outside = { x: 0, y: 10, z: 6000 };
const dt = 1 / 60;
const counts = group => group.children.map(mesh => mesh.geometry.instanceCount);
const total = group => counts(group).reduce((sum, n) => sum + n, 0);

assert.equal(crowPopulation('0', 640), 0);
assert.equal(crowPopulation('9000', 640), 3072);
assert.equal(crowPopulation('-1', 640), 640);
const sun = { rise: 0, set: 12 * 3600000 };
assert.equal(crowActivity('now', sun.rise, sun).dusk, 0);
assert.equal(crowActivity('now', sun.set, sun).dusk, 1);
assert.deepEqual(crowActivity('now', sun.set + 3600000, sun), { day: 0, dusk: 0 });

function measure(cap) {
  const group = new Group();
  const flocks = createCrowFlocks(group, cap, ground);
  flocks.setTime('golden');
  // Both views are supplied so even the outlying site stays active. This measures the city-wide cap.
  for (let frame = 0; frame < 480; frame++) flocks.update(dt, campus, mainStreet, 0);
  assert.equal(total(group), cap, 'the dusk population reaches the requested cap');
  const times = [];
  for (let frame = 0; frame < 3600; frame++) {
    const start = performance.now();
    flocks.update(dt, campus, mainStreet, 0);
    times.push(performance.now() - start);
  }
  const distribution = counts(group);
  const triangles = group.children.reduce((sum, o) => sum + o.geometry.index.count * o.geometry.instanceCount / 3, 0);
  times.sort((a, b) => a - b);
  const percentile = p => +times[Math.floor(p * times.length)].toFixed(3);
  const result = {
    cap, distribution, triangles,
    meanMs: +(times.reduce((sum, ms) => sum + ms, 0) / times.length).toFixed(3),
    medianMs: percentile(0.5), p95Ms: percentile(0.95), p99Ms: percentile(0.99)
  };

  if (cap > 0) {
    for (const mesh of group.children) {
      const geometry = mesh.geometry;
      for (const key of ['crowOrigin', 'crowPose']) {
        const data = geometry.attributes[key].array.subarray(0, geometry.instanceCount * 4);
        assert.ok(data.every(Number.isFinite), 'every active instance has a finite pose');
      }
      assert.ok(geometry.boundingSphere.radius < 260, 'flock stays in its flight envelope');
    }
    flocks.update(dt, outside, null, 0);
    assert.equal(total(group), 0, 'out-of-range sites submit zero birds');
    flocks.update(dt, outside, campus, 0);
    assert.ok(total(group) > 0, 'the second view activates its nearby sites');
    flocks.setTime('midnight');
    for (let frame = 0; frame < 240; frame++) flocks.update(dt, campus, mainStreet, 0.86);
    assert.equal(total(group), 0, 'birds clear after the night transition');
    flocks.setTime('midday');
    for (let frame = 0; frame < 360; frame++) flocks.update(dt, campus, mainStreet, 0);
    assert.ok(total(group) > 0 && total(group) < cap * 0.32, 'day has smaller flights');
  }
  for (const mesh of group.children) mesh.geometry.dispose();
  group.children[0]?.material.dispose();
  return result;
}

console.log(JSON.stringify([0, 256, 320, 640, 1152, 1792, 3072].map(measure), null, 2));
