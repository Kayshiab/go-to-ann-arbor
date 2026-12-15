// Lamp: the garage's three cars in close detail (controllers.js createCarEntity, for the player's own car of these
// kinds): carbon-fibre aero (a front splitter, side skirts, a finned diffuser and each car's own vents and blades),
// real exhaust tips (heat-blued titanium, or black chrome), and wheels built in parts rather than painted on: a
// polished lip, open spokes in their own finish over a drilled disc, and a caliper that steers but doesn't spin
import * as THREE from 'three/webgpu';
import { Fn, float, vec2, color, positionLocal, normalLocal, abs, floor, fract, step, mix, sin, atan, length, smoothstep, max, min, clamp } from 'three/tsl';
import { carLayout, carTipZ, buildCarSidePatch, buildTyreGeo } from './cars.js';

// Each car's look: its wheel (spoke design, face, lip and caliper colours, a centre-lock nut or five lugs, the disc),
// its exhaust tips ([x, y, radius, sides, width stretch] each, and titanium or black chrome) and its extras
const LOOKS = {
  aventador: {
    spokes: 'y', face: 0x34383d, faceMetal: 0.85, faceRough: 0.35, lip: 0xe6eaee, caliper: 0xf26a1b, centerLock: null, disc: 0x4a4d52,
    pipes: [[-0.13, 0.38, 0.05, 6, 1], [0, 0.38, 0.05, 6, 1], [0.13, 0.38, 0.05, 6, 1]], titanium: true,
    louvres: true, intakes: true
  },
  gt3rs: {
    spokes: 'ten', face: 0xb08d57, faceMetal: 0.92, faceRough: 0.3, lip: 0xc9a66b, caliper: 0xf5c400, centerLock: 0xc81e1e, disc: 0x4b4e52,
    pipes: [[-0.085, 0.42, 0.048, 32, 1], [0.085, 0.42, 0.048, 32, 1]], titanium: true,
    fenderVents: true, hoodVent: true, wingSkin: true, stripe: 0xf2f3f4
  },
  r8spyder: {
    spokes: 'twin', face: 0xc9ced4, faceMetal: 0.95, faceRough: 0.18, lip: 0x1a1c1f, caliper: 0xc8102e, centerLock: null, disc: 0x8a8f95,
    pipes: [[-0.62, 0.3, 0.045, 32, 1.6], [0.62, 0.3, 0.045, 32, 1.6]], titanium: false,
    bladeSkin: true, cockpit: true, seatHex: 0x1c1c1f, stitchHex: 0xc8102e
  }
};

const hasDetails = (kind) => !!LOOKS[kind];

// ---- Materials (made once, shared by the cars that use them) ------------------------------------------------------
const made = new Map();
const once = (key, make) => made.get(key) || (made.set(key, make()), made.get(key));

// Carbon fibre: a 2x2 twill of ~18 mm tows woven over whichever face plane it lies on, under a glossy clearcoat
const carbon = () => once('carbon', () => {
  const m = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.42, metalness: 0.12, clearcoat: 1, clearcoatRoughness: 0.06 });
  m.colorNode = Fn(() => {
    const n = abs(normalLocal), p = positionLocal;
    const ax = step(max(n.y, n.z), n.x);
    const ay = step(n.z, n.y).mul(float(1).sub(ax));
    const uv = mix(mix(p.xy, p.xz, ay), p.zy, ax).mul(55.0);
    const cell = floor(uv), f = fract(uv);
    const dir = step(0.5, fract(cell.x.add(cell.y).mul(0.25)));
    const across = mix(f.y, f.x, dir), along = mix(f.x, f.y, dir);
    const tow = smoothstep(0.0, 0.18, across).mul(smoothstep(1.0, 0.82, across));
    const sheen = mix(float(0.55), float(1.0), sin(along.mul(Math.PI)));
    return mix(color(0x08090a), color(0x2c3035), tow.mul(sheen).mul(mix(float(0.45), float(1.0), dir)));
  })();
  return m;
});

