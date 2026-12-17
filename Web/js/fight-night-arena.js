import * as THREE from 'three/webgpu';
import { uv, time, sin, cos, abs, pow, smoothstep, mix, float, vec3, texture, normalView, positionLocal } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stadiumGround } from './terrain.js';
import { STADIUM, radiiAt, FIELD_Y } from './stadium-shape.js';
import { cityUniforms } from './tsl-materials.js';
import { phoneCanvas } from './device-tier.js';

// Fight Night at the Big House, layer 1: the arena (docs/fight-night.md). A ring at midfield, an entrance ramp from a
// stage and arch at the north end zone, lights over it all, a glow over the bowl and FIGHT NIGHT – LIVE on both video
// boards. No real lights: every lamp is a glowing surface or an additive beam that reads the town's night (the same
// uInteriorGlow the windows use), so the arena costs a few dozen draws and nothing per frame on the CPU.
//
// Built in the field's own frame (as landmarks.js lays the field out): x across the field, z along it (-z to the north
// end zone, under the north video board), y up from the turf.

const RING = 7.3, ROPES = 6.1, DECK = 1.2;    // the platform's side, the square inside the ropes, the canvas's height
const POST = ROPES / 2 + 0.12;                // the corner posts, just outside the ropes
const STAGE_Z0 = -55, STAGE_Z1 = -48, STAGE_W = 16;
const RAMP_W = 3.6, RAMP_TOP = 0.4;
const TRUSS = 7.6, TRUSS_Y = 11;              // the four lighting towers' corners and their height
const MAIZE = 0xffcb05, BLUE = 0x00274c;

// 0 by day to 1 at night, as the houses' windows (houses.js)
const night = smoothstep(0.7, 1.45, cityUniforms.uInteriorGlow);

function canvasTexture(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(phoneCanvas(cv)); // (half its size on a phone)
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// A surface that glows: `day` of its color by day, `nightGlow` at night (bloom picks the bright ones up)
function glowMaterial(hex, day, nightGlow, opts = {}) {
  const m = new THREE.MeshStandardNodeMaterial({ color: hex, roughness: 0.6, ...opts });
  const c = new THREE.Color(hex);
  m.emissiveNode = vec3(c.r, c.g, c.b).mul(mix(float(day), float(nightGlow), night));
  return m;
}

// A light's beam: an open cone, added over what's behind it, brightest along its middle and near the lamp, only at night
function beamMaterial(hex, strength, pulse = null) {
  const c = new THREE.Color(hex);
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending });
  const core = pow(abs(normalView.z), float(1.6));            // soft edges: faint where the cone is seen side-on
  const lampward = mix(float(0.25), float(1), uv().y);        // the cone's top (uv.y 1) is at the lamp
  let k = core.mul(lampward).mul(night).mul(strength);
  if (pulse) k = k.mul(sin(time.mul(pulse.rate).add(pulse.phase)).mul(0.35).add(0.65));
  m.colorNode = vec3(c.r, c.g, c.b);
  m.opacityNode = k;
  return m;
}

const UP = new THREE.Vector3(0, 1, 0);
// A cone from a lamp at `from` down to `to` ([x, y, z] in the arena's frame), `r` wide where it lands
function coneBetween(from, to, r, r0 = 0.18) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const dir = a.clone().sub(b), len = dir.length();
  const geo = new THREE.CylinderGeometry(r0, r, len, 20, 1, true); // (top at the lamp: uv.y 1)
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()));
  geo.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return geo;
}

