import * as THREE from 'three/webgpu';
import { PersonCrowd, PersonRig, PERSON_STYLE } from './pedestrians.js';

const GUIDE = { x: 845.52, z: 237.79 };
const CARD = { x: 841.80, z: 233.49 };
const REACH = 2.2;
export const TALK = 'Talk to the guide';
export const PICK_UP = 'Pick up postcard';

function canvasTexture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  paint(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function postcardTexture() {
  return canvasTexture(640, 420, (ctx, w, h) => {
    ctx.fillStyle = '#fff8df';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffcb05';
    ctx.fillRect(0, 0, w, 28);
    ctx.fillRect(0, h - 28, w, 28);
    ctx.fillStyle = '#d8edff';
    ctx.fillRect(24, 48, 592, 246);
    ctx.fillStyle = '#7fc8e8';
    ctx.beginPath();
    ctx.arc(520, 92, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#52697a';
    ctx.fillRect(282, 98, 48, 164);
    ctx.fillRect(272, 82, 68, 22);
    ctx.fillRect(294, 50, 24, 34);
    ctx.fillStyle = '#00274c';
    ctx.fillRect(198, 190, 217, 78);
    ctx.fillStyle = '#ffcb05';
    ctx.fillRect(210, 205, 193, 8);
    ctx.fillRect(210, 230, 193, 8);
    ctx.fillStyle = '#598a62';
    ctx.beginPath();
    ctx.moveTo(24, 292); ctx.lineTo(616, 292); ctx.lineTo(560, 258); ctx.lineTo(90, 258); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f4e5c0';
    ctx.beginPath();
    ctx.moveTo(268, 292); ctx.lineTo(372, 292); ctx.lineTo(334, 258); ctx.lineTo(306, 258); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#00274c';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '800 38px system-ui, sans-serif';
    ctx.fillText('THE DIAG', 34, 344);
    ctx.textAlign = 'right';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText('ANN ARBOR · MICHIGAN', 604, 344);
  });
}

function sceneLabel(text) {
  const texture = canvasTexture(512, 112, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(0, 39, 76, 0.94)';
    ctx.beginPath();
    ctx.roundRect(3, 3, w - 6, h - 6, 30);
    ctx.fill();
    ctx.strokeStyle = '#ffcb05';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.fillStyle = '#ffcb05';
    ctx.font = '800 50px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2, w - 48);
  });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(1.75, 0.38, 1);
  return sprite;
}

export function createDiagFeature(scene, cm, scenicStart) {
  const root = new THREE.Group();
  root.name = 'DiagGuideAndPostcard';
  const floor = (x, z) => cm.getGroundHeight(x, z, 'person', Infinity);
  const guideY = floor(GUIDE.x, GUIDE.z);
  const cardY = floor(CARD.x, CARD.z);

  const crowd = new PersonCrowd(1, { farDistance: Infinity, castShadow: false });
  const guide = new PersonRig({ seed: 42.31, female: false, scale: 1, girth: 1, hair: 0.12 });
  guide.setStyle(PERSON_STYLE.MAIZE_BLUE | PERSON_STYLE.CASUAL);
  const guideHeading = Math.atan2(scenicStart.x - GUIDE.x, scenicStart.z - GUIDE.z);
  const ground = (_owner, x, z) => floor(x, z);
  guide.reset(GUIDE.x, GUIDE.z, guideHeading, ground);
  crowd.add(guide);
  crowd.end();
  root.add(...crowd.meshes);

  const guideLabel = sceneLabel('GUIDE');
  guideLabel.position.set(GUIDE.x, guideY + 2.16, GUIDE.z);
  guideLabel.scale.set(1.1, 0.24, 1);
  root.add(guideLabel);

  const worldPostcard = new THREE.Group();
  worldPostcard.name = 'DiagWorldPostcard';
  worldPostcard.position.set(CARD.x, cardY, CARD.z);
  const towardPlayer = Math.atan2(scenicStart.x - CARD.x, scenicStart.z - CARD.z);
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.045, 0.58, 8),
    new THREE.MeshStandardMaterial({ color: 0x00274c, roughness: 0.8 }));
  stand.position.y = 0.29;
  worldPostcard.add(stand);
  const art = postcardTexture();
  const postcard = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.54), new THREE.MeshBasicMaterial({
    map: art, side: THREE.DoubleSide, toneMapped: false
  }));
  postcard.position.y = 0.66;
  postcard.rotation.y = towardPlayer;
  worldPostcard.add(postcard);
  const label = sceneLabel('POSTCARD');
  label.position.set(0, 1.12, 0);
  worldPostcard.add(label);
  root.add(worldPostcard);
  scene.add(root);

  let hasPostcard = false;
  const available = (p) => cm.activeMode === 'person' && p && !p.fallen && !p.chute && !p.sitting
    && !p.swing && !p.onBus && !p.riding && !p.swimming && p.grounded;
  const inReach = (p, target, groundY) => {
    const floorDelta = Math.abs(p.position.y - groundY);
    return floorDelta <= REACH && Math.hypot(p.position.x - target.x, p.position.z - target.z) <= REACH;
  };
  function actionAt(p) {
    if (!available(p)) return '';
    if (inReach(p, GUIDE, guideY)) return TALK;
    if (!hasPostcard && inReach(p, CARD, cardY)) return PICK_UP;
    return '';
  }
  function interact(p) {
    const action = actionAt(p);
    if (action === PICK_UP) {
      hasPostcard = true;
      worldPostcard.visible = false;
    }
    return action;
  }
  return { actionAt, interact, hasPostcard: () => hasPostcard, art: art.image.toDataURL() };
}