// An exhaust tip's metal: titanium burnt gold and blue back from its polished end (the car's tail at `zEnd`), or
// black chrome
const exhaust = (titanium, zEnd) => once(`exhaust_${titanium}_${zEnd.toFixed(2)}`, () => {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 1, roughness: titanium ? 0.24 : 0.16, side: THREE.DoubleSide });
  if (titanium) {
    const s = clamp(positionLocal.z.sub(zEnd).div(0.2), 0.0, 1.0);
    m.colorNode = mix(mix(color(0xd2cec6), color(0xc8a45a), smoothstep(0.15, 0.5, s)), color(0x4b4fa0), smoothstep(0.5, 1.0, s));
  } else m.color = new THREE.Color(0x2a2c30);
  return m;
});
const soot = () => once('soot', () => new THREE.MeshStandardNodeMaterial({ color: 0x050505, roughness: 0.95, side: THREE.DoubleSide }));
const paint = (hex, metal = 0.1, rough = 0.35, coat = 1) => once(`paint_${hex}_${metal}_${rough}_${coat}`, () =>
  new THREE.MeshPhysicalNodeMaterial({ color: hex, metalness: metal, roughness: rough, clearcoat: coat, clearcoatRoughness: 0.08 }));
const metal = (hex, metalness, roughness, side = THREE.FrontSide) => once(`metal_${hex}_${metalness}_${roughness}_${side}`, () =>
  new THREE.MeshStandardNodeMaterial({ color: hex, metalness, roughness, side }));

// A drilled brake disc: rows of cross-drilled holes over the swept face, a dark hat in the middle
const disc = (hex, radius) => once(`disc_${hex}_${radius}`, () => {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0.85, roughness: 0.42 });
  m.colorNode = Fn(() => {
    const p = positionLocal, rr = length(vec2(p.y, p.z)).div(radius), ang = atan(p.z, p.y);
    const swept = smoothstep(0.5, 0.54, rr).mul(smoothstep(0.98, 0.94, rr));
    const holes = step(0.82, sin(ang.mul(36.0).add(rr.mul(9.0)))).mul(step(0.55, sin(rr.mul(60.0)))).mul(swept);
    const base = mix(color(0x23262a), color(hex), swept);
    return mix(base, color(0x060606), holes);
  })();
  return m;
});

// Quilted leather: diamond stitching (in `stitchHex`) over the seat's face
const leather = (hex, stitchHex) => once(`leather_${hex}_${stitchHex}`, () => {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.58, metalness: 0 });
  m.colorNode = Fn(() => {
    const p = positionLocal.mul(11.0);
    const a = abs(fract(p.x.add(p.y)).sub(0.5)), b = abs(fract(p.x.sub(p.y)).sub(0.5));
    const seam = min(a, b);
    const stitch = smoothstep(0.035, 0.0, seam).mul(step(0.5, fract(p.x.add(p.y).add(p.x.sub(p.y)).mul(6.0))));
    const puff = smoothstep(0.0, 0.25, seam).mul(0.5).add(0.6);
    return mix(color(hex).mul(puff), color(stitchHex), clamp(stitch, 0.0, 1.0));
  })();
  return m;
});

// ---- Geometry helpers -----------------------------------------------------------------------------------------------
const _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), _q = new THREE.Quaternion();
// A bar of `w` by `t` from a to b (Vector3s)
function bar(a, b, w, t) {
  _d.subVectors(b, a);
  const len = _d.length();
  const g = new THREE.BoxGeometry(t, len, w);
  _q.setFromUnitVectors(_up, _d.normalize());
  return g.applyQuaternion(_q).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}
const merge = (list) => {
  const geos = list.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of geos) {
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
  }
  return mergeAll(geos);
};
// (BufferGeometryUtils' merge, done by hand to keep this module's imports to three itself)
function mergeAll(geos) {
  let count = 0;
  for (const g of geos) count += g.attributes.position.count;
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2);
  let o = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    uv.set(g.attributes.uv.array, o * 2);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}
