// Kerrytown Night Run's dressing: what the event puts out on the street for a race, built for the course being raced
// and put away when it ends (night-run.js owns it). A night-market festival look: lantern amber on black, the ghost's
// electric cyan, white and black checker at the line.
// - The start/finish gantry over E Kingsley St: two truss towers, a beam with the event's board facing the grid and the
//   line, and five start lights under it that count the countdown down (red, red, red, then all green at GO).
// - A lit name board on every gate's bar (the gates themselves are night-run.js's).
// - At every corner of the lap, a wall of plastic water barriers across the street straight on, chevron boards on it
//   pointing the way the lap turns; before the Depot, brake boards at 200, 150, 100 and 50 m.
// - Across every cross street's end at the course (traffic.js closeCourse's `barricades`), a line of barricades with a
//   ROAD CLOSED · RACE IN PROGRESS sign and blinking amber lamps.
// - String lights over N Fifth past Kerrytown and the market, tyre marks on the grid, and for the reveal a glowing
//   ribbon along the whole lap.
// Barricades and water barriers are soft, as a real street circuit's are: the car sends them flying and loses some of
// its speed to each (`strike`), nothing is solid. All of it unlit (MeshBasic) so it reads at night, instanced by kind,
// its world matrices made by hand (main.js keeps the scene's own off after the start).
// Its pictures are drawn here on canvases at first; the ones made offline for it (Assets/Tools/night-run-assets, listed
// in assets/night-run/PROVENANCE.json) take their place as they load.
import * as THREE from 'three/webgpu';
import { attribute, vec3 } from 'three/tsl';
import { asset, log } from '../lamp-game.js';
import { corners, lapPoint, distToLine } from './night-run-course.js';

const AMBER = '#ffb21e', BLACK = '#0d0d0f', CYAN = '#5fe6ff';
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
const _e = new THREE.Euler(0, 0, 0, 'YXZ');

// --- the pictures, drawn ---------------------------------------------------------------------------------------------
function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const condensed = (g, size, weight = 900) => { g.font = `${weight} ${size}px "Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif`; };
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const DRAW = {
  'logo-board': () => canvas(2048, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    roundRect(g, 24, 24, w - 48, h - 48, 60); g.fillStyle = BLACK; g.fill();
    g.lineWidth = 14; g.strokeStyle = AMBER; g.shadowColor = AMBER; g.shadowBlur = 30; g.stroke(); g.shadowBlur = 0;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    condensed(g, 210); g.fillStyle = AMBER; g.fillText('KERRYTOWN NIGHT RUN', w / 2, h * 0.43, w - 160);
    condensed(g, 78, 700); g.fillStyle = '#f2f2f2'; g.fillText('MARKET  TO  THE  RAILS', w / 2, h * 0.78);
  }),
  'barrier-wrap': () => canvas(1024, 256, (g, w, h) => {
    g.fillStyle = BLACK; g.fillRect(0, 0, w, h);
    g.fillStyle = AMBER;
    for (let x = -h; x < w + h; x += 128) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 64, h); g.lineTo(x + 64 + h * 0.55, 0); g.lineTo(x + h * 0.55, 0); g.closePath(); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,0.92)'; g.fillRect(0, h * 0.42, w, h * 0.12);
    condensed(g, 34); g.fillStyle = BLACK; g.textBaseline = 'middle';
    for (let x = 40; x < w; x += 256) g.fillText('K N R', x, h * 0.485);
  }),
  'chevron': () => canvas(512, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    roundRect(g, 16, 16, w - 32, h - 32, 26); g.fillStyle = '#ffffff'; g.fill();
    roundRect(g, 38, 38, w - 76, h - 76, 18); g.fillStyle = BLACK; g.fill();
    g.fillStyle = AMBER;
    for (let i = 0; i < 3; i++) { const x = 92 + i * 110; g.beginPath(); g.moveTo(x, 110); g.lineTo(x + 70, 110); g.lineTo(x + 150, 256); g.lineTo(x + 70, 402); g.lineTo(x, 402); g.lineTo(x + 80, 256); g.closePath(); g.fill(); }
  }),
  'closed-sign': () => canvas(768, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    roundRect(g, 14, 14, w - 28, h - 28, 24); g.fillStyle = AMBER; g.fill();
    g.lineWidth = 12; g.strokeStyle = BLACK; roundRect(g, 34, 34, w - 68, h - 68, 16); g.stroke();
    g.fillStyle = BLACK; g.textAlign = 'center'; g.textBaseline = 'middle';
    condensed(g, 150); g.fillText('ROAD CLOSED', w / 2, h * 0.42, w - 100);
    condensed(g, 66, 800); g.fillText('RACE IN PROGRESS', w / 2, h * 0.74, w - 120);
  }),
  'finish-banner': () => canvas(2048, 512, (g, w, h) => {
    const sq = 64;
    for (let y = 0; y < h; y += sq) for (let x = 0; x < w; x += sq) { g.fillStyle = ((x + y) / sq) % 2 ? BLACK : '#f4f4f4'; g.fillRect(x, y, sq, sq); }
    roundRect(g, w * 0.3, h * 0.18, w * 0.4, h * 0.64, 30); g.fillStyle = BLACK; g.fill();
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; condensed(g, 230); g.fillText('FINISH', w / 2, h * 0.52);
  }),
  'skid-decal': () => canvas(1024, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (const y of [h * 0.3, h * 0.7]) {
      const grad = g.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, 'rgba(8,8,8,0)'); grad.addColorStop(0.15, 'rgba(8,8,8,0.85)'); grad.addColorStop(0.7, 'rgba(8,8,8,0.6)'); grad.addColorStop(1, 'rgba(8,8,8,0)');
      g.fillStyle = grad; g.fillRect(0, y - h * 0.1, w, h * 0.2);
    }
  }),
  'fx-glow': () => canvas(128, 128, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(255,236,190,1)'); grad.addColorStop(0.18, 'rgba(255,190,90,0.85)'); grad.addColorStop(0.5, 'rgba(255,150,40,0.22)'); grad.addColorStop(1, 'rgba(255,140,30,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  }),
  'fx-spark': () => canvas(256, 256, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.2, 'rgba(255,210,120,0.9)'); grad.addColorStop(1, 'rgba(255,160,40,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  })
};
for (const n of ['200', '150', '100', '50']) DRAW[`brake-${n}`] = () => canvas(512, 512, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  roundRect(g, 20, 20, w - 40, h - 40, 30); g.fillStyle = '#ffffff'; g.fill();
  g.lineWidth = 26; g.strokeStyle = BLACK; roundRect(g, 46, 46, w - 92, h - 92, 18); g.stroke();
  g.fillStyle = BLACK; g.textAlign = 'center'; g.textBaseline = 'middle'; condensed(g, n.length > 2 ? 250 : 320); g.fillText(n, w / 2, h * 0.54, w - 110);
});
// a gate's name board, lit amber on black
const nameBoard = (text) => canvas(1024, 192, (g, w, h) => {
  roundRect(g, 6, 6, w - 12, h - 12, 26); g.fillStyle = BLACK; g.fill();
  g.lineWidth = 8; g.strokeStyle = AMBER; g.stroke();
  g.fillStyle = AMBER; g.textAlign = 'center'; g.textBaseline = 'middle'; condensed(g, 112); g.fillText(text.toUpperCase(), w / 2, h * 0.54, w - 80);
});

