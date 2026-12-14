import * as THREE from 'three/webgpu';

const MPH = 0.44704;
const DIFFICULTIES = ['Easy', 'Intermediate', 'Difficult'];
const PACES = {
  running: { Easy: 12, Intermediate: 16, Difficult: 20 },
  cycling: { Easy: 18, Intermediate: 22, Difficult: 26 }
};

// Course starts and checkpoints are landmark anchors. At runtime they are snapped to the
// existing road graph and connected by road segments (world coordinates are metres).
export const RACE_COURSES = [
  {
    id: 'north', name: 'North Campus Loop', zone: { x: 2480, z: -1273 },
    checkpoints: [
      { x: 2644, z: -1483, gate: 'BBB' },
      { x: 2595, z: -1475, gate: 'EECS' },
      { x: 2698, z: -1277, gate: 'Duderstadt' }
    ]
  },
  {
    id: 'central', name: 'Central Campus Diag Loop', zone: { x: 648, z: 470 },
    checkpoints: [
      { x: 854, z: 284, gate: 'The Diag' },
      { x: 820, z: 113, gate: 'Ingalls Mall' },
      { x: 815, z: 95, gate: 'Hill Auditorium' }
    ]
  }
];

const pointSegment = (p, a, b) => {
  const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / d2));
  const x = a.x + dx * t, z = a.z + dz * t;
  return { x, z, d: Math.hypot(p.x - x, p.z - z), t, segment: a, next: b };
};