const mesh = (geo, mat) => {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

// ---- The body's extras ----------------------------------------------------------------------------------------------
function garageDetails(kind, spec) {
  const look = LOOKS[kind];
  const group = new THREE.Group();
  group.name = 'GarageDetails';
  const L = carLayout(spec), body = L.body;
  const archR = spec.wheelRadius + spec.archGap;
  const carbonParts = [];

  // front splitter, its lip just ahead of the nose's foot
  {
    const z = spec.zFront - 0.35, s = body(z), y = s.ySill - 0.005;
    const front = carTipZ(spec, y + 0.03, true) + 0.01;
    const depth = 0.3, w = s.W * 1.76;
    carbonParts.push(new THREE.BoxGeometry(w, 0.022, depth).translate(0, y, front - depth / 2));
    for (const side of [-1, 1]) carbonParts.push(new THREE.BoxGeometry(0.012, 0.07, 0.16).translate(side * w * 0.47, y + 0.035, front - 0.1));
  }
  // side skirts between the arches, following the body
  const skirtF = spec.wheelZ - archR - 0.14, skirtR = -spec.wheelZ + archR + 0.14;
  const sillY = body(0).ySill;
  for (const side of [-1, 1]) carbonParts.push(buildCarSidePatch(spec, side, skirtR, skirtF, sillY - 0.01, sillY + 0.075, 0.022, 12, 3));
  // diffuser: a plate under the tail with fins down from it
  {
    const z = spec.zRear + 0.3, s = body(z), y = s.ySill + 0.04;
    const back = carTipZ(spec, y + 0.02, false) - 0.03;
    const depth = 0.42, w = s.W * 1.5;
    carbonParts.push(new THREE.BoxGeometry(w, 0.02, depth).translate(0, y, back + depth / 2));
    for (let i = -2; i <= 2; i++) carbonParts.push(new THREE.BoxGeometry(0.012, 0.045, depth * 0.85).translate(i * w / 6, y - 0.02, back + depth * 0.45));
  }
  // the V12's engine cover: dark slats across the deck behind the cabin
  if (look.louvres) {
    for (let i = 0; i < 6; i++) {
      const z = -1.25 - i * 0.13, y = body(z).yT + 0.012;
      carbonParts.push(new THREE.BoxGeometry(0.86, 0.014, 0.06).rotateX(-0.25).translate(0, y, z));
    }
  }
  // its side intakes behind the doors
  if (look.intakes) {
    for (const side of [-1, 1]) {
      const z0 = -0.95, z1 = -0.58, s = body((z0 + z1) / 2);
      carbonParts.push(buildCarSidePatch(spec, side, z0, z1, s.yS - 0.04, s.yE - 0.08, 0.014, 8, 4));
    }
  }
  // the track coupe's louvres over the front wheels and the vent in its hood
  if (look.fenderVents) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const z = spec.wheelZ + 0.2 - i * 0.055, s = body(z);
        carbonParts.push(new THREE.BoxGeometry(0.2, 0.012, 0.026).rotateX(0.3).translate(side * (s.xE - 0.13), s.yE + 0.016, z));
      }
    }
  }
  if (look.hoodVent) {
    const zF = 1.75, zB = 1.3, yF = body(zF).yT, yB = body(zB).yT;
    const tilt = Math.atan2(yF - yB, zF - zB), len = Math.hypot(zF - zB, yF - yB);
    carbonParts.push(new THREE.BoxGeometry(0.62, 0.012, len).rotateX(-tilt).translate(0, (yF + yB) / 2 + 0.008, (zF + zB) / 2));
    for (let i = 0; i < 5; i++) {
      const t = (i + 0.5) / 5, z = zB + (zF - zB) * t, y = yB + (yF - yB) * t;
      carbonParts.push(new THREE.BoxGeometry(0.56, 0.018, 0.03).rotateX(0.35).translate(0, y + 0.02, z));
    }
  }
  // a carbon skin over the wing (cars.js buildWing: the same blade and plates, a touch larger)
  if (look.wingSkin && spec.wing) {
    const w = spec.wing;
    carbonParts.push(new THREE.BoxGeometry(w.half * 2 + 0.006, 0.041, w.chord + 0.006).rotateX(0.12).translate(0, w.y, w.z - 0.04));
    for (const side of [-1, 1]) carbonParts.push(new THREE.BoxGeometry(0.026, w.plate + 0.006, w.chord + 0.086).translate(side * (w.half + 0.01), w.y - w.plate * 0.3, w.z - 0.04));
  }
  // and over the open car's side blades
  if (look.bladeSkin && spec.blade) {
    for (const side of [-1, 1]) carbonParts.push(buildCarSidePatch(spec, side, spec.blade[1], spec.blade[0], spec.blade[2], spec.blade[3], 0.008, 8, 6));
  }
  group.add(mesh(merge(carbonParts), carbon()));

  // a stripe down each side above the skirts (a decal, in its own tone)
  if (look.stripe) {
    const stripes = [];
    for (const side of [-1, 1]) stripes.push(buildCarSidePatch(spec, side, skirtR + 0.1, skirtF - 0.1, sillY + 0.1, sillY + 0.14, 0.005, 12, 1));
    group.add(mesh(merge(stripes), paint(look.stripe, 0, 0.5, 0.6)));
  }

  // exhaust tips through the tail: a sleeve, a rolled lip, and soot inside
  {
    const sleeves = [], lips = [], insides = [];
    let zEnd = 0;
    for (const [x, y, r, sides, stretch] of look.pipes) {
      const tip = carTipZ(spec, y, false) - 0.035;
      zEnd = Math.min(zEnd, tip);
      const len = 0.22;
      const sleeve = new THREE.CylinderGeometry(r, r * 0.92, len, sides, 1, true).rotateX(Math.PI / 2).scale(stretch, 1, 1).translate(x, y, tip + len / 2);
      const lip = new THREE.TorusGeometry(r, 0.007, 6, sides === 6 ? 6 : 24).scale(stretch, 1, 1).translate(x, y, tip);
      const inside = new THREE.CircleGeometry(r * 0.97, sides).scale(stretch, 1, 1).translate(x, y, tip + 0.05);
      sleeves.push(sleeve); lips.push(lip); insides.push(inside);
    }
    group.add(mesh(merge([...sleeves, ...lips]), exhaust(look.titanium, zEnd)));
    group.add(mesh(merge(insides), soot()));
  }

  // the open car's cockpit: quilted seat faces over the seats, a steering wheel before the driver (on the left, +x)
  if (look.cockpit && spec.open) {
    const zR = spec.open.rear, seatZ = zR + 0.28, seatY = body(seatZ).yT;
    const seats = [];
    for (const side of [-1, 1]) seats.push(new THREE.BoxGeometry(0.46, 0.52, 0.1).rotateX(-0.25).translate(side * 0.3, seatY + 0.12, seatZ + 0.004));
    group.add(mesh(merge(seats), leather(look.seatHex, look.stitchHex)));
    const zW = spec.cabin.roofFront - 0.22, yW = body(zW).yT + 0.1;
    const wheel = new THREE.TorusGeometry(0.17, 0.018, 8, 24).rotateX(-0.35).translate(0.3, yW, zW);
    const hub = new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12).rotateX(Math.PI / 2 - 0.35).translate(0.3, yW, zW);
    group.add(mesh(merge([wheel, hub]), metal(0x18191b, 0.2, 0.55)));
  }
  return group;
}

