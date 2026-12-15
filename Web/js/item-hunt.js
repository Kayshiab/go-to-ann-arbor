import * as THREE from 'three/webgpu';
import { inTown } from './city-config.js';

const area = { x: 839.5, z: 300.5, radius: 5 * 1609.344 };
const costs = { car: 10, helicopter: 20, cyclist: 5, person: 0, kayak: 0 };

// Sample surveyed street points with replacement so every preset can be replayed.
function layout(seed, roads) {
  const candidates = [];
  for (const road of roads) {
    if (road.highway) continue;
    for (const p of road.pts) {
      if (Math.hypot(p.x - area.x, p.z - area.z) <= area.radius && inTown(p.x, p.z)) candidates.push(p);
    }
  }
  let state = seed;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  // Advance past the similar first output of adjacent integer seeds.
  random();
  return Array.from({ length: 5 }, () => {
    const p = candidates[Math.floor(random() * candidates.length)];
    return { ...p, lift: random() < 0.25 ? 12 + Math.floor(random() * 20) : 0 };
  });
}

function clock(seconds) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

export function createItemHunt({ scene, roads, groundHeight, map, cm, spawn }) {
  const el = id => document.getElementById(id);
  const panel = el('hunt-panel'), status = el('hunt-status'), hint = el('hunt-map-info');
  const form = el('hunt-setup'), stopButton = el('hunt-stop');
  const item = new THREE.Group();
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.65),
    new THREE.MeshBasicNodeMaterial({ color: 0xffcb05 }));
  item.add(crystal);
  const sparks = new THREE.Group();
  const sparkShape = new THREE.OctahedronGeometry(0.09);
  const sparkMaterial = new THREE.MeshBasicNodeMaterial({ color: 0xfff7c2 });
  for (let i = 0; i < 8; i++) {
    const spark = new THREE.Mesh(sparkShape, sparkMaterial);
    spark.position.set(Math.cos(i * 2.4), Math.sin(i * 1.7), Math.sin(i * 2.4));
    sparks.add(spark);
  }
  item.add(sparks);
  item.visible = false;
  scene.add(item);

  let phase = 'idle', seed, route, index, started, penalty;
  function phaseTo(next) {
    phase = next;
    const busy = phase === 'pick' || phase === 'run';
    el('btn-hunt').disabled = busy;
    el('btn-teleport').disabled = busy;
    hint.hidden = !busy;
    hint.textContent = phase === 'pick' ? 'Choose your start anywhere on the map. Items spawn inside the gold circle.' : 'Item Hunt · Teleport disabled';
    panel.hidden = phase !== 'run' && phase !== 'result';
    item.visible = phase === 'run';
  }
  function pick(value) {
    seed = value;
    form.hidePopover();
    phaseTo('pick');
    map.toggleFullMap(true);
    const { w, h } = map.fullSize();
    map.viewCenterX = area.x;
    map.viewCenterZ = area.z;
    map.viewZoom = Math.min(w, h) / (area.radius * 2.2);
    map.renderFullMap();
  }
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (form.reportValidity()) pick(el('hunt-seed').valueAsNumber);
  });
  el('hunt-random').addEventListener('click', () => pick(1 + Math.floor(Math.random() * 5)));
  stopButton.addEventListener('click', () => phaseTo('idle'));

  function place() {
    const { x, z, lift } = route[index];
    item.position.set(x, groundHeight(x, z) + 0.8 + lift, z);
  }
  function finish(now) {
    const elapsed = Math.round((now - started) / 1000);
    const total = elapsed + penalty;
    const key = 'item-hunt.v1.best.' + seed;
    let record;
    try {
      const previous = localStorage.getItem(key);
      record = previous !== null && /^\d+$/.test(previous) ? Math.min(total, Number(previous)) : total;
      localStorage.setItem(key, String(record));
    } catch { record = null; }
    phaseTo('result');
    el('hunt-heading').textContent = 'Seed ' + seed + ' complete';
    status.textContent = clock(elapsed) + ' + ' + penalty + 's = ' + clock(total)
      + (record === null ? ' · Browser storage unavailable' : ' · Best ' + clock(record));
    stopButton.textContent = 'Close';
  }
  function update() {
    if (phase !== 'run') return;
    const now = performance.now(), p = cm.getActiveEntity().position;
    while (true) {
      const dy = item.position.y - (p.y + 0.8);
      const distance = Math.hypot(item.position.x - p.x, dy, item.position.z - p.z);
      if (distance > 1.15) {
        const height = Math.round(Math.abs(dy));
        const vertical = height ? height + ' m ' + (dy > 0 ? 'above' : 'below') : 'level with you';
        const message = clock(Math.floor((now - started) / 1000)) + ' · Item ' + (index + 1)
          + '/5 · ' + Math.round(distance) + ' m away · ' + vertical;
        if (status.textContent !== message) status.textContent = message;
        sparks.visible = distance <= 25;
        if (sparks.visible) {
          sparks.rotation.y = now * 0.003;
          sparks.scale.setScalar(1 + 0.25 * Math.sin(now * 0.006));
        }
        crystal.rotation.y = now * 0.001;
        item.updateMatrixWorld(true);
        return;
      }
      if (++index === route.length) { finish(now); return; }
      place();
    }
  }
  return {
    area,
    get active() { return phase === 'run'; },
    get picking() { return phase === 'pick'; },
    start(x, z) {
      if (phase !== 'pick') return;
      route = layout(seed, roads);
      spawn(x, z);
      started = performance.now();
      index = penalty = 0;
      phaseTo('run');
      map.toggleFullMap(false);
      el('hunt-heading').textContent = 'Item Hunt';
      stopButton.textContent = 'Stop hunt';
      place();
      update();
    },
    switched(mode) { if (phase === 'run') penalty += costs[mode] || 0; },
    stop() { phaseTo('idle'); },
    update
  };
}