function buildFightNightArena(group) {
  const G = stadiumGround();
  const P = STADIUM.pitch;
  const turf = G + FIELD_Y + 0.03; // the turf's top (landmarks.js)
  const yaw = Math.PI / 2 - P.angle; // as the field is turned
  const arena = new THREE.Group();
  arena.name = 'FightNightArena';
  arena.position.set(P.cx, turf, P.cz);
  arena.rotation.y = yaw;
  group.add(arena);

  // Pieces gathered by material and merged into one mesh each: a handful of draws for the whole arena
  const parts = new Map();
  const add = (mat, geo) => { if (!parts.has(mat)) parts.set(mat, []); parts.get(mat).push(geo); };
  const box = (mat, x0, x1, y0, y1, z0, z1) =>
    add(mat, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
  // a bar from a to b, `r` thick
  const bar = (mat, a, b, r, sides = 8) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
    const geo = new THREE.CylinderGeometry(r, r, len, sides, 1);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
    add(mat, geo.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2));
  };

  const steel = new THREE.MeshStandardNodeMaterial({ color: 0x2b2f35, metalness: 0.7, roughness: 0.4 });
  const truss = new THREE.MeshStandardNodeMaterial({ color: 0x9aa0a8, metalness: 0.8, roughness: 0.35 });
  const deck = new THREE.MeshStandardNodeMaterial({ color: 0x141518, roughness: 0.8 });
  const ledMaize = glowMaterial(MAIZE, 0.35, 3.2);
  const ledBlue = glowMaterial(0x2f7bff, 0.25, 3.0);
  const lens = glowMaterial(0xfff4dc, 0.1, 6.0);

  // ---- The ring ----
  // the canvas: light gray, a Michigan-blue band round its edge with FIGHT NIGHT on each side, a maize M in the middle
  const canvasTex = canvasTexture(1024, 1024, (g, w, h) => {
    g.fillStyle = '#e8e6e1'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#00274c'; g.fillRect(0, 0, w, 110); g.fillRect(0, h - 110, w, 110); g.fillRect(0, 0, 110, h); g.fillRect(w - 110, 0, 110, h);
    g.fillStyle = '#ffcb05';
    g.font = '900 70px "Helvetica Neue", Helvetica, Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) {
      g.save(); g.translate(w / 2, h / 2); g.rotate((i * Math.PI) / 2);
      g.fillText('FIGHT NIGHT AT THE BIG HOUSE', 0, h / 2 - 55, w - 260);
      g.restore();
    }
    g.beginPath(); g.arc(w / 2, h / 2, 190, 0, Math.PI * 2); g.fillStyle = '#00274c'; g.fill();
    g.fillStyle = '#ffcb05'; g.font = '900 290px "Arial Black", "Helvetica Neue", Arial, sans-serif';
    g.fillText('M', w / 2, h / 2 + 12);
  });
  const canvasMat = new THREE.MeshStandardNodeMaterial({ map: canvasTex, roughness: 0.9 });
  // lit by the spots overhead at night
  canvasMat.emissiveNode = texture(canvasTex).rgb.mul(night.mul(0.6));
  add(canvasMat, new THREE.PlaneGeometry(RING, RING).rotateX(-Math.PI / 2).translate(0, DECK + 0.005, 0));
  box(deck, -RING / 2, RING / 2, 0, DECK, -RING / 2, RING / 2);
  // the skirt round it: blue, FIGHT NIGHT in maize, the same picture on all four sides
  const skirtTex = canvasTexture(1024, 168, (g, w, h) => {
    g.fillStyle = '#00274c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffcb05'; g.fillRect(0, 0, w, 12);
    g.font = '900 96px "Helvetica Neue", Helvetica, Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('FIGHT NIGHT', w / 2, h / 2 + 6, w - 80);
  });
  const skirtMat = new THREE.MeshStandardNodeMaterial({ map: skirtTex, roughness: 0.85 });
  skirtMat.emissiveNode = texture(skirtTex).rgb.mul(mix(float(0.05), float(0.45), night));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    add(skirtMat, new THREE.PlaneGeometry(RING, DECK).translate(0, DECK / 2, RING / 2 + 0.01).rotateY(a));
  }
  // the four corner posts, their turnbuckle pads (one corner red, one blue, two white) and three ropes a side
  const pads = [glowMaterial(0xc8102e, 0.05, 0.4), glowMaterial(0x1f4fbf, 0.05, 0.4), glowMaterial(0xf0f0f0, 0.02, 0.25)];
  const ropeMats = [new THREE.MeshStandardNodeMaterial({ color: 0xf2f2ee, roughness: 0.5 }), glowMaterial(MAIZE, 0.05, 0.5),
    new THREE.MeshStandardNodeMaterial({ color: 0x0b2a5c, roughness: 0.5 })];
  const corners = [[-POST, -POST], [POST, -POST], [POST, POST], [-POST, POST]];
  corners.forEach(([x, z], i) => {
    bar(steel, [x, DECK, z], [x, DECK + 1.55, z], 0.07, 10);
    const pad = pads[i < 2 ? i : 2];
    const inX = -Math.sign(x) * 0.12, inZ = -Math.sign(z) * 0.12;
    box(pad, x + inX - 0.13, x + inX + 0.13, DECK + 0.3, DECK + 1.45, z + inZ - 0.13, z + inZ + 0.13);
  });
  [0.45, 0.85, 1.25].forEach((h, k) => {
    for (let i = 0; i < 4; i++) {
      const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % 4];
      bar(ropeMats[2 - k], [ax, DECK + h, az], [bx, DECK + h, bz], 0.03, 6);
    }
  });
  // steps up from the ramp on the north side: one wide step, then the apron
  box(deck, -0.8, 0.8, 0, 0.8, -RING / 2 - 1, -RING / 2);

  // ---- The ramp, the stage and its arch at the north end zone ----
  const rampZ0 = STAGE_Z1 + 0.5, rampZ1 = -RING / 2 - 1;
  box(deck, -RAMP_W / 2, RAMP_W / 2, 0, RAMP_TOP, rampZ0, rampZ1);
  // LED strips down both edges, maize, and blue along its foot
  for (const s of [-1, 1]) box(ledMaize, s * RAMP_W / 2 - 0.06, s * RAMP_W / 2 + 0.06, RAMP_TOP - 0.25, RAMP_TOP + 0.03, rampZ0, rampZ1);
  box(deck, -STAGE_W / 2, STAGE_W / 2, 0, DECK, STAGE_Z0, STAGE_Z1);
  box(deck, -3, 3, 0, 0.8, STAGE_Z1, STAGE_Z1 + 0.5); // a step down to the ramp
  box(ledBlue, -STAGE_W / 2, STAGE_W / 2, DECK - 0.12, DECK + 0.02, STAGE_Z1 - 0.05, STAGE_Z1 + 0.05);
  // the arch: two glowing pillars and a beam across with the show's name on it
  const ARCH_Z = STAGE_Z0 + 1.6, ARCH_X = 6.5, ARCH_TOP = DECK + 9;
  for (const s of [-1, 1]) {
    box(steel, s * ARCH_X - 0.7, s * ARCH_X + 0.7, DECK, ARCH_TOP, ARCH_Z - 0.7, ARCH_Z + 0.7);
    box(ledMaize, s * ARCH_X - 0.72, s * ARCH_X + 0.72, DECK + 0.3, ARCH_TOP - 2.2, ARCH_Z + 0.68, ARCH_Z + 0.74);
    box(ledBlue, s * ARCH_X - 0.06, s * ARCH_X + 0.06, DECK + 0.3, ARCH_TOP - 2.2, ARCH_Z + 0.74, ARCH_Z + 0.78);
  }
  box(steel, -ARCH_X - 0.7, ARCH_X + 0.7, ARCH_TOP - 2.2, ARCH_TOP, ARCH_Z - 0.7, ARCH_Z + 0.7);
  const signTex = canvasTexture(1600, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#00142b'); grad.addColorStop(0.5, '#00274c'); grad.addColorStop(1, '#00142b');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.font = '900 170px "Helvetica Neue", Helvetica, Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 10; g.strokeStyle = '#ffffff'; g.strokeText('FIGHT NIGHT', w / 2, h / 2 + 8, w - 120);
    g.fillStyle = '#ffcb05'; g.fillText('FIGHT NIGHT', w / 2, h / 2 + 8, w - 120);
  });
  const signMat = new THREE.MeshStandardNodeMaterial({ map: signTex, roughness: 0.5 });
  signMat.emissiveNode = texture(signTex).rgb.mul(mix(float(0.5), float(2.4), night));
  add(signMat, new THREE.PlaneGeometry(ARCH_X * 2 + 1.2, 2.0).translate(0, ARCH_TOP - 1.1, ARCH_Z + 0.72));
  // a video wall behind the arch: maize and blue bands that glow
  const wallTex = canvasTexture(512, 256, (g, w, h) => {
    for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#ffcb05' : '#0b3a8c'; g.fillRect((i * w) / 16, 0, w / 16 + 1, h); }
    const fade = g.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, 'rgba(0,0,0,0.55)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = fade; g.fillRect(0, 0, w, h);
  });
  const wallMat = new THREE.MeshStandardNodeMaterial({ map: wallTex, roughness: 0.4 });
  wallMat.emissiveNode = texture(wallTex).rgb.mul(mix(float(0.3), float(1.6), night));
  add(wallMat, new THREE.PlaneGeometry(ARCH_X * 2 - 1.4, 6).translate(0, DECK + 3.2, ARCH_Z - 0.3));
  box(steel, -ARCH_X, ARCH_X, DECK, DECK + 6.3, ARCH_Z - 0.65, ARCH_Z - 0.35);

  // ---- The lighting rig over the ring: four towers and a square truss, cans hung under it ----
  for (const [x, z] of [[-TRUSS, -TRUSS], [TRUSS, -TRUSS], [TRUSS, TRUSS], [-TRUSS, TRUSS]]) {
    box(truss, x - 0.25, x + 0.25, 0, TRUSS_Y + 0.25, z - 0.25, z + 0.25);
    box(steel, x - 0.6, x + 0.6, 0, 0.15, z - 0.6, z + 0.6); // its base plate
  }
  for (const s of [-1, 1]) {
    box(truss, -TRUSS, TRUSS, TRUSS_Y - 0.25, TRUSS_Y + 0.25, s * TRUSS - 0.25, s * TRUSS + 0.25);
    box(truss, s * TRUSS - 0.25, s * TRUSS + 0.25, TRUSS_Y - 0.25, TRUSS_Y + 0.25, -TRUSS, TRUSS);
  }
  // the cans: eight spots on the ring (their lenses glow), and on each tower two washes aimed out at the sideline stands
  const spots = [];
  for (const s of [-1, 1]) for (const t of [-0.45, 0.45]) {
    spots.push([s * TRUSS, TRUSS_Y - 0.5, t * TRUSS], [t * TRUSS, TRUSS_Y - 0.5, s * TRUSS]);
  }
  for (const [x, y, z] of spots) {
    box(steel, x - 0.25, x + 0.25, y - 0.35, y + 0.25, z - 0.25, z + 0.25);
    box(lens, x - 0.2, x + 0.2, y - 0.37, y - 0.34, z - 0.2, z + 0.2);
  }

  // Merge each material's pieces into one mesh
  for (const [mat, geos] of parts) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
    mesh.castShadow = mat !== lens && mat !== canvasMat;
    mesh.receiveShadow = true;
    // the small pieces go from far off (not the deck, stage and lights, seen from the stands' top rows)
    if (ropeMats.includes(mat) || pads.includes(mat)) mesh.userData.cullDistance = 450;
    mesh.name = 'FightNightArena';
    arena.add(mesh);
    for (const g of geos) g.dispose();
  }

  // ---- The light: beams, washes, a pool round the ring, searchlights and the glow over the bowl ----
  const beam = (geos, mat, name) => {
    const m = new THREE.Mesh(mergeGeometries(geos), mat);
    m.name = name;
    m.renderOrder = 2;
    m.castShadow = m.receiveShadow = false;
    arena.add(m);
    for (const g of geos) g.dispose();
    return m;
  };
  // the spots onto the canvas
  beam(spots.map(([x, y, z]) => coneBetween([x, y - 0.4, z], [x * 0.12, DECK, z * 0.12], 1.9)),
    beamMaterial(0xfff1d6, 0.22), 'FightNightSpotBeams');
  // two follow spots on the arch, down the ramp
  beam([-1, 1].map((s) => coneBetween([s * ARCH_X, ARCH_TOP + 0.2, ARCH_Z + 1], [0, RAMP_TOP, -28 + s * 8], 2.6)),
    beamMaterial(0xffffff, 0.16), 'FightNightRampBeams');
  // the washes: from each tower out to the stands along both sidelines, maize and blue, pulsing in turn
  const washes = { maize: [], blue: [] };
  [[-TRUSS, -TRUSS], [TRUSS, -TRUSS], [TRUSS, TRUSS], [-TRUSS, TRUSS]].forEach(([x, z], i) => {
    const sx = Math.sign(x);
    washes.maize.push(coneBetween([x, TRUSS_Y + 0.2, z], [sx * 46, 10, z * 2.4], 7));
    washes.blue.push(coneBetween([x, TRUSS_Y + 0.2, z], [sx * 44, 6, z * 4.8 + (i % 2 ? 6 : -6)], 7));
  });
  beam(washes.maize, beamMaterial(MAIZE, 0.18, { rate: 1.3, phase: 0 }), 'FightNightWashMaize');
  beam(washes.blue, beamMaterial(0x2a6bff, 0.24, { rate: 1.3, phase: Math.PI }), 'FightNightWashBlue');

  // a pool of colored light on the turf round the ring, turning slowly between blue and maize
  {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const d = uv().sub(0.5).length().mul(2);                    // 0 in the middle, 1 at the edge
    const swing = sin(time.mul(0.5)).mul(0.5).add(0.5);
    m.colorNode = mix(vec3(0.16, 0.42, 1.0), vec3(1.0, 0.8, 0.05), swing);
    m.opacityNode = smoothstep(1.0, 0.35, d).mul(night).mul(0.35);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(26, 26).rotateX(-Math.PI / 2).translate(0, 0.08, 0), m);
    pool.name = 'FightNightPool';
    pool.renderOrder = 1;
    arena.add(pool);
  }

  // two searchlights on the stage, sweeping the sky: seen from across town. Each cone's foot is at its lamp; the
  // vertex shader tilts it and turns it round with the clock (no CPU work)
  for (const s of [-1, 1]) {
    const geo = new THREE.CylinderGeometry(7, 0.5, 260, 20, 1, true).translate(0, 130, 0); // (uv.y 0 at the lamp)
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, fog: false });
    const p = positionLocal;
    const tilt = sin(time.mul(0.31).add(s)).mul(0.18).add(0.42), turn = time.mul(0.22).add(s > 0 ? 0 : Math.PI);
    const y1 = p.y.mul(cos(tilt)).sub(p.z.mul(sin(tilt))), z1 = p.y.mul(sin(tilt)).add(p.z.mul(cos(tilt)));
    m.positionNode = vec3(p.x.mul(cos(turn)).add(z1.mul(sin(turn))), y1, p.x.negate().mul(sin(turn)).add(z1.mul(cos(turn))));
    m.colorNode = vec3(0.85, 0.9, 1.0);
    m.opacityNode = pow(float(1).sub(uv().y), float(1.4)).mul(night).mul(0.16);
    const sl = new THREE.Mesh(geo, m);
    sl.name = 'FightNightSearchlight';
    sl.position.set(s * (STAGE_W / 2 - 1), DECK, STAGE_Z0 + 0.8);
    sl.frustumCulled = false; // (it swings out of its resting bounds)
    sl.renderOrder = 3;
    arena.add(sl);
    // its lamp
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.9, 14), lens);
    lamp.position.set(s * (STAGE_W / 2 - 1), DECK + 0.45, STAGE_Z0 + 0.8);
    arena.add(lamp);
  }

  // the glow over the bowl: a low dome from rim to rim, faint and warm, brightest at its foot; drawn from outside only
  // (from inside the bowl you see the beams, not a haze) and through the fog, so it reads from across town
  {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      fog: false, side: THREE.FrontSide });
    m.colorNode = vec3(1.0, 0.82, 0.55);
    m.opacityNode = pow(float(1).sub(uv().y), float(1.8)).mul(night).mul(0.22);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2), m);
    dome.scale.set(118, 55, 140);
    dome.position.y = 19; // the rim, over the turf
    dome.name = 'FightNightGlow';
    dome.renderOrder = 4;
    arena.add(dome);
  }

  // ---- FIGHT NIGHT – LIVE over each video board's GO BLUE (landmarks.js boards, in the town's frame) ----
  const bannerTex = canvasTexture(1240, 400, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#120a2a'); bg.addColorStop(1, '#00274c');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffcb05'; g.lineWidth = 14; g.strokeRect(22, 22, w - 44, h - 44);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffcb05';
    g.font = '900 190px "Helvetica Neue", Helvetica, Arial, sans-serif';
    g.fillText('FIGHT NIGHT', w / 2, 158, w - 120);
    g.font = '900 96px "Helvetica Neue", Helvetica, Arial, sans-serif';
    g.fillStyle = '#ffffff';
    g.fillText('–  LIVE', w / 2 + 40, 300);
    g.beginPath(); g.arc(w / 2 - 150, 300, 26, 0, Math.PI * 2); g.fillStyle = '#ff2a2a'; g.fill();
  });
  const bannerMat = new THREE.MeshBasicNodeMaterial({ map: bannerTex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const s of [-1, 1]) {
    const bz = STADIUM.cz + s * (radiiAt(s < 0 ? -Math.PI / 2 : Math.PI / 2)[1] - 2);
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(31, 10), bannerMat);
    banner.position.set(STADIUM.cx, G + 23.5, bz - s * 1.12);
    if (s > 0) banner.rotation.y = Math.PI;
    banner.name = 'FightNightBanner';
    group.add(banner);
  }

  // ---- What the player meets: the ring, its step, the ramp, the stage, the arch and the towers, solid; each reaches
  // 2 m under the turf, so a person steps up onto any whose top is within a step (controllers.js personRoof), and the
  // ropes stand round the canvas (Layer 4 takes the player in through them) ----
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  const colliders = [];
  const solid = (x0, x1, z0, z1, top) => {
    const lx = (x0 + x1) / 2, lz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2;
    // the arena's frame turned by `yaw` (three's rotation.y): local x is (cs, -sn) in the town, local z (sn, cs)
    const x = P.cx + lx * cs + lz * sn, z = P.cz - lx * sn + lz * cs;
    const ux = cs, uz = -sn;
    const ex = Math.abs(ux) * hx + Math.abs(uz) * hz, ez = Math.abs(uz) * hx + Math.abs(ux) * hz;
    colliders.push({ minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, minY: turf - 2, maxY: turf + top,
      obb: { cx: x, cz: z, hx, hz, cs: ux, sn: -uz }, solid: true, fightNight: true });
  };
  solid(-RING / 2, RING / 2, -RING / 2, RING / 2, DECK);
  solid(-0.8, 0.8, -RING / 2 - 1, -RING / 2, 0.8);
  solid(-RAMP_W / 2, RAMP_W / 2, rampZ0, rampZ1, RAMP_TOP);
  solid(-STAGE_W / 2, STAGE_W / 2, STAGE_Z0, STAGE_Z1, DECK);
  solid(-3, 3, STAGE_Z1, STAGE_Z1 + 0.5, 0.8);
  const R = POST + 0.05;
  for (const s of [-1, 1]) {
    solid(-R, R, s * R - 0.1, s * R + 0.1, DECK + 1.4);
    solid(s * R - 0.1, s * R + 0.1, -R, R, DECK + 1.4);
    solid(s * ARCH_X - 0.7, s * ARCH_X + 0.7, ARCH_Z - 0.7, ARCH_Z + 0.7, ARCH_TOP);
  }
  solid(-ARCH_X, ARCH_X, ARCH_Z - 0.65, ARCH_Z - 0.35, DECK + 6.3);
  for (const [x, z] of [[-TRUSS, -TRUSS], [TRUSS, -TRUSS], [TRUSS, TRUSS], [-TRUSS, TRUSS]]) solid(x - 0.3, x + 0.3, z - 0.3, z + 0.3, TRUSS_Y);

  group.userData.terrain = 'set'; // stood where it was measured (landmarks.js)
  console.info(`[fight-night] the arena at midfield: ${parts.size} merged pieces, ${colliders.length} colliders`);
  return { colliders };
}

export { buildFightNightArena };
