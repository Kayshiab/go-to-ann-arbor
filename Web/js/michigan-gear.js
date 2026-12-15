import * as THREE from 'three/webgpu';

export const MICHIGAN_MAIZE = 0xffcb05;
export const MICHIGAN_BLUE = 0x00274c;
export const MICHIGAN_OUTFITS = Object.freeze({ everyday: 0, blockM: 1, sweatshirt: 2, jersey: 3 });
export const MICHIGAN_HATS = Object.freeze(['none', 'cap', 'beanie']);

// The hats are built around the player's head joint, with the front facing +Z.
function addPiece(hat, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  hat.add(mesh);
  return mesh;
}

function blockM() {
  const mark = new THREE.Shape();
  mark.moveTo(-0.032, -0.017);
  mark.lineTo(-0.032, 0.017);
  mark.lineTo(-0.019, 0.017);
  mark.lineTo(0, -0.001);
  mark.lineTo(0.019, 0.017);
  mark.lineTo(0.032, 0.017);
  mark.lineTo(0.032, -0.017);
  mark.lineTo(0.021, -0.017);
  mark.lineTo(0.021, 0.003);
  mark.lineTo(0, -0.014);
  mark.lineTo(-0.021, 0.003);
  mark.lineTo(-0.021, -0.017);
  mark.closePath();
  return new THREE.ShapeGeometry(mark);
}

function clothTexture(knit) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = knit ? '#d7d7d7' : '#ededed';
  ctx.fillRect(0, 0, 64, 64);
  if (knit) {
    ctx.strokeStyle = '#f9f9f9';
    ctx.lineWidth = 1.4;
    for (let x = 0; x < 64; x += 8) {
      for (let y = -8; y < 64; y += 8) {
        ctx.beginPath();
        ctx.moveTo(x + 1, y + 1);
        ctx.quadraticCurveTo(x + 3, y + 5, x + 4, y + 7);
        ctx.quadraticCurveTo(x + 5, y + 5, x + 7, y + 1);
        ctx.stroke();
      }
    }
  } else {
    ctx.strokeStyle = '#f8f8f8';
    for (let y = -64; y < 64; y += 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(64, y + 64);
      ctx.stroke();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(knit ? 5 : 3, knit ? 5 : 3);
  return map;
}

function capBrim() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.086, 0);
  shape.bezierCurveTo(-0.082, 0.074, -0.041, 0.127, 0, 0.129);
  shape.bezierCurveTo(0.041, 0.127, 0.082, 0.074, 0.086, 0);
  shape.quadraticCurveTo(0, 0.051, -0.086, 0);
  const brim = new THREE.ExtrudeGeometry(shape, { depth: 0.003, bevelEnabled: false, curveSegments: 18 });
  brim.rotateX(Math.PI / 2);
  const p = brim.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const span = p.getX(i) / 0.086;
    p.setY(i, p.getY(i) - span * span * 0.018 - p.getZ(i) * 0.08);
  }
  brim.computeVertexNormals();
  return brim;
}

export function createMichiganHat(kind) {
  const hat = new THREE.Group();
  hat.name = kind === 'cap' ? 'Michigan Block M cap' : 'Michigan knit beanie';
  const weave = clothTexture(kind === 'beanie');
  const blue = new THREE.MeshStandardNodeMaterial({ color: MICHIGAN_BLUE, map: weave, roughness: 0.94 });
  const maize = new THREE.MeshStandardNodeMaterial({ color: MICHIGAN_MAIZE, map: weave, roughness: 0.94 });
  if (kind === 'cap') {
    const crown = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    crown.scale(0.101, 0.105, 0.114);
    addPiece(hat, crown, blue, 0, 0.144, 0.002);

    addPiece(hat, capBrim(), blue, 0, 0.144, 0.053);
    const stitching = new THREE.MeshStandardNodeMaterial({ color: 0x183957, roughness: 1 });
    for (let i = 0; i < 6; i++) {
      const direction = (i + 0.5) * Math.PI / 3;
      const points = Array.from({ length: 9 }, (_, j) => {
        const angle = j * Math.PI / 16;
        return new THREE.Vector3(0.102 * Math.sin(angle) * Math.cos(direction),
          0.106 * Math.cos(angle), 0.115 * Math.sin(angle) * Math.sin(direction));
      });
      const seam = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 12, 0.0009, 5);
      addPiece(hat, seam, stitching, 0, 0.144, 0.002);
    }
    addPiece(hat, blockM(), maize, 0, 0.181, 0.115).rotation.x = -0.32;
    addPiece(hat, new THREE.SphereGeometry(0.009, 8, 6), maize, 0, 0.25, 0.002);
  } else {
    const knit = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.68);
    knit.scale(0.098, 0.087, 0.105);
    addPiece(hat, knit, blue, 0, 0.163, 0.002);
    const cuff = new THREE.CylinderGeometry(0.098, 0.097, 0.035, 24, 1, true);
    cuff.scale(1, 1, 1.09);
    addPiece(hat, cuff, maize, 0, 0.144, 0.002);
    addPiece(hat, blockM(), blue, 0, 0.145, 0.11).scale.setScalar(0.68);
    const pom = new THREE.SphereGeometry(0.028, 22, 14);
    const p = pom.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const scale = 1 + 0.12 * Math.sin(820 * x + 400 * y) * Math.cos(670 * z - 310 * y);
      p.setXYZ(i, x * scale, y * scale, z * scale);
    }
    pom.computeVertexNormals();
    addPiece(hat, pom, maize, 0, 0.25, 0.002);
  }
  hat.visible = false;
  return hat;
}

export function disposeMichiganHat(hat) {
  hat.removeFromParent();
  const materials = new Set();
  hat.traverse((part) => {
    if (!part.isMesh) return;
    part.geometry.dispose();
    materials.add(part.material);
  });
  const maps = new Set();
  for (const material of materials) {
    if (material.map) maps.add(material.map);
    material.dispose();
  }
  for (const map of maps) map.dispose();
}