function routeMetrics(course) {
  const points = course.route;
  const cumulative = [0];
  for (let i = 1; i < points.length; i++) cumulative.push(cumulative[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  return { points, cumulative, length: cumulative.at(-1), bounds: {
    minX: Math.min(...points.map((p) => p.x)), maxX: Math.max(...points.map((p) => p.x)),
    minZ: Math.min(...points.map((p) => p.z)), maxZ: Math.max(...points.map((p) => p.z))
  } };
}

function roadGraph(network) {
  const adjacency = new Map();
  const segments = new Map();
  const addNode = (node) => { if (!adjacency.has(node)) adjacency.set(node, []); };
  for (const edge of network?.edges || []) {
    const a = edge.from, b = edge.to;
    if (!a || !b || a === b) continue;
    addNode(a); addNode(b);
    const key = a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`;
    if (segments.has(key)) continue;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (length < 5) continue;
    const segment = { a, b, length };
    segments.set(key, segment);
    adjacency.get(a).push({ node: b, length });
    adjacency.get(b).push({ node: a, length });
  }
  return { adjacency, segments: [...segments.values()] };
}

function nearestRoadAnchor(point, graph) {
  let best = null;
  for (const segment of graph.segments) {
    const hit = pointSegment(point, segment.a, segment.b);
    if (!best || hit.d < best.d) best = { ...hit, a: segment.a, b: segment.b, length: segment.length };
  }
  if (!best || best.d > 240) throw new Error(`No nearby road found for racing waypoint (${point.x}, ${point.z}); closest road is ${best?.d.toFixed(0) ?? 'unknown'} m away.`);
  return { x: best.x, z: best.z, a: best.a, b: best.b, t: best.t, length: best.length, d: best.d };
}

class MinHeap {
  constructor() { this.items = []; }
  push(item) {
    const items = this.items; items.push(item);
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (items[parent].distance <= item.distance) break;
      items[i] = items[parent]; i = parent;
    }
    items[i] = item;
  }
  pop() {
    const items = this.items, first = items[0], last = items.pop();
    if (items.length && last) {
      let i = 0;
      while (true) {
        const left = i * 2 + 1, right = left + 1;
        if (left >= items.length) break;
        const child = right < items.length && items[right].distance < items[left].distance ? right : left;
        if (items[child].distance >= last.distance) break;
        items[i] = items[child]; i = child;
      }
      items[i] = last;
    }
    return first;
  }
  get size() { return this.items.length; }
}

function roadPath(from, to, graph) {
  const starts = [{ node: from.a, cost: from.t * from.length }, { node: from.b, cost: (1 - from.t) * from.length }];
  const ends = [{ node: to.a, cost: to.t * to.length }, { node: to.b, cost: (1 - to.t) * to.length }];
  if ((from.a === to.a && from.b === to.b) || (from.a === to.b && from.b === to.a)) {
    return [{ x: from.x, z: from.z }, { x: to.x, z: to.z }];
  }
  const distance = new Map(), previous = new Map(), origin = new Map(), heap = new MinHeap();
  for (const start of starts) {
    if (start.cost >= (distance.get(start.node) ?? Infinity)) continue;
    distance.set(start.node, start.cost); origin.set(start.node, start.node); heap.push({ node: start.node, distance: start.cost });
  }
  let endChoice = null;
  const endCost = new Map();
  for (const end of ends) endCost.set(end.node, Math.min(end.cost, endCost.get(end.node) ?? Infinity));
  while (heap.size) {
    const current = heap.pop();
    if (current.distance !== distance.get(current.node)) continue;
    if (endChoice && current.distance >= endChoice.distance) break;
    const finalCost = endCost.get(current.node);
    if (finalCost != null && current.distance + finalCost < (endChoice?.distance ?? Infinity)) endChoice = { node: current.node, distance: current.distance + finalCost };
    for (const link of graph.adjacency.get(current.node) || []) {
      const nextDistance = current.distance + link.length;
      if (nextDistance >= (distance.get(link.node) ?? Infinity)) continue;
      distance.set(link.node, nextDistance); previous.set(link.node, current.node); origin.set(link.node, origin.get(current.node));
      heap.push({ node: link.node, distance: nextDistance });
    }
  }
  if (!endChoice) throw new Error(`Could not connect the road route near (${from.x}, ${from.z}) to (${to.x}, ${to.z}).`);
  const nodes = [];
  for (let node = endChoice.node; node; node = previous.get(node)) {
    nodes.push({ x: node.x, z: node.z });
    if (node === origin.get(endChoice.node)) break;
  }
  nodes.reverse();
  return [{ x: from.x, z: from.z }, ...nodes, { x: to.x, z: to.z }];
}

function buildRoadCourse(definition, network) {
  const graph = roadGraph(network);
  if (!graph.segments.length) throw new Error('The road network is not available for racing courses.');
  const anchors = [nearestRoadAnchor(definition.zone, graph), ...definition.checkpoints.map((point) => nearestRoadAnchor(point, graph))];
  const points = [{ x: anchors[0].x, z: anchors[0].z }];
  const gates = [];
  for (let i = 1; i <= anchors.length; i++) {
    const isFinish = i === anchors.length;
    const target = isFinish ? anchors[0] : anchors[i];
    const segment = roadPath(anchors[i - 1], target, graph);
    for (const point of segment.slice(1)) {
      const attrs = !isFinish && point === segment.at(-1) ? { gate: definition.checkpoints[i - 1].gate } : {};
      const last = points.at(-1);
      if (Math.hypot(point.x - last.x, point.z - last.z) < 0.2) Object.assign(last, attrs);
      else points.push({ x: point.x, z: point.z, ...attrs });
    }
    if (!isFinish) gates.push(points.length - 1);
  }
  points[points.length - 1].finish = true;
  const course = { ...definition, route: points, gates };
  const metrics = routeMetrics(course);
  course.distanceLabel = `about ${(metrics.length / 1609.344).toFixed(1)} mi`;
  return { ...course, ...metrics };
}

function mesh(geometry, material) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
}

function makeRacer(mode, color) {
  const root = new THREE.Group();
  const jersey = new THREE.MeshBasicMaterial({ color, toneMapped: false, depthTest: false });
  const skin = new THREE.MeshBasicMaterial({ color: 0xffd6ad, toneMapped: false, depthTest: false });
  const dark = new THREE.MeshBasicMaterial({ color: 0x17202c, toneMapped: false, depthTest: false });
  const head = mesh(new THREE.SphereGeometry(0.19, 10, 8), skin);
  head.position.set(0, 1.55, 0);
  const torso = mesh(new THREE.CapsuleGeometry(0.22, 0.48, 3, 7), jersey);
  torso.position.y = 1.02;
  root.add(head, torso);
  if (mode === 'cycling') {
    const wheelGeo = new THREE.TorusGeometry(0.34, 0.035, 5, 14);
    const wheelA = mesh(wheelGeo, dark), wheelB = mesh(wheelGeo, dark);
    wheelA.rotation.y = wheelB.rotation.y = Math.PI / 2;
    wheelA.position.set(0, 0.36, -0.43); wheelB.position.set(0, 0.36, 0.47);
    const frame = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 5), jersey);
    frame.position.set(0, 0.42, 0.02); frame.rotation.x = Math.PI / 2;
    const bar = mesh(new THREE.BoxGeometry(0.55, 0.045, 0.06), dark);
    bar.position.set(0, 0.78, 0.48);
    root.add(wheelA, wheelB, frame, bar);
    root.userData.wheels = [wheelA, wheelB];
    torso.position.set(0, 1.03, 0.12); torso.rotation.x = -0.48;
    head.position.set(0, 1.5, 0.26);
  } else {
    const armGeo = new THREE.CapsuleGeometry(0.07, 0.4, 2, 5);
    const arms = [], legs = [];
    for (const s of [-1, 1]) {
      const arm = mesh(armGeo, jersey); arm.position.set(s * 0.29, 1.05, 0.01); arm.rotation.z = s * -0.27; root.add(arm); arms.push(arm);
      const leg = mesh(new THREE.CapsuleGeometry(0.085, 0.42, 2, 5), dark); leg.position.set(s * 0.12, 0.43, 0); root.add(leg); legs.push(leg);
    }
    root.userData.arms = arms; root.userData.legs = legs;
  }
  const marker = mesh(new THREE.ConeGeometry(0.25, 0.48, 4), new THREE.MeshBasicMaterial({ color: 0xff6b35, toneMapped: false, depthTest: false }));
  marker.position.y = 2.45; marker.rotation.y = Math.PI / 4; marker.renderOrder = 999; root.add(marker);
  root.traverse((object) => { if (object.isMesh) object.renderOrder = 998; });
  root.userData.materials = [jersey, skin, dark];
  return root;
}

export class RacingZones {
  constructor({ scene, controllerManager, ground, notice, audio, modeChanged, roadNetwork, resetCamera }) {
    this.scene = scene;
    this.cm = controllerManager;
    this.ground = ground;
    this.notice = notice;
    this.audio = audio;
    this.modeChanged = modeChanged;
    this.resetCamera = resetCamera;
    this.courses = RACE_COURSES.map((course) => buildRoadCourse(course, roadNetwork));
    this.state = 'idle';
    this.mode = null;
    this.course = null;
    this.dialog = null;
    this.elapsed = 0;
    this.countdown = 0;
    this.penalty = 0;
    this.checkpoint = 0;
    this.npcCheckpoint = 0;
    this.checkpointDeadline = null;
    this.finishDeadline = null;
    this.npcDistance = 0;
    this.lastPlayer = null;
    this.touchCooldown = 0;
    this.blockedZone = null;
    this.finishDeadlineFor = null;
    this.raceRoute = null;
    this.trackGroup = new THREE.Group();
    this.trackGroup.name = 'RacingZones';
    scene.add(this.trackGroup);
    this.npc = null;
    this.penaltyFlash = null;
    this.rivalMarker = null;
    this.buildCourses();
    this.buildDialog();
  }

  buildCourses() {
    const zoneMat = new THREE.MeshBasicMaterial({ color: 0xffcb05, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffcb05, transparent: true, opacity: 0.9 });
    const trackMat = new THREE.MeshBasicMaterial({ color: 0x39d3ff, transparent: true, opacity: 0.9 });
    const railMat = new THREE.LineBasicMaterial({ color: 0xffcb05, transparent: true, opacity: 0.7 });
    const startMat = new THREE.MeshBasicMaterial({ color: 0xffcb05, transparent: true, opacity: 0.95, side: THREE.DoubleSide });
    const postMat = new THREE.MeshStandardMaterial({ color: 0xf7f5ea, roughness: 0.75 });
    const gateMat = new THREE.MeshStandardMaterial({ color: 0x39d3ff, roughness: 0.55, emissive: 0x06384b });
    this.lines = [];
    this.gates = [];
    this.spectators = [];
    this.courseObjects = new Map();
    for (const course of this.courses) {
      const group = new THREE.Group();
      this.trackGroup.add(group);
      const floor = mesh(new THREE.CircleGeometry(13, 40), zoneMat);
      floor.rotation.x = -Math.PI / 2; floor.position.set(course.zone.x, this.ground(course.zone.x, course.zone.z) + 0.055, course.zone.z);
      group.add(floor);
      const ring = mesh(new THREE.TorusGeometry(13, 0.22, 6, 48), ringMat);
      ring.rotation.x = Math.PI / 2; ring.position.set(course.zone.x, this.ground(course.zone.x, course.zone.z) + 0.12, course.zone.z);
      group.add(ring);

      const path = new THREE.Group();
      for (let i = 1; i < course.points.length; i++) {
        const a = course.points[i - 1], b = course.points[i];
        const start = new THREE.Vector3(a.x, this.ground(a.x, a.z) + 0.22, a.z);
        const end = new THREE.Vector3(b.x, this.ground(b.x, b.z) + 0.22, b.z);
        const direction = end.clone().sub(start), length = direction.length();
        if (length < 0.1) continue;
        const segment = mesh(new THREE.CylinderGeometry(0.22, 0.22, length, 6), trackMat);
        segment.position.copy(start).add(end).multiplyScalar(0.5);
        segment.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
        path.add(segment);
      }
      path.visible = false; group.add(path); this.lines.push({ course, path });
      const first = course.points[0], second = course.points[1], startYaw = Math.atan2(second.x - first.x, second.z - first.z);
      const startLine = mesh(new THREE.BoxGeometry(8.5, 0.055, 0.45), startMat);
      startLine.position.set(first.x, this.ground(first.x, first.z) + 0.08, first.z); startLine.rotation.y = startYaw;
      startLine.visible = false; group.add(startLine);

      const sidelines = this.sidePoints(course, 9);
      const railGeo = new THREE.BufferGeometry().setFromPoints(sidelines.flat());
      const rails = new THREE.LineSegments(railGeo, railMat); rails.visible = false; group.add(rails);

      const courseGates = [];
      for (const index of course.gates) {
        const p = course.points[index], d = course.points[index + 1], yaw = Math.atan2(d.x - p.x, d.z - p.z);
        const gate = new THREE.Group(); gate.position.set(p.x, this.ground(p.x, p.z), p.z); gate.rotation.y = yaw; gate.visible = false;
        const left = mesh(new THREE.BoxGeometry(0.16, 2.45, 0.16), postMat); left.position.set(-4.2, 1.22, 0);
        const right = mesh(new THREE.BoxGeometry(0.16, 2.45, 0.16), postMat); right.position.set(4.2, 1.22, 0);
        const top = mesh(new THREE.BoxGeometry(8.55, 0.18, 0.2), gateMat); top.position.set(0, 2.43, 0);
        gate.add(left, right, top); group.add(gate); courseGates.push(gate);
      }
      const spectators = this.makeSpectators(course, group);
      spectators.bodies.visible = spectators.heads.visible = false;
      this.courseObjects.set(course.id, { group, path, rails, startLine, gates: courseGates, spectators });
    }
  }

  sidePoints(course, offset) {
    const pairs = [];
    for (let i = 1; i < course.points.length; i++) {
      const a = course.points[i - 1], b = course.points[i], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1;
      const nx = -dz / d, nz = dx / d;
      for (const side of [-1, 1]) {
        const ax = a.x + nx * offset * side, az = a.z + nz * offset * side;
        const bx = b.x + nx * offset * side, bz = b.z + nz * offset * side;
        pairs.push([new THREE.Vector3(ax, this.ground(ax, az) + 0.12, az), new THREE.Vector3(bx, this.ground(bx, bz) + 0.12, bz)]);
      }
    }
    return pairs;
  }

  makeSpectators(course, parent) {
    const bodyGeo = new THREE.CapsuleGeometry(0.2, 0.5, 2, 5), headGeo = new THREE.SphereGeometry(0.17, 7, 6);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x245a80, roughness: 0.9 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xd4aa85, roughness: 0.95 });
    const capacity = Math.ceil(course.length / 24) * 2 + course.points.length * 2;
    const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, capacity), heads = new THREE.InstancedMesh(headGeo, headMat, capacity);
    bodies.frustumCulled = heads.frustumCulled = false;
    const temp = new THREE.Object3D(); let n = 0;
    for (const [a, b] of this.sidePoints(course, 11)) {
      const length = a.distanceTo(b), count = Math.max(1, Math.floor(length / 24));
      for (let i = 0; i < count && n < capacity; i++) {
        const t = (i + 0.5) / count, x = THREE.MathUtils.lerp(a.x, b.x, t), z = THREE.MathUtils.lerp(a.z, b.z, t);
        const y = this.ground(x, z); temp.position.set(x, y + 0.48, z); temp.rotation.set(0, Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2, 0); temp.updateMatrix(); bodies.setMatrixAt(n, temp.matrix);
        temp.position.set(x, y + 1.03, z); temp.updateMatrix(); heads.setMatrixAt(n, temp.matrix); n++;
      }
    }
    bodies.count = heads.count = n; bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
    parent.add(bodies, heads);
    return { bodies, heads };
  }

  buildDialog() {
    const wrap = document.createElement('section');
    wrap.className = 'race-dialog hidden'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-labelledby', 'race-title');
    wrap.innerHTML = `<div class="race-card"><button class="race-close" type="button" aria-label="Close race dialog">×</button><p class="race-kicker">ANN ARBOR TIME TRIAL</p><h2 id="race-title"></h2><p class="race-summary"></p><div class="race-fields"><label for="race-difficulty">Opponent difficulty</label><select id="race-difficulty"><option>Easy</option><option>Intermediate</option><option>Difficult</option></select></div><div class="race-actions"><button class="race-start" type="button">Start race</button><button class="race-cancel" type="button">Cancel</button></div><div class="race-leaderboard"></div></div>`;
    document.body.appendChild(wrap); this.dialog = wrap;
    const rivalMarker = document.createElement('div');
    rivalMarker.id = 'race-rival-marker'; rivalMarker.className = 'race-rival-marker hidden';
    rivalMarker.setAttribute('aria-hidden', 'true');
    rivalMarker.innerHTML = '<span class="race-rival-icon">🏃</span><span class="race-rival-arrow">▲</span><span>RIVAL</span>';
    document.body.appendChild(rivalMarker); this.rivalMarker = rivalMarker;
    wrap.querySelector('.race-close').addEventListener('click', () => {
      if (this.state === 'results') this.dismissResults();
      else this.closeDialog(true);
    });
    wrap.querySelector('.race-cancel').addEventListener('click', () => this.closeDialog(true));
    wrap.querySelector('.race-start').addEventListener('click', () => this.start(wrap.querySelector('#race-difficulty').value));
  }

  showCourse(course) {
    if (!['idle', 'inviting'].includes(this.state)) return;
    this.course = course;
    this.dialog.querySelector('.race-fields').innerHTML = '<label for="race-difficulty">Opponent difficulty</label><select id="race-difficulty"><option>Easy</option><option>Intermediate</option><option>Difficult</option></select>';
    this.dialog.querySelector('.race-actions').innerHTML = '<button class="race-start" type="button">Start race</button><button class="race-cancel" type="button">Cancel</button>';
    this.dialog.querySelector('.race-start').addEventListener('click', () => this.start(this.dialog.querySelector('#race-difficulty').value));
    this.dialog.querySelector('.race-cancel').addEventListener('click', () => this.closeDialog(true));
    const mode = this.cm.activeMode;
    const eligible = mode === 'person' || mode === 'cyclist';
    this.dialog.querySelector('#race-title').textContent = course.name;
    this.dialog.querySelector('.race-summary').textContent = eligible
      ? `${mode === 'person' ? 'Running' : 'Cycling'} · one lap · ${course.distanceLabel}. Choose a difficulty to race this course.`
      : 'Switch to running or cycling to enter this race.';
    this.dialog.querySelector('.race-start').disabled = !eligible;
    this.dialog.querySelector('.race-leaderboard').innerHTML = this.leaderboardHTML(course, mode === 'cyclist' ? 'cycling' : 'running');
    this.dialog.classList.remove('hidden');
  }

  closeDialog(suppressZone = false) {
    if (suppressZone && this.course) this.blockedZone = this.course.id;
    if (this.dialog) this.dialog.classList.add('hidden');
    if (this.state === 'inviting') this.state = 'idle';
    this.course = null;
  }

  start(difficulty) {
    if (!this.course || !['idle', 'inviting'].includes(this.state)) return;
    this.mode = this.cm.activeMode === 'cyclist' ? 'cycling' : this.cm.activeMode === 'person' ? 'running' : null;
    if (!this.mode) return;
    this.difficulty = DIFFICULTIES.includes(difficulty) ? difficulty : 'Easy';
    this.dialog.classList.add('hidden');
    const course = this.course, start = course.points[0], next = course.points[1];
    this.blockedZone = course.id;
    const heading = Math.atan2(next.x - start.x, next.z - start.z);
    this.cm.teleportActiveTo(start.x - Math.sin(heading) * 2.2, start.z - Math.cos(heading) * 2.2, heading);
    const entity = this.cm.getActiveEntity();
    entity.heading = heading; entity.speed = 0; entity.position.y = this.cm.getGroundHeight(entity.position.x, entity.position.z, this.cm.activeMode);
    this.resetCamera?.();
    this.state = 'countdown'; this.countdown = 3.2; this.elapsed = 0; this.penalty = 0;
    this.checkpoint = 0; this.npcCheckpoint = 0; this.checkpointDeadline = null; this.finishDeadline = null; this.finishDeadlineFor = null; this.npcDistance = 0; this.playerFinish = null; this.npcFinish = null;
    this.playerProgress = 0;
    this.lastPlayer = { x: entity.position.x, z: entity.position.z };
    this.lastWallClock = performance.now();
    this.raceRoute = course.points;
    const objects = this.courseObjects.get(course.id);
    objects.path.visible = true; objects.rails.visible = true; objects.startLine.visible = true;
    objects.spectators.bodies.visible = objects.spectators.heads.visible = true;
    objects.gates.forEach((g) => { g.visible = true; });
    this.npc = makeRacer(this.mode, 0xff5638);
    this.scene.add(this.npc);
    this.makePenaltyEffect();
    this.setNpcAtDistance(0, heading, start);
    this.setControls(true);
    this.modeChanged?.(true);
    this.hud('Get ready…');
    this.playTone(440, 0.13);
  }

  setControls(locked) {
    this.cm.raceModeLocked = locked;
    document.body.classList.toggle('racing', locked);
  }

  nearest(point, course = this.course) {
    let best = { d: Infinity, along: 0, segmentIndex: 0 };
    for (let i = 0; i < course.points.length - 1; i++) {
      const p = pointSegment(point, course.points[i], course.points[i + 1]);
      if (p.d < best.d) { best = { ...p, along: course.cumulative[i] + Math.hypot(course.points[i + 1].x - course.points[i].x, course.points[i + 1].z - course.points[i].z) * p.t, segmentIndex: i }; }
    }
    return best;
  }

  setNpcAtDistance(distance, heading = null) {
    if (!this.npc || !this.course) return;
    const d = Math.min(distance, this.course.length - 0.01);
    let i = 0;
    while (i < this.course.cumulative.length - 2 && this.course.cumulative[i + 1] < d) i++;
    const a = this.course.points[i], b = this.course.points[i + 1], span = this.course.cumulative[i + 1] - this.course.cumulative[i] || 1;
    const t = (d - this.course.cumulative[i]) / span, x = THREE.MathUtils.lerp(a.x, b.x, t), z = THREE.MathUtils.lerp(a.z, b.z, t);
    this.npc.position.set(x, this.ground(x, z), z);
    this.npc.rotation.y = heading ?? Math.atan2(b.x - a.x, b.z - a.z);
    this.npc.userData.distance = d;
    const phase = this.elapsed * 10;
    this.npc.userData.legs?.forEach((leg, i) => { leg.rotation.x = Math.sin(phase + i * Math.PI) * 0.42; });
    this.npc.userData.arms?.forEach((arm, i) => { arm.rotation.x = Math.sin(phase + i * Math.PI + Math.PI) * 0.32; });
    this.npc.userData.wheels?.forEach((wheel) => { wheel.rotation.x += 0.45; });
  }

  update(dt, camera = null) {
    if (this.touchCooldown > 0) this.touchCooldown = Math.max(0, this.touchCooldown - dt);
    const entity = this.cm.getActiveEntity(), pos = entity?.position;
    if (this.state === 'idle' && pos) {
      let inside = null;
      for (const course of this.courses) if (Math.hypot(pos.x - course.zone.x, pos.z - course.zone.z) < 13) { inside = course; break; }
      if (!inside) this.blockedZone = null;
      else if (inside.id !== this.blockedZone) { this.state = 'inviting'; this.showCourse(inside); }
    }
    if (this.state === 'inviting' && (!pos || !this.course || Math.hypot(pos.x - this.course.zone.x, pos.z - this.course.zone.z) > 18)) this.closeDialog();
    if (!['countdown', 'racing'].includes(this.state) || !pos) return;
    const rivalIcon = this.rivalMarker?.querySelector('.race-rival-icon');
    if (rivalIcon) rivalIcon.textContent = this.mode === 'cycling' ? '🚴' : '🏃';
    this.updateRivalMarker(camera);
    const now = performance.now();
    const raceDt = Math.max(0, (now - (this.lastWallClock ?? now)) / 1000);
    this.lastWallClock = now;
    if (this.state === 'countdown') {
      this.countdown -= raceDt;
      if (this.countdown <= 0) {
        this.state = 'racing'; this.hud('GO!'); this.playTone(880, 0.35);
        const p = this.cm.getActiveEntity()?.position;
        if (p) this.audio?.cue?.('horn', p, 0.75);
      }
      else if (Math.ceil(this.countdown) !== this.countdownShown) { this.countdownShown = Math.ceil(this.countdown); this.hud(String(this.countdownShown)); this.playTone(520, 0.1); }
      return;
    }
    this.elapsed += raceDt;
    if (this.penalty > 0) {
      this.penalty = Math.max(0, this.penalty - raceDt);
      pos.x = this.lastPlayer.x; pos.z = this.lastPlayer.z; entity.speed = 0; entity.verticalVel = 0;
      this.cm.raceFrozen = this.penalty > 0;
      this.penaltyFlash.visible = true;
      this.penaltyFlash.position.set(pos.x, pos.y + 1.8, pos.z);
    } else {
      this.cm.raceFrozen = false;
      this.penaltyFlash.visible = false;
      this.lastPlayer = { x: pos.x, z: pos.z };
    }
    const near = this.nearest(pos);
    if (near.d > 13) { this.finish('Forfeit', 'You left the course.'); return; }
    const rivalD = Math.hypot(pos.x - this.npc.position.x, pos.z - this.npc.position.z);
    if (rivalD < 1.45 && !this.penalty) this.strike(entity);

    this.playerProgress = Math.max(this.playerProgress, near.along);
    while (this.checkpoint < this.course.gates.length) {
      const gatePoint = this.course.points[this.course.gates[this.checkpoint]];
      if (Math.hypot(pos.x - gatePoint.x, pos.z - gatePoint.z) > 9) break;
      this.checkpoint++;
      if (this.checkpointDeadline != null) this.checkpointDeadline = null;
    }
    while (this.npcCheckpoint < this.course.gates.length && this.npc.userData.distance >= this.course.cumulative[this.course.gates[this.npcCheckpoint]]) {
      this.npcCheckpoint++;
      if (this.npcCheckpoint > this.checkpoint && this.checkpointDeadline == null) this.checkpointDeadline = this.elapsed + 30;
    }
    if (this.checkpointDeadline != null && this.elapsed >= this.checkpointDeadline) { this.finish('Disqualified', 'You missed a required checkpoint.'); return; }
    const mph = PACES[this.mode][this.difficulty], mps = mph * MPH;
    if (this.npcFinish == null) this.npcDistance += mps * raceDt;
    this.setNpcAtDistance(this.npcDistance);
    if (this.finishDeadline != null && this.elapsed >= this.finishDeadline) {
      if (this.finishDeadlineFor === 'npc') this.finish('Winner', 'The rival did not finish within 10 seconds.');
      else this.finish('DNF', 'You did not finish within 10 seconds.');
      return;
    }
    const finishDistance = Math.hypot(pos.x - this.course.points[0].x, pos.z - this.course.points[0].z);
    if (this.playerFinish == null && this.playerProgress >= this.course.length - 20 && finishDistance < 7 && this.checkpoint >= this.course.gates.length) {
      this.playerFinish = this.elapsed;
      if (this.npcFinish != null) {
        const playerWon = this.playerFinish < this.npcFinish;
        this.finish(playerWon ? 'Winner' : 'Opponent wins', playerWon ? 'You finished first.' : 'The rival finished first.');
        return;
      }
      if (this.finishDeadline == null) { this.finishDeadline = this.elapsed + 10; this.finishDeadlineFor = 'npc'; }
    }
    if (this.npcDistance >= this.course.length && this.npcFinish == null) {
      this.npcDistance = this.course.length;
      this.npcFinish = this.elapsed;
      this.setNpcAtDistance(this.npcDistance);
      if (this.playerFinish == null) { this.finishDeadline = this.elapsed + 10; this.finishDeadlineFor = 'player'; }
      else {
        const playerWon = this.playerFinish < this.npcFinish;
        this.finish(playerWon ? 'Winner' : 'Opponent wins', playerWon ? 'You finished first.' : 'The rival finished first.');
        return;
      }
    }
    if (this.elapsed % 0.15 < dt) this.hud(this.hudText());
  }

  updateRivalMarker(camera) {
    const marker = this.rivalMarker;
    if (!marker || !this.npc || !camera) return;
    marker.classList.remove('hidden');
    const point = this.npc.position.clone(); point.y += 2.8; point.project(camera);
    const forward = camera.getWorldDirection(new THREE.Vector3());
    const toRival = this.npc.position.clone().sub(camera.position);
    let x = point.x, y = point.y;
    const behind = forward.dot(toRival) < 0;
    if (behind) { x = -x; y = -y; }
    const outside = behind || point.z < -1 || point.z > 1 || Math.abs(point.x) > 0.88 || Math.abs(point.y) > 0.72;
    if (outside) {
      const scale = Math.max(1, Math.abs(x) / 0.82, Math.abs(y) / 0.66);
      x /= scale; y /= scale;
    }
    marker.style.left = `${(x * 0.5 + 0.5) * window.innerWidth}px`;
    marker.style.top = `${(-y * 0.5 + 0.5) * window.innerHeight}px`;
    marker.classList.toggle('offscreen', outside);
    const arrow = marker.querySelector('.race-rival-arrow');
    if (arrow) arrow.style.transform = `rotate(${Math.atan2(-y, x) + Math.PI / 2}rad)`;
  }

  strike(entity) {
    this.penalty = 5;
    this.cm.raceFrozen = true;
    this.cm.resetInput();
    this.lastPlayer = { x: entity.position.x, z: entity.position.z };
    entity.speed = 0; entity.verticalVel = 0;
    this.notice('Lightning penalty · frozen for 5 seconds', 2.2);
    this.penaltyFlash.visible = true;
    this.penaltyFlash.position.set(entity.position.x, entity.position.y + 1.8, entity.position.z);
    this.playTone(155, 0.45);
  }

  makePenaltyEffect() {
    if (this.penaltyFlash) this.scene.remove(this.penaltyFlash);
    const bolt = new THREE.Group();
    const points = [new THREE.Vector3(0, 1.6, 0), new THREE.Vector3(0.22, 1.28, 0), new THREE.Vector3(-0.12, 1.0, 0), new THREE.Vector3(0.18, 0.65, 0)];
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: 0x80e8ff, linewidth: 2 }));
    bolt.add(line); bolt.visible = false; this.scene.add(bolt); this.penaltyFlash = bolt;
  }

  hudText() {
    const nextGate = this.course.gates[this.checkpoint];
    const label = nextGate == null ? 'Finish' : this.course.points[nextGate].gate;
    const penalty = this.penalty > 0 ? ` · penalty ${this.penalty.toFixed(1)}s` : '';
    const deadline = this.checkpointDeadline != null ? ` · checkpoint deadline ${Math.max(0, this.checkpointDeadline - this.elapsed).toFixed(0)}s` : '';
    return `${this.course.name} · ${this.format(this.elapsed)} · Next: ${label}${penalty}${deadline}`;
  }

  hud(text) {
    const el = document.getElementById('race-hud');
    if (el) { el.textContent = text; el.classList.remove('hidden'); }
  }

  format(seconds) { return `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, '0')}`; }

  finish(result, detail) {
    const completed = ['Winner', 'Opponent wins', 'You finished'].includes(result);
    if (completed && this.course && this.mode) this.saveResult(this.course, this.mode, this.playerFinish ?? this.elapsed, result);
    this.state = 'results'; this.raceRoute = null;
    if (this.npc) {
      this.scene.remove(this.npc);
      this.npc.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
      this.npc = null;
    }
    this.rivalMarker?.classList.add('hidden');
    if (this.penaltyFlash) { this.scene.remove(this.penaltyFlash); this.penaltyFlash.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); this.penaltyFlash = null; }
    this.setCourseVisible(this.course, false);
    this.cm.raceFrozen = false;
    this.setControls(false); this.modeChanged?.(false);
    const playerTime = completed ? this.format(this.playerFinish ?? this.elapsed) : result;
    const npcTime = this.npcFinish != null ? this.format(this.npcFinish) : 'DNF';
    this.showResults(result, detail, playerTime, npcTime, completed);
    if (result === 'Winner') this.playCelebration();
    else this.playTone(310, 0.25);
  }

  forfeit(reason = 'You forfeited the race.') {
    if (['countdown', 'racing'].includes(this.state)) this.finish('Forfeit', reason);
  }

  setCourseVisible(course, visible) {
    if (!course) return;
    const objects = this.courseObjects.get(course.id);
    if (!objects) return;
    objects.path.visible = visible; objects.rails.visible = visible; objects.startLine.visible = visible;
    objects.spectators.bodies.visible = objects.spectators.heads.visible = visible;
    objects.gates.forEach((g) => { g.visible = visible; });
  }

  showResults(result, detail, playerTime, npcTime, completed) {
    const playerFirst = result === 'Winner' || result === 'You finished';
    const playerPlace = playerFirst ? 'first' : 'second', rivalPlace = playerFirst ? 'second' : 'first';
    this.dialog.querySelector('#race-title').textContent = result;
    this.dialog.querySelector('.race-summary').textContent = detail;
    this.dialog.querySelector('.race-fields').innerHTML = `<div class="race-podium"><div class="podium-person"><span>${this.mode === 'running' ? '🏃' : '🚴'}</span><b>You</b><small>${playerTime}</small><i class="podium-step ${playerPlace}">${playerFirst ? '1' : '2'}</i></div><div class="podium-person"><span>${this.mode === 'running' ? '🏃' : '🚴'}</span><b>Rival</b><small>${npcTime}</small><i class="podium-step ${rivalPlace}">${playerFirst ? '2' : '1'}</i></div></div>`;
    const actions = this.dialog.querySelector('.race-actions');
    actions.innerHTML = `<button class="race-start" type="button">Continue</button><button class="race-cancel" type="button">${completed ? 'Leaderboard' : 'Close'}</button>`;
    actions.querySelector('.race-start').addEventListener('click', () => this.dismissResults());
    actions.querySelector('.race-cancel').addEventListener('click', () => {
      if (completed) this.dialog.querySelector('.race-leaderboard').innerHTML = this.leaderboardHTML(this.course, this.mode);
      else this.dismissResults();
    });
    this.dialog.querySelector('.race-leaderboard').innerHTML = completed ? this.leaderboardHTML(this.course, this.mode) : '';
    this.dialog.classList.remove('hidden');
    const hud = document.getElementById('race-hud'); if (hud) hud.classList.add('hidden');
  }

  dismissResults() {
    this.dialog.classList.add('hidden'); this.state = 'idle'; this.course = null; this.mode = null;
    this.rivalMarker?.classList.add('hidden');
    this.cm.raceFrozen = false;
    this.playerFinish = this.npcFinish = null; this.finishDeadline = this.checkpointDeadline = null;
  }

  storageKey(course, mode) { return `go-to-ann-arbor:races:${course.id}:${mode}`; }
  readResults(course, mode) {
    try { const value = JSON.parse(localStorage.getItem(this.storageKey(course, mode)) || '[]'); return Array.isArray(value) ? value : []; }
    catch { return []; }
  }
  saveResult(course, mode, time, result) {
    const rows = this.readResults(course, mode);
    rows.push({ time, result, difficulty: this.difficulty, date: new Date().toISOString() });
    rows.sort((a, b) => a.time - b.time);
    try { localStorage.setItem(this.storageKey(course, mode), JSON.stringify(rows)); } catch { /* local storage can be unavailable */ }
  }
  leaderboardHTML(course, mode) {
    if (!course || !mode) return '';
    const rows = this.readResults(course, mode);
    const list = rows.length ? rows.map((r, i) => `<li><b>${i + 1}.</b> ${this.format(r.time)} <span>${new Date(r.date).toLocaleDateString()}</span></li>`).join('') : '<li class="race-empty">No completed times yet.</li>';
    return `<div class="race-board"><h3>${mode === 'running' ? 'Running' : 'Cycling'} leaderboard</h3><ol>${list}</ol></div>`;
  }

  isOnTrack(x, z, margin = 14) {
    if (!this.course || !['countdown', 'racing'].includes(this.state)) return false;
    const b = this.course.bounds;
    if (x < b.minX - margin || x > b.maxX + margin || z < b.minZ - margin || z > b.maxZ + margin) return false;
    return this.nearest({ x, z }).d < margin;
  }

  playCelebration() {
    this.playTone(784, 0.18);
    setTimeout(() => this.playTone(988, 0.18), 150);
    setTimeout(() => this.playTone(1175, 0.42), 300);
  }

  playTone(frequency, duration) {
    try {
      if (this.audio && !this.audio.enabled) return;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = this.audioContext ||= new Ctx();
      if (ctx.state === 'suspended') ctx.resume();
      const oscillator = ctx.createOscillator(), gain = ctx.createGain();
      oscillator.type = 'sine'; oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
      oscillator.connect(gain); gain.connect(ctx.destination); oscillator.start(); oscillator.stop(ctx.currentTime + duration + 0.02);
    } catch { /* audio is optional */ }
  }

  dispose() {
    this.dialog?.remove(); this.rivalMarker?.remove(); this.scene.remove(this.trackGroup);
    this.trackGroup.traverse((o) => { o.geometry?.dispose?.(); if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose()); else o.material?.dispose?.(); });
    this.audioContext?.close?.();
  }
}
