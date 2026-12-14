import * as THREE from 'three/webgpu';
import { createParkLampGlobeMaterial } from './tsl-materials.js';

const ARCADE = { name: 'NICKELS ARCADE', board: '#244538', ink: '#f2dfae' };
export const MAYNARD_SIGN = { name: 'NICKELS ARCADE', board: '#dad4bc', ink: '#292b26' };
export const ARCADE_BANNER = { name: 'NICKELS\nARCADE', board: '#214778', ink: '#f4e5b6' };
export const COMET = { name: 'COMET COFFEE', fromState: 11, side: -1, board: '#4c292c', ink: '#f5edd4', glass: [0.42, 0.51, 0.44] };

// Tenants are placed on the modeled bays nearest their entrances. See the Oxford Companies leasing photos
// and the WKAR Comet Coffee photo essay for the entrance sign, banners, and opposing shopfronts.
export const ARCADE_SHOPS = [
  { name: 'CARAVAN GIFT SHOP', fromState: 3, side: -1, board: '#2e4036', ink: '#f4de9f', glass: [0.64, 0.52, 0.32] },
  COMET,
  { name: 'THE ARCADIAN', fromState: 11, side: 1, board: '#ded4ba', ink: '#332b28', glass: [0.56, 0.42, 0.29] },
];

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}

function colorTexture(ctx) {
  const texture = new THREE.CanvasTexture(ctx.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function addPanel(group, name, { width, height, position, yaw }, material) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.name = name;
  mesh.position.set(...position);
  mesh.rotation.y = yaw;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

// Each sign has its own atlas cell, shared by the entrance, shop fascias, and hanging banners.
function addArcadeSigns(group, signs) {
  const cellWidth = 512, cellHeight = 128;
  const designs = [ARCADE, MAYNARD_SIGN, ARCADE_BANNER, ...ARCADE_SHOPS];
  const ctx = makeCanvas(cellWidth, cellHeight * designs.length);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  designs.forEach((design, i) => {
    const { name, board, ink } = design;
    const top = i * cellHeight;
    ctx.fillStyle = board;
    ctx.fillRect(0, top, cellWidth, cellHeight);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(8, top + 7, cellWidth - 16, cellHeight - 14);
    ctx.fillStyle = ink;
    if (design === COMET) {
      ctx.font = '600 66px Georgia, serif';
      ctx.fillText('C O M E T', cellWidth / 2, top + 46, cellWidth - 40);
      ctx.font = '600 29px Arial, sans-serif';
      ctx.fillText('C O F F E E', cellWidth / 2, top + 94);
      return;
    }
    ctx.font = 'bold 48px Georgia, serif';
    const lines = name.split('\n');
    const stretch = lines.length > 1 ? 2.5 : 1;
    ctx.save();
    ctx.translate(cellWidth / 2, top + 66);
    ctx.scale(stretch, 1);
    lines.forEach((line, j) => ctx.fillText(line, 0, (j - (lines.length - 1) / 2) * 48, (cellWidth - 44) / stretch));
    ctx.restore();
  });

  const texture = colorTexture(ctx);
  const material = new THREE.MeshStandardNodeMaterial({
    map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.22, roughness: 0.8,
  });
  material.addEventListener('dispose', () => texture.dispose());

  for (const sign of signs) {
    const row = designs.indexOf(sign.design || ARCADE);
    const mesh = addPanel(group, 'NickelsArcadeSign', sign, material);
    const uv = mesh.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const y = row * cellHeight + 1 + (1 - uv.getY(i)) * (cellHeight - 2);
      uv.setY(i, 1 - y / ctx.canvas.height);
    }
  }
}

// Both maps share the same lettering. The darker height values cut the characters into the lit stone surface.
function addInscription(group, panel) {
  const color = makeCanvas(1024, 128), height = makeCanvas(1024, 128);
  for (const [ctx, stone, letters] of [[color, '#d9cdb1', '#afa38c'], [height, '#c0c0c0', '#515151']]) {
    ctx.fillStyle = stone;
    ctx.fillRect(0, 0, 1024, 128);
    ctx.fillStyle = letters;
    ctx.font = '76px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N I C K E L S   A R C A D E', 512, 66, 948);
  }
  const map = colorTexture(color), bumpMap = new THREE.CanvasTexture(height.canvas);
  const material = new THREE.MeshStandardNodeMaterial({ map, bumpMap, bumpScale: 0.015, roughness: 0.86 });
  material.addEventListener('dispose', () => { map.dispose(); bumpMap.dispose(); });
  addPanel(group, 'NickelsArcadeInscription', panel, material);
}

