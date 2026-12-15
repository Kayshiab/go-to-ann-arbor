import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// One open eight-seat cart, modelled around a ground-level origin with +z toward the bicycle.
function createBooberCart(booberIndex = 0) {
  const cart = new THREE.Group();
  cart.name = 'BooberPassengerCart';

  const frameParts = [];
  const seatParts = [];
  const lightParts = new Map();
  const box = (into, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    geo.rotateX(rx); geo.rotateY(ry); geo.rotateZ(rz);
    geo.translate(x, y, z);
    into.push(geo);
  };
  const bar = (into, a, b, radius = 0.035) => {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
    const dir = to.clone().sub(from), length = dir.length();
    if (length < 1e-4) return;
    const geo = new THREE.CylinderGeometry(radius, radius, length, 7, 1);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    geo.applyMatrix4(new THREE.Matrix4().compose(from.add(to).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
    into.push(geo);
  };
  const wheel = (side) => {
    const x = side * 0.81, y = 0.35, z = -0.18;
    const tire = new THREE.TorusGeometry(0.32, 0.055, 8, 20);
    tire.rotateY(Math.PI / 2);
    tire.translate(x, y, z);
    frameParts.push(tire);
    const rim = new THREE.CylinderGeometry(0.205, 0.205, 0.10, 16);
    rim.rotateZ(Math.PI / 2);
    rim.translate(x, y, z);
    frameParts.push(rim);
  };
  const bulb = (hex, x, y, z) => {
    if (!lightParts.has(hex)) lightParts.set(hex, []);
    const geo = new THREE.SphereGeometry(0.055, 8, 6);
    geo.translate(x, y, z);
    lightParts.get(hex).push(geo);
  };

  // Low chassis and floor, plus a light open safety rail around the passenger space.
  box(frameParts, 1.48, 0.12, 2.08, 0, 0.43, 0);
  box(frameParts, 0.09, 0.11, 2.14, -0.72, 0.40, 0);
  box(frameParts, 0.09, 0.11, 2.14, 0.72, 0.40, 0);
  for (const z of [-1.01, 1.01]) box(frameParts, 1.47, 0.11, 0.10, 0, 0.40, z);
  for (const x of [-0.71, 0.71]) {
    for (const z of [-0.95, 0.95]) box(frameParts, 0.065, 0.83, 0.065, x, 0.88, z);
    box(frameParts, 0.065, 0.065, 1.95, x, 1.28, 0);
  }
  for (const z of [-0.98, 0.98]) box(frameParts, 1.40, 0.065, 0.065, 0, 1.28, z);

  // The A-frame drawbar reaches back to the bicycle's rear axle.
  bar(frameParts, [-0.38, 0.38, 0.98], [0, 0.39, 1.59], 0.045);
  bar(frameParts, [0.38, 0.38, 0.98], [0, 0.39, 1.59], 0.045);
  const hitch = new THREE.SphereGeometry(0.075, 10, 8);
  hitch.translate(0, 0.39, 1.59);
  frameParts.push(hitch);

  // Four individual cushions on each inward-facing side make the eight passenger places legible.
  for (const side of [-1, 1]) {
    box(seatParts, 0.12, 0.36, 1.92, side * 0.68, 0.88, 0);
    box(seatParts, 0.46, 0.12, 2.00, side * 0.43, 0.65, 0);
    for (const z of [-0.75, -0.25, 0.25, 0.75]) {
      box(seatParts, 0.38, 0.075, 0.38, side * 0.43, 0.73, z);
    }
  }

  for (const side of [-1, 1]) wheel(side);

  // A small multicolour string around the top rail; the bulbs use unlit materials, not dynamic lights.
  const palettes = [
    [0xff3a78, 0x35dfff, 0xffc43b, 0xa976ff],
    [0x71f0a3, 0xff7448, 0x46a8ff, 0xffec69]
  ];
  const colors = palettes[Math.abs(booberIndex | 0) % palettes.length];
  const colorOrder = (booberIndex | 0) % 2 ? [0, 2, 1, 3] : [0, 1, 2, 3];
  let bulbIx = 0;
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 6; i++) bulb(colors[colorOrder[bulbIx++ % colors.length]], side * 0.72, 1.35, -0.9 + i * 0.3);
  }
  for (const z of [-0.98, 0.98]) {
    for (let i = 1; i <= 4; i++) bulb(colors[colorOrder[bulbIx++ % colors.length]], -0.6 + i * 0.24, 1.35, z);
  }

  const addMerged = (parts, material, name) => {
    const geo = mergeGeometries(parts, false);
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    cart.add(mesh);
  };
  addMerged(frameParts, new THREE.MeshStandardMaterial({ color: 0x30363d, metalness: 0.72, roughness: 0.34 }), 'CartFrameAndWheels');
  addMerged(seatParts, new THREE.MeshStandardMaterial({ color: 0x7c2948, roughness: 0.72 }), 'CartSeats');
  for (const [hex, parts] of lightParts) {
    addMerged(parts, new THREE.MeshBasicMaterial({ color: hex, toneMapped: false }), `CartLights-${hex.toString(16)}`);
  }
  cart.visible = false;
  return cart;
}

export { createBooberCart };