// ---- Wheels -----------------------------------------------------------------------------------------------------------
// One wheel for `side` (+1: the car's left, its face out along +x), centred on the axle: the car's own tyre (its
// material, `tyreMat`), and the rim in parts: barrel, lip, spokes and hub, lug nuts or a centre-lock nut, and the disc
function garageWheel(kind, spec, side, tyreMat) {
  const look = LOOKS[kind];
  const r = spec.wheelRadius, rim = r * 0.68, width = r * 0.68, bead = rim + 0.006;
  const group = new THREE.Group();
  group.add(mesh(buildTyreGeo(spec, side), tyreMat));
  // the barrel inside the tyre, darker; the polished lip round the face
  const barrel = new THREE.LatheGeometry([new THREE.Vector2(bead - 0.004, -width * 0.42), new THREE.Vector2(bead - 0.004, width * 0.4)], 32)
    .rotateZ(-side * Math.PI / 2);
  group.add(mesh(barrel, metal(0x4d5258, 0.8, 0.45, THREE.DoubleSide)));
  const lip = new THREE.RingGeometry(rim - 0.022, bead + 0.002, 40, 1).rotateY(side * Math.PI / 2).translate(side * width * 0.42, 0, 0);
  group.add(mesh(lip, metal(look.lip, 1, 0.12, THREE.DoubleSide)));

  // spokes from the hub (set in) out to the lip
  const xHub = side * width * 0.26, xRim = side * width * 0.4, hubR = rim * 0.24;
  const at = (rad, ang, x) => new THREE.Vector3(x, rad * Math.cos(ang), rad * Math.sin(ang));
  const face = [];
  const spoke = (a0, a1, r0, r1, x0, x1, w) => face.push(bar(at(r0, a0, x0), at(r1, a1, x1), w, 0.026));
  if (look.spokes === 'y') {
    for (let k = 0; k < 5; k++) {
      const a = k * Math.PI * 2 / 5, xm = (xHub + xRim) / 2;
      spoke(a, a, hubR, rim * 0.55, xHub, xm, 0.05);
      spoke(a, a - 0.22, rim * 0.55, rim - 0.03, xm, xRim, 0.032);
      spoke(a, a + 0.22, rim * 0.55, rim - 0.03, xm, xRim, 0.032);
    }
  } else if (look.spokes === 'ten') {
    for (let k = 0; k < 10; k++) {
      const a = k * Math.PI * 2 / 10;
      spoke(a, a + 0.04, hubR, rim - 0.026, xHub, xRim, 0.03);
    }
  } else {
    for (let k = 0; k < 5; k++) {
      const a = k * Math.PI * 2 / 5;
      for (const d of [-0.11, 0.11]) spoke(a + d * 0.6, a + d, hubR, rim - 0.024, xHub, xRim, 0.026);
    }
  }
  face.push(new THREE.CylinderGeometry(hubR, hubR * 1.1, 0.05, 20).rotateZ(Math.PI / 2).translate(xHub - side * 0.012, 0, 0));
  group.add(mesh(merge(face), metal(look.face, look.faceMetal, look.faceRough)));

  // a centre-lock nut (six-lobed, in its colour) or five lug nuts
  if (look.centerLock) {
    const nut = new THREE.CylinderGeometry(hubR * 0.62, hubR * 0.7, 0.045, 6).rotateZ(Math.PI / 2).translate(xHub + side * 0.022, 0, 0);
    group.add(mesh(nut, paint(look.centerLock, 0.3, 0.3)));
  } else {
    const lugs = [];
    for (let k = 0; k < 5; k++) {
      const a = k * Math.PI * 2 / 5 + Math.PI / 5, p = at(hubR * 0.62, a, xHub + side * 0.014);
      lugs.push(new THREE.CylinderGeometry(0.011, 0.011, 0.02, 6).rotateZ(Math.PI / 2).translate(p.x, p.y, p.z));
    }
    group.add(mesh(merge(lugs), metal(0xd8dde2, 1, 0.2)));
  }

  // the brake disc behind the spokes, turning with them
  const discR = rim * 0.86;
  const d = new THREE.CylinderGeometry(discR, discR, 0.028, 40).rotateZ(Math.PI / 2).translate(-side * 0.01, 0, 0);
  group.add(mesh(d, disc(look.disc, discR)));
  return group;
}

// The caliper over the disc, behind the axle and a little up: on the wheel's steering pivot, so it turns with the
// wheel but doesn't spin with it
function garageCaliper(kind, spec, side) {
  const look = LOOKS[kind];
  const rim = spec.wheelRadius * 0.68, rc = rim * 0.86 - 0.03, phi = 0.5;
  const g = new THREE.BoxGeometry(0.07, 0.15, 0.055).rotateX(phi).translate(-side * 0.008, rc * Math.sin(phi), -rc * Math.cos(phi));
  return mesh(g, paint(look.caliper, 0.2, 0.28));
}

export { hasDetails, garageDetails, garageWheel, garageCaliper };