function addCometDisplay(group, panel) {
  const ctx = makeCanvas(384, 512);
  const wall = ctx.createLinearGradient(0, 0, 384, 512);
  wall.addColorStop(0, '#4f5f4a');
  wall.addColorStop(0.6, '#323b2d');
  wall.addColorStop(1, '#171b18');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, 384, 512);

  // A lit pendant, dark counter and coffee poster give the eye a few depth cues through the window.
  ctx.fillStyle = '#202521';
  ctx.fillRect(266, 0, 5, 80);
  const glow = ctx.createRadialGradient(268, 84, 18, 268, 84, 76);
  glow.addColorStop(0, '#ffda9c');
  glow.addColorStop(0.3, '#e9b763');
  glow.addColorStop(1, 'rgba(233, 183, 99, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(190, 8, 154, 154);
  ctx.fillStyle = '#ffe0a0';
  ctx.beginPath();
  ctx.arc(268, 84, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#29251e';
  ctx.fillRect(0, 395, 384, 117);
  ctx.fillStyle = '#544838';
  ctx.fillRect(0, 392, 384, 13);
  ctx.fillStyle = '#151c18';
  ctx.fillRect(109, 168, 166, 216);
  ctx.strokeStyle = '#b79c63';
  ctx.lineWidth = 2;
  ctx.strokeRect(114, 173, 156, 206);
  ctx.fillStyle = '#d5b977';
  for (const [x, y] of [[152, 205], [177, 220], [194, 196], [221, 208], [244, 232], [208, 231]]) {
    ctx.fillRect(x - 3, y, 7, 1);
    ctx.fillRect(x, y - 4, 1, 9);
  }
  ctx.beginPath();
  ctx.ellipse(190, 268, 34, 24, 0, 0, Math.PI);
  ctx.fill();
  ctx.strokeStyle = '#d5b977';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(225, 276, 9, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '27px Georgia, serif';
  ctx.fillText('C O M E T', 192, 331);
  ctx.font = '16px Arial, sans-serif';
  ctx.fillText('C O F F E E', 192, 353);
  ctx.fillStyle = 'rgba(205, 223, 221, 0.09)';
  ctx.beginPath();
  ctx.moveTo(0, 116);
  ctx.lineTo(384, 17);
  ctx.lineTo(384, 59);
  ctx.lineTo(0, 158);
  ctx.fill();

  const map = colorTexture(ctx);
  const material = new THREE.MeshStandardNodeMaterial({ map, emissiveMap: map, emissive: 0xffffff,
    emissiveIntensity: 0.32, metalness: 0.1, roughness: 0.34 });
  material.addEventListener('dispose', () => map.dispose());
  addPanel(group, 'NickelsArcadeCometWindow', panel, material);
}

export function addArcadeDetails(group, { signs, inscription, cometDisplay, globes }) {
  addArcadeSigns(group, signs);
  addInscription(group, inscription);
  if (cometDisplay) addCometDisplay(group, cometDisplay);

  const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.20, 16, 10), createParkLampGlobeMaterial(), globes.length);
  lamps.name = 'NickelsArcadeGlobes';
  const placement = new THREE.Matrix4();
  globes.forEach(([x, y, z], i) => lamps.setMatrixAt(i, placement.makeTranslation(x, y, z)));
  lamps.computeBoundingSphere();
  group.add(lamps);
}