// The pictures, each drawn at first and swapped for the one made offline once it's loaded (if the provenance lists it)
class Pictures {
  constructor() {
    this.tex = new Map();
    this.shipped = null;
    asset('assets/night-run/PROVENANCE.json').then((bytes) => {
      if (!bytes) return;
      try { this.shipped = JSON.parse(new TextDecoder().decode(bytes)); } catch { return; }
      // (Assets/Tools/night-run-assets writes { assets: { id: { ..., shipped: { file, sha256, ... } } } })
      for (const [id, a] of Object.entries(this.shipped?.assets || {})) if (a?.shipped?.file && DRAW[id]) this.upgrade(id, a.shipped.file);
    });
  }
  get(id) {
    let t = this.tex.get(id);
    if (!t) { t = DRAW[id] ? DRAW[id]() : DRAW['fx-glow'](); this.tex.set(id, t); }
    return t;
  }
  // the offline picture in place of the drawn one: the same texture, its image swapped
  upgrade(id, file) {
    const path = `assets/night-run/${file.split('/').pop()}`;
    const img = new Image();
    img.onload = () => { const t = this.get(id); t.image = img; t.needsUpdate = true; log(`[nightrun] ${id}: the made picture in place of the drawn one`); };
    img.src = path;
  }
  dispose() { for (const t of this.tex.values()) t.dispose(); this.tex.clear(); }
}

// --- shapes ----------------------------------------------------------------------------------------------------------
// a Type III barricade: two white legs, three striped rails, 2.4 m wide (local x across, faces +z)
function barricadeGeo() {
  const parts = [];
  for (const sx of [-1.05, 1.05]) parts.push(new THREE.BoxGeometry(0.09, 1.25, 0.09).translate(sx, 0.62, 0));
  for (const y of [0.45, 0.8, 1.15]) parts.push(new THREE.BoxGeometry(2.4, 0.2, 0.05).translate(0, y, 0));
  return merge(parts);
}
// a plastic water barrier, 2 m long, 0.85 m tall, tapered (local x along it, faces ±z)
function waterBarrierGeo() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.32, 0); shape.lineTo(0.32, 0); shape.lineTo(0.2, 0.55); shape.lineTo(0.12, 0.85); shape.lineTo(-0.12, 0.85); shape.lineTo(-0.2, 0.55); shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: 2, bevelEnabled: false });
  g.rotateY(Math.PI / 2).translate(-1, 0, 0);
  // its long faces take the wrap from end to end
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + 1) / 2, pos.getY(i) / 0.85);
  return g;
}
function merge(parts) {
  const out = new THREE.BufferGeometry(), arrs = { position: [], normal: [], uv: [] }, index = [];
  let base = 0;
  for (const p of parts) {
    const g = p.index ? p : p;
    for (const k of Object.keys(arrs)) arrs[k].push(...g.attributes[k].array);
    for (const i of g.index.array) index.push(i + base);
    base += g.attributes.position.count;
    g.dispose();
  }
  out.setAttribute('position', new THREE.Float32BufferAttribute(arrs.position, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(arrs.normal, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(arrs.uv, 2));
  out.setIndex(index);
  return out;
}

// --- loose things the car sends flying --------------------------------------------------------------------------------
const LOOSE = { barricade: { r: 1.25, fling: 0.75, lift: 0.16, drag: 0.04 }, water: { r: 1.05, fling: 0.55, lift: 0.08, drag: 0.09 } };

export class RaceDressing {
  constructor({ scene, cm }) {
    this.scene = scene;
    this.cm = cm;
    this.pics = new Pictures();
    this.group = new THREE.Group();
    this.group.name = 'NightRunDressing';
    this.group.visible = false;
    scene.add(this.group);
    this.t = 0;
    const basic = (o) => new THREE.MeshBasicNodeMaterial(o);
    const pic = (id, o = {}) => basic({ map: this.pics.get(id), transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, ...o });
    this.mats = {
      truss: basic({ color: 0x1c1c20 }), trussAmber: basic({ color: 0xffb21e }),
      logo: pic('logo-board'), finish: pic('finish-banner'), chevron: pic('chevron'), closed: pic('closed-sign', { side: THREE.FrontSide }),
      wrap: basic({ map: this.pics.get('barrier-wrap') }), barricade: basic({ color: 0xb9b9b9 }), stripes: basic({ color: 0xff7a12 }),
      lamp: basic({ color: 0x3a2a08 }), lampOn: basic({ color: 0xffb21e }),
      red: basic({ color: 0x2a0606 }), redOn: basic({ color: 0xff2a1c }), greenOn: basic({ color: 0x2bff6a }),
      bulb: basic({ color: 0xffd49a }), wire: basic({ color: 0x111111 }),
      glow: basic({ map: this.pics.get('fx-glow'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      spark: basic({ map: this.pics.get('fx-spark'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffc860 }),
      skid: basic({ map: this.pics.get('skid-decal'), transparent: true, depthWrite: false }),
      ribbon: basic({ color: 0xffb21e, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
    };
    for (const id of ['200', '150', '100', '50']) this.mats[`brake-${id}`] = pic(`brake-${id}`);
    this.mats.skid.polygonOffset = true; this.mats.skid.polygonOffsetFactor = -4;
    this.geos = {
      plane: new THREE.PlaneGeometry(1, 1), box: new THREE.BoxGeometry(1, 1, 1),
      barricade: barricadeGeo(), water: waterBarrierGeo(),
      lamp: new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10).rotateX(Math.PI / 2),
      light: new THREE.CylinderGeometry(0.32, 0.32, 0.12, 16).rotateX(Math.PI / 2),
      bulb: new THREE.SphereGeometry(0.07, 6, 4)
    };
    this.sparks = [];
    this.course = null;
  }

  // one of each shader, made only to compile a few seconds into play (main.js compileLater, detached)
  toPrepare() {
    const m = this.mats, g = this.geos;
    return [[g.box, m.truss], [g.plane, m.logo], [g.plane, m.chevron], [g.water, m.wrap], [g.barricade, m.barricade], [g.lamp, m.lampOn],
      [g.light, m.redOn], [g.bulb, m.bulb], [g.plane, m.glow], [g.plane, m.spark], [g.plane, m.skid], [g.plane, m.ribbon], [g.plane, m['brake-200']]]
      .map(([geo, mat]) => new THREE.Mesh(geo.clone(), mat));
  }

  ground(x, z) { return this.cm.getGroundHeight(x, z, 'car'); }
  add(mesh, name) { mesh.name = name; mesh.castShadow = mesh.receiveShadow = false; mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; this.built.add(mesh); return mesh; }
  // a plane standing up: centre (x, y, z), facing `yaw` (its front toward +z turned by yaw), w × h
  board(mat, x, y, z, yaw, w, h, name, list) {
    const m = this.add(new THREE.Mesh(this.geos.plane, mat), name);
    m.position.set(x, y, z); m.rotation.set(0, yaw, 0); m.scale.set(w, h, 1); m.updateMatrix();
    list?.push(m);
    return m;
  }
  // boxes of one material (the gantry's truss, the boards' posts) as one instanced mesh each
  queueBox(mat, x, y, z, yaw, sx, sy, sz) { (this.boxQueue.get(mat) || this.boxQueue.set(mat, []).get(mat)).push([x, y, z, yaw, sx, sy, sz]); }
  flushBoxes() {
    for (const [mat, list] of this.boxQueue) {
      const m = this.inst(this.geos.box, mat, list.length, 'truss');
      list.forEach(([x, y, z, yaw, sx, sy, sz], i) => { _e.set(0, yaw, 0, 'YXZ'); m.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(sx, sy, sz))); });
    }
    this.boxQueue.clear();
  }
  // boards that share a picture drawn as one instanced mesh (flush with `flushBoards` once the course is built)
  queueBoard(mat, x, y, z, yaw, w, h) { (this.boardQueue.get(mat) || this.boardQueue.set(mat, []).get(mat)).push([x, y, z, yaw, w, h]); }
  flushBoards() {
    for (const [mat, list] of this.boardQueue) {
      const m = this.inst(this.geos.plane, mat, list.length, 'boards');
      list.forEach(([x, y, z, yaw, w, h], i) => { _e.set(0, yaw, 0, 'YXZ'); m.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(w, h, 1))); });
    }
    this.boardQueue.clear();
  }
  inst(geo, mat, n, name) {
    const m = this.add(new THREE.InstancedMesh(geo, mat, Math.max(1, n)), name);
    m.count = n;
    return m;
  }

  // Everything for `course`: the gantry, the boards, the barriers and barricades (`barricades` from traffic.js
  // closeCourse), the lights; what was out for another course goes first
  build(course, barricades = [], gates = []) {
    this.clear();
    this.course = course;
    this.built = new THREE.Group();
    this.group.add(this.built);
    this.loose = [];
    this.lamps = [];
    this.startLights = [];
    this.gateBoards = [];
    this.boardQueue = new Map();
    this.boxQueue = new Map();
    this.buildGantry(course.finish);
    for (const g of gates) this.buildGateBoard(g);
    this.buildCorners(course);
    if (course.brakeFor) this.buildBrakeBoards(course);
    for (const b of barricades) this.buildBarricade(b);
    if (course.id === 'full' || course.id === 'sprint') this.buildStringLights();
    this.buildGrid(course.grid);
    this.buildRibbon(course);
    this.buildLoose();
    this.buildSparks();
    this.flushBoards();
    this.flushBoxes();
    this.group.updateMatrixWorld(true);
    log(`[nightrun] dressing for ${course.name}: ${this.loose.length} barriers and barricades, ${barricades.length} cross streets shut, ${this.gateBoards.length} gate boards`);
  }

  clear() {
    if (!this.built) return;
    this.built.removeFromParent();
    this.built.traverse((o) => { if (o.isInstancedMesh) o.dispose?.(); });
    for (const t of this.boardTex || []) t.dispose();
    this.boardTex = [];
    this.built = null;
    this.loose = [];
  }

  // The gantry over the line: truss towers either side, a beam across, the board on both faces, the start lights
  buildGantry(f) {
    const fx = Math.sin(f.heading), fz = Math.cos(f.heading), sx = fz, sz = -fx;
    const W = f.half + 2.2, H = 7.2, g0 = this.ground(f.x, f.z);
    for (const s of [-1, 1]) {
      const x = f.x + sx * W * s, z = f.z + sz * W * s, g = this.ground(x, z);
      this.queueBox(this.mats.truss, x, g + H / 2, z, f.heading, 0.7, H, 0.7);
      // amber bands up it
      for (let k = 1; k < 5; k++) this.queueBox(this.mats.trussAmber, x, g + k * 1.4, z, f.heading, 0.76, 0.12, 0.76);
    }
    this.queueBox(this.mats.truss, f.x, g0 + H - 0.4, f.z, f.heading, W * 2 + 0.7, 0.8, 0.8);
    // the board above the beam, both ways; the finish banner under it toward the line
    this.board(this.mats.logo, f.x - fx * 0.42, g0 + H + 1.1, f.z - fz * 0.42, f.heading + Math.PI, W * 1.55, W * 1.55 / 4, 'gantry board back');
    this.board(this.mats.logo, f.x + fx * 0.42, g0 + H + 1.1, f.z + fz * 0.42, f.heading, W * 1.55, W * 1.55 / 4, 'gantry board');
    this.board(this.mats.finish, f.x - fx * 0.45, g0 + H - 1.35, f.z - fz * 0.45, f.heading + Math.PI, W * 1.3, W * 1.3 / 4 * 0.55, 'finish banner');
    // five start lights under the beam, facing the grid
    for (let i = 0; i < 5; i++) {
      const o = (i - 2) * 0.85;
      const l = this.add(new THREE.Mesh(this.geos.light, this.mats.red), `start light ${i}`);
      l.position.set(f.x + sx * o - fx * 0.5, g0 + H - 1.35 + 0.0, f.z + sz * o - fz * 0.5); l.rotation.y = f.heading; l.updateMatrix();
      this.startLights.push(l);
    }
    // (lower, so they sit under the banner: the banner moves up out of the way)
    for (const l of this.startLights) { l.position.y = g0 + H - 2.55; l.updateMatrix(); }
  }

  // the start lights: 0 dark, 1-3 that many red (3, 2, 1 to go), 'go' every one green
  setStartLights(state) {
    if (state === this.lightState || !this.startLights) return;
    this.lightState = state;
    this.startLights.forEach((l, i) => {
      l.material = state === 'go' ? this.mats.greenOn : typeof state === 'number' && i < Math.min(5, state === 3 ? 2 : state === 2 ? 4 : 5) ? this.mats.redOn : this.mats.red;
    });
  }

  // a gate's name board on its bar, both faces
  buildGateBoard(g) {
    const fx = Math.sin(g.heading), fz = Math.cos(g.heading), y = this.ground(g.x, g.z) + 4.4 + 0.95;
    const tex = nameBoard(g.name);
    (this.boardTex ||= []).push(tex);
    const mat = new THREE.MeshBasicNodeMaterial({ map: tex, transparent: true, alphaTest: 0.02, side: THREE.DoubleSide });
    const w = Math.min(g.half * 1.3, 9);
    const b = this.board(mat, g.x - fx * 0.05, y, g.z - fz * 0.05, g.heading + Math.PI, w, w * 0.1875, `gate board ${g.name}`);
    this.gateBoards.push(b);
  }

  // At each corner: a wall of water barriers across the street straight on, chevrons on it pointing the turn's way
  buildCorners(course) {
    for (const c of corners(course, 0.25)) {
      const fx = Math.sin(c.before), fz = Math.cos(c.before), sx = fz, sz = -fx;
      // a kink (0.3 to 0.6 rad): two chevrons on its outside, 14 m before it, nothing across the road
      if (Math.abs(c.turn) < 0.6) {
        const out = c.turn > 0 ? -1 : 1; // (+ turns left: the outside is on the right)
        for (let i = 0; i < 2; i++) {
          const back = 16 - i * 9, x = c.x - fx * back + sx * out * 6.5, z = c.z - fz * back + sz * out * 6.5;
          this.queueBoard(this.mats.chevron, x, this.ground(x, z) + 1.6, z, c.before + Math.PI, c.turn > 0 ? -1.4 : 1.4, 1.4);
        }
        continue;
      }
      // straight on past the junction's far side
      const reach = 12, cx = c.x + fx * reach, cz = c.z + fz * reach;
      const n = 6;
      for (let i = 0; i < n; i++) {
        const o = (i - (n - 1) / 2) * 2.05;
        this.loose.push({ kind: 'water', x: cx + sx * o, z: cz + sz * o, yaw: c.before + Math.PI / 2 });
      }
      // chevrons on posts behind the wall, facing back up the street, arrows the way the lap turns (+ left: mirrored)
      for (let i = 0; i < 3; i++) {
        const o = (i - 1) * 2.6, x = cx + sx * o + fx * 0.9, z = cz + sz * o + fz * 0.9;
        // (the board faces back up the street, its +x to the driver's right: the picture's arrows point right, so a
        // left turn (+) mirrors it)
        this.queueBoard(this.mats.chevron, x, this.ground(x, z) + 1.85, z, c.before + Math.PI, c.turn > 0 ? -1.6 : 1.6, 1.6);
      }
    }
  }

  // brake boards at 200, 150, 100, 50 m before the Depot, on the right of the road
  buildBrakeBoards(course) {
    for (const d of [200, 150, 100, 50]) {
      const p = lapPoint(course.brakeFor - d, course);
      const rx = -Math.cos(p.heading), rz = Math.sin(p.heading); // the right hand of the way the lap runs
      const off = 10.5, x = p.x + rx * off, z = p.z + rz * off, g = this.ground(x, z);
      this.queueBox(this.mats.truss, x, g + 0.9, z, p.heading, 0.12, 1.8, 0.12);
      this.board(this.mats[`brake-${d}`], x, g + 2.4, z, p.heading + Math.PI, 1.6, 1.6, `brake ${d}`);
    }
  }

  // a cross street shut: barricades across it with the sign on the middle one and lamps on the ends
  buildBarricade(b) {
    const fx = Math.sin(b.heading), fz = Math.cos(b.heading), sx = fz, sz = -fx;
    // (back along its street until clear of the race's line: a barricade is never in the lane being raced)
    const line = this.course.line;
    let { x: bx, z: bz } = b;
    for (let k = 0; k < 12 && distToLine(line, bx, bz) < 9 + b.half * 0.4; k++) { bx -= fx * 2; bz -= fz * 2; }
    if (distToLine(line, bx, bz) < 9) return;
    const n = Math.max(2, Math.round((b.half * 2) / 2.6));
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * ((b.half * 2) / n);
      const x = bx + sx * o, z = bz + sz * o;
      if (distToLine(line, x, z) < 8) continue;
      const it = { kind: 'barricade', x, z, yaw: b.heading + Math.PI };
      this.loose.push(it);
      if (i === 0 || i === n - 1) this.lamps.push({ item: it, oy: 1.42 });
    }
    // (two boards back to back, one-sided, so it reads the right way round from the course and from the street)
    const gy = this.ground(bx, bz) + 2.05;
    this.queueBoard(this.mats.closed, bx - fx * 0.32, gy, bz - fz * 0.32, b.heading + Math.PI, 2.3, 1.53);
    this.queueBoard(this.mats.closed, bx - fx * 0.28, gy, bz - fz * 0.28, b.heading, 2.3, 1.53);
  }

  // string lights over N Fifth from Kerrytown past the market: wires across every 18 m, bulbs and their glow
  buildStringLights() {
    const bulbs = [];
    for (let z = -566; z <= -440; z += 18) {
      const x0 = 197 - (z + 566) * 0.03, x1 = 219 - (z + 566) * 0.03;
      const y0 = this.ground(x0, z) + 6, y1 = this.ground(x1, z) + 6;
      for (let k = 0; k <= 14; k++) {
        const t = k / 14, sag = Math.sin(Math.PI * t) * 1.1;
        bulbs.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - sag, z + Math.sin(k * 1.7) * 0.15]);
      }
    }
    const bm = this.inst(this.geos.bulb, this.mats.bulb, bulbs.length, 'string bulbs');
    const gm = this.inst(this.geos.plane, this.mats.glow, bulbs.length, 'string glow');
    bulbs.forEach(([x, y, z], i) => {
      bm.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.identity(), _s.set(1, 1, 1)));
      gm.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.identity(), _s.set(0.6, 0.6, 0.6)));
    });
    this.glowMesh = gm;
    this.glowAt = bulbs;
  }

  // tyre marks on the grid
  buildGrid(grid) {
    const fx = Math.sin(grid.heading), fz = Math.cos(grid.heading);
    const x = grid.x + fx * 2.5, z = grid.z + fz * 2.5;
    const m = this.add(new THREE.Mesh(this.geos.plane, this.mats.skid), 'grid marks');
    m.position.set(x, this.ground(x, z) + 0.05, z); m.rotation.set(-Math.PI / 2, 0, grid.heading + Math.PI / 2, 'YXZ');
    _e.set(-Math.PI / 2, grid.heading - Math.PI / 2, 0, 'YXZ'); m.quaternion.setFromEuler(_e);
    m.scale.set(9, 2.2, 1); m.updateMatrix();
  }

  // the whole lap as a glowing ribbon a little over the road, for the reveal from above
  buildRibbon(course) {
    const L = course.lap, pos = [], idx = [];
    const step = 4;
    const pts = [];
    for (let s = 0; s <= course.lapLength; s += step) pts.push(lapPoint(s, course));
    pts.forEach((p, i) => {
      const rx = Math.cos(p.heading), rz = -Math.sin(p.heading), y = this.ground(p.x, p.z) + 0.6;
      pos.push(p.x + rx * 2.2, y, p.z + rz * 2.2, p.x - rx * 2.2, y, p.z - rz * 2.2);
      if (i) idx.push((i - 1) * 2, (i - 1) * 2 + 1, i * 2, i * 2 + 1, i * 2, (i - 1) * 2 + 1);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    this.ribbon = this.add(new THREE.Mesh(g, this.mats.ribbon), 'reveal ribbon');
    this.ribbon.updateMatrix();
    this.ribbonGeo = g;
    void L;
  }
  setRibbon(a) { this.mats.ribbon.opacity = 0.85 * a; if (this.ribbon) this.ribbon.visible = a > 0.01; }

  // the loose things as instanced meshes, each at its home
  buildLoose() {
    const by = { barricade: [], water: [] };
    for (const it of this.loose) {
      it.g = this.ground(it.x, it.z);
      it.home = [it.x, it.z, it.yaw];
      Object.assign(it, { y: 0, vx: 0, vy: 0, vz: 0, tilt: 0, tiltVel: 0, tipYaw: 0, moving: false, i: by[it.kind].length }, LOOSE[it.kind]);
      by[it.kind].push(it);
    }
    this.looseMesh = {
      barricade: this.inst(this.geos.barricade, this.mats.barricade, by.barricade.length, 'barricades'),
      water: this.inst(this.geos.water, this.mats.wrap, by.water.length, 'water barriers')
    };
    this.lampMesh = this.inst(this.geos.lamp, this.mats.lampOn, this.lamps.length, 'barricade lamps');
    for (const it of this.loose) this.draw(it);
    this.lamps.forEach((l, i) => { l.i = i; this.drawLamp(l); });
  }
  matrixOf(it) {
    _e.set(it.tilt, it.yaw, 0, 'YXZ');
    _q.setFromEuler(_e);
    return _m.compose(_p.set(it.x, it.g + it.y, it.z), _q, _s.set(1, 1, 1));
  }
  draw(it) {
    const mesh = this.looseMesh[it.kind];
    mesh.setMatrixAt(it.i, this.matrixOf(it));
    mesh.instanceMatrix.needsUpdate = true;
  }
  drawLamp(l) {
    const it = l.item, m = this.matrixOf(it);
    _p.set(0, l.oy, 0).applyMatrix4(m);
    this.lampMesh.setMatrixAt(l.i, _m.compose(_p, _q.setFromRotationMatrix(m), _s.set(1, 1, 1)));
    this.lampMesh.instanceMatrix.needsUpdate = true;
  }

  // Every barrier and barricade back where it stood (each start and retry)
  reset() {
    for (const it of this.loose || []) {
      [it.x, it.z, it.yaw] = it.home;
      Object.assign(it, { y: 0, vx: 0, vy: 0, vz: 0, tilt: 0, tiltVel: 0, moving: false });
      this.draw(it);
    }
    for (const l of this.lamps || []) this.drawLamp(l);
    for (const s of this.sparks) s.life = 0;
    this.setStartLights(0);
  }

  // The car running into the loose things: each it reaches flies off ahead of it; gives what share of its speed it keeps
  strike(car) {
    const sp = car.speed || 0;
    if (!this.loose?.length || Math.abs(sp) < 1) return 1;
    const sn = Math.sin(car.heading), cs = Math.cos(car.heading), px = car.position.x, pz = car.position.z;
    let keep = 1;
    for (const it of this.loose) {
      const dx = it.x - px, dz = it.z - pz;
      if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue;
      const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
      if (Math.abs(lx) > 1.0 + it.r * 0.6 || Math.abs(lz) > 2.35 + it.r * 0.5) continue;
      const rel = Math.hypot(it.vx - sn * sp, it.vz - cs * sp);
      if (rel < 1.5) continue;
      const side = Math.sign(lx) || 1, across = (0.25 + Math.random() * 0.35) * Math.abs(sp) * side;
      it.vx = sn * sp * it.fling + cs * across;
      it.vz = cs * sp * it.fling - sn * across;
      it.vy = Math.min(8, 1.2 + Math.abs(sp) * it.lift);
      it.tiltVel = 3 + Math.abs(sp) * 0.3;
      it.tipYaw = Math.atan2(it.vx, it.vz);
      it.moving = true;
      keep *= 1 - it.drag;
      this.burst(it.x, it.g + 0.8, it.z, 6, 0xffd08a);
      this.onHit?.(it, Math.abs(sp));
    }
    return keep;
  }

  // sparks: a few additive quads flung out from a point, falling, fading (the finish's burst, a hit's flash)
  buildSparks() {
    const N = 160;
    this.sparkMesh = this.inst(this.geos.plane, this.mats.spark, N, 'sparks');
    this.sparks = Array.from({ length: N }, () => ({ life: 0 }));
    for (let i = 0; i < N; i++) this.sparkMesh.setMatrixAt(i, ZERO);
  }
  burst(x, y, z, n, color, speed = 6) {
    void color;
    for (const s of this.sparks) {
      if (n <= 0) break;
      if (s.life > 0) continue;
      const a = Math.random() * Math.PI * 2, up = 0.4 + Math.random() * 0.9, v = speed * (0.4 + Math.random() * 0.8);
      Object.assign(s, { x, y, z, vx: Math.cos(a) * v, vy: up * v, vz: Math.sin(a) * v, life: 0.7 + Math.random() * 0.7, size: 0.25 + Math.random() * 0.35 });
      n--;
    }
  }
  // the finish: sparks off both gantry towers' tops (a big burst for a new best)
  celebrate(big) {
    const f = this.course?.finish;
    if (!f) return;
    const sx = Math.cos(f.heading), sz = -Math.sin(f.heading), W = f.half + 2.2, g = this.ground(f.x, f.z);
    for (const s of [-1, 1]) this.burst(f.x + sx * W * s, g + 7.4, f.z + sz * W * s, big ? 60 : 24, 0xffc860, big ? 11 : 7);
  }

  update(dt, camera) {
    if (!this.group.visible || !this.built) return;
    this.t += dt;
    // the loose things in flight: falling, sliding, tipping over, settling
    for (const it of this.loose) {
      if (!it.moving) continue;
      it.vy -= 9.8 * dt;
      it.y += it.vy * dt; it.x += it.vx * dt; it.z += it.vz * dt;
      it.tilt = Math.min(Math.PI / 2, it.tilt + it.tiltVel * dt);
      if (it.y <= 0) {
        it.y = 0; it.vy = 0;
        const f = Math.exp(-dt * 6); it.vx *= f; it.vz *= f;
        if (Math.hypot(it.vx, it.vz) < 0.2) { it.moving = false; it.vx = it.vz = 0; }
      }
      this.draw(it);
    }
    for (const l of this.lamps) this.drawLamp(l);
    // the barricades' lamps blink, out of step
    this.mats.lampOn.color.setHex(Math.sin(this.t * 6.5) > 0 ? 0xffb21e : 0x4a3008);
    // the string lights' glow turned to face the camera, breathing a little
    if (this.glowMesh && camera) {
      _q.copy(camera.quaternion);
      const k = 0.55 + 0.07 * Math.sin(this.t * 2.1);
      for (let i = 0; i < this.glowAt.length; i++) {
        const [x, y, z] = this.glowAt[i];
        this.glowMesh.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q, _s.set(k, k, k)));
      }
      this.glowMesh.instanceMatrix.needsUpdate = true;
    }
    // sparks
    if (this.sparkMesh) {
      let any = false;
      this.sparks.forEach((s, i) => {
        if (s.life <= 0) { if (s.was) { this.sparkMesh.setMatrixAt(i, ZERO); s.was = false; any = true; } return; }
        s.life -= dt; s.vy -= 9.8 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        const k = s.size * Math.max(0, Math.min(1, s.life * 2));
        this.sparkMesh.setMatrixAt(i, s.life > 0 && camera ? _m.compose(_p.set(s.x, s.y, s.z), _q.copy(camera.quaternion), _s.set(k, k, k)) : ZERO);
        s.was = true; any = true;
      });
      if (any) this.sparkMesh.instanceMatrix.needsUpdate = true;
    }
    this.built.updateMatrixWorld(true);
  }

  // Tail-light trails: two red ribbons behind every car going fast (the player's and the rivals'), fading along their
  // length; one dynamic mesh for all of them. `cars`: [{ x, y, z, heading, speed, id }]
  buildTrails() {
    const T = this.trailN = 22, MAX = 14; // points per trail, trails at most (7 cars)
    this.trails = new Map();
    const g = new THREE.BufferGeometry();
    this.trailPos = new Float32Array(MAX * T * 2 * 3);
    this.trailAlpha = new Float32Array(MAX * T * 2);
    const idx = [];
    for (let t = 0; t < MAX; t++) for (let i = 0; i < T - 1; i++) {
      const a = (t * T + i) * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.trailPos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.trailAlpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    this.trailGeo = g;
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    mat.colorNode = vec3(1.0, 0.08, 0.05).mul(attribute('alpha', 'float')).mul(1.6);
    this.mats.trail = mat;
    const m = new THREE.Mesh(g, mat);
    m.name = 'tail-light trails'; m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 4;
    this.group.add(m);
    this.trailMesh = m;
    this.trailMax = MAX;
  }
  updateTrails(cars, camera) {
    if (!this.trailMesh) this.buildTrails();
    const T = this.trailN, pos = this.trailPos, al = this.trailAlpha;
    let slot = 0;
    for (const c of cars) {
      for (const side of [-1, 1]) {
        if (slot >= this.trailMax) break;
        const key = `${c.id}:${side}`;
        let tr = this.trails.get(key);
        if (!tr) { tr = { pts: [], fade: 0 }; this.trails.set(key, tr); }
        const sn = Math.sin(c.heading), cs = Math.cos(c.heading), back = c.back ?? 2.25, half = c.lamp ?? 0.68;
        const x = c.x - sn * back + cs * half * side, z = c.z - cs * back - sn * half * side, y = (c.y ?? 0) + 0.78;
        tr.pts.unshift(x, y, z);
        if (tr.pts.length > T * 3) tr.pts.length = T * 3;
        tr.fade += ((Math.max(0, Math.min(1, ((c.speed || 0) - 18) / 22))) - tr.fade) * 0.15;
        // a ribbon facing the camera along the points
        const n = tr.pts.length / 3;
        for (let i = 0; i < T; i++) {
          const j = Math.min(i, n - 1) * 3;
          const px = tr.pts[j], py = tr.pts[j + 1], pz = tr.pts[j + 2];
          const k = Math.min(i + 1, n - 1) * 3, dx = tr.pts[k] - px, dz = tr.pts[k + 2] - pz, l = Math.hypot(dx, dz) || 1;
          const w = 0.09 * (1 - i / T), ox = -dz / l * w, oz = dx / l * w;
          const v = (slot * T + i) * 2;
          pos.set([px + ox, py, pz + oz], v * 3); pos.set([px - ox, py, pz - oz], v * 3 + 3);
          const a = tr.fade * (1 - i / (T - 1)) ** 1.6;
          al[v] = al[v + 1] = a;
        }
        slot++;
      }
    }
    for (let v = slot * T * 2; v < this.trailMax * T * 2; v++) al[v] = 0;
    this.trailGeo.attributes.position.needsUpdate = true;
    this.trailGeo.attributes.alpha.needsUpdate = true;
    void camera;
  }

  // The player's car's underglow: lantern amber on the road under it, as the rivals carry their own colours
  updateUnderglow(car) {
    if (!this.glowCar) {
      const m = new THREE.MeshBasicNodeMaterial({ map: this.pics.get('fx-glow'), color: 0xffb21e, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
      m.polygonOffset = true; m.polygonOffsetFactor = -6;
      this.mats.underglow = m;
      this.glowCar = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m);
      this.glowCar.name = 'player underglow'; this.glowCar.matrixAutoUpdate = false; this.glowCar.frustumCulled = false; this.glowCar.renderOrder = 2;
      this.group.add(this.glowCar);
    }
    const g = this.glowCar, p = car.position;
    g.position.set(p.x, this.ground(p.x, p.z) + 0.07, p.z);
    g.rotation.set(0, car.heading, 0);
    g.scale.set(3.6, 1, 6.4);
    g.updateMatrix(); g.updateMatrixWorld(true);
    this.mats.underglow.opacity = 0.75 + 0.15 * Math.sin(this.t * 3.1);
  }

  show(on) { this.group.visible = !!on; if (!on) this.trails?.clear(); }

  dispose() {
    this.clear();
    this.group.removeFromParent();
    for (const g of Object.values(this.geos)) g.dispose();
    this.ribbonGeo?.dispose();
    for (const m of Object.values(this.mats)) m.dispose();
    this.pics.dispose();
  }
}
