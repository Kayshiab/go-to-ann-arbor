import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { load, save } from '../lamp-game.js';

export const PLAYER_LOOK = { seed: 4.2, scale: 1, girth: 1.02, hair: 0.18 };
const clothing = {
  'michigan-blue': ['Michigan blue', 0x00274c], maize: ['Maize', 0xffcb05],
  navy: ['Navy', 0x1d2b44], white: ['White', 0xf4f2eb], khaki: ['Khaki', 0xbbab87],
  coral: ['Coral', 0xe17464], sage: ['Sage', 0x879875], cream: ['Cream', 0xf0dfb8],
  charcoal: ['Charcoal', 0x353639], 'heather-gray': ['Heather gray', 0x9a999b],
  'denim-blue': ['Denim blue', 0x527391], burgundy: ['Burgundy', 0x723848],
  forest: ['Forest green', 0x31533e], black: ['Black', 0x19191a]
};
export const swatches = {
  skin: {
    porcelain: ['Porcelain', 0xf7d7c8], fair: ['Fair', 0xecc0a3], beige: ['Beige', 0xdba883],
    olive: ['Olive', 0xbc906b], tan: ['Tan', 0xa67451], brown: ['Brown', 0x875738],
    deep: ['Deep brown', 0x623e2b], ebony: ['Ebony', 0x3c251d]
  },
  hairColor: {
    black: ['Black', 0x181517], espresso: ['Espresso', 0x33241d], chestnut: ['Chestnut', 0x66402e],
    auburn: ['Auburn', 0x874329], blonde: ['Blonde', 0xcaa15e], gray: ['Gray', 0x8d8680],
    silver: ['Silver', 0xc6c2bb]
  },
  jacket: clothing, shirt: clothing, trousers: clothing
};
export const hairstyles = { default: 'Default', bald: 'Bald', short: 'Short', full: 'Full', long: 'Long' };
export const hats = { none: 'None', cap: 'Baseball cap', visor: 'Golf visor' };
export const outfits = {
  'Michigan Maize and Blue': ['michigan-blue', 'maize', 'navy'],
  'Classic Golf': ['navy', 'white', 'khaki'],
  'Bold Golf': ['coral', 'white', 'navy'],
  'Muted Golf': ['sage', 'cream', 'charcoal'],
  'Casual City': ['charcoal', 'heather-gray', 'denim-blue']
};
export const defaultLook = Object.freeze({
  skin: 'default', hairColor: 'default', jacket: 'default', shirt: 'default', trousers: 'default',
  hair: 'default', headwear: 'none', glasses: false, backpack: 'default'
});
const valid = (choices, id) => typeof id === 'string' && Object.hasOwn(choices, id);
export function cleanLook(look) {
  const result = { ...defaultLook };
  for (const [field, choices] of Object.entries(swatches)) {
    if (valid(choices, look?.[field])) result[field] = look[field];
  }
  if (valid(hairstyles, look?.hair)) result.hair = look.hair;
  if (valid(hats, look?.headwear)) result.headwear = look.headwear;
  result.glasses = look?.glasses === true;
  if (typeof look?.backpack === 'boolean') result.backpack = look.backpack;
  return result;
}

export const loadLook = () => cleanLook(load('playerCharacter'));
export const saveLook = (look) => save('playerCharacter', cleanLook(look));

export class CharacterStyle {
  constructor(look = defaultLook) {
    this.colors = Object.fromEntries(Object.keys(swatches).map((id) => [id, uniform(new THREE.Vector4())]));
    this.hair = uniform(-1);
    this.backpack = uniform(-1);
    this.set(look);
  }

  set(look) {
    this.look = cleanLook(look);
    for (const [id, node] of Object.entries(this.colors)) {
      const hex = swatches[id][this.look[id]]?.[1];
      const c = new THREE.Color(hex ?? 0);
      node.value.set(c.r, c.g, c.b, Number(hex !== undefined));
    }
    this.hair.value = ({ default: -1, bald: 0, short: 0.18, full: 0.5, long: 1 })[this.look.hair];
    this.backpack.value = this.look.backpack === 'default' ? -1 : Number(this.look.backpack);
  }
}

const hatMaterial = new THREE.MeshStandardNodeMaterial({ color: 0x132f4c, roughness: 0.9 });
const frameMaterial = new THREE.MeshStandardNodeMaterial({ color: 0x272322, roughness: 0.45 });

export class CharacterAccessories extends THREE.Group {
  constructor() {
    super();
    this.cap = new THREE.Mesh(new THREE.SphereGeometry(0.108, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), hatMaterial);
    this.cap.position.set(0, 0.128, -0.002);
    this.cap.scale.set(1, 0.77, 1.11);
    this.band = new THREE.Mesh(new THREE.CylinderGeometry(0.103, 0.105, 0.027, 18, 1, true), hatMaterial);
    this.band.position.set(0, 0.131, -0.002);
    this.band.scale.z = 1.12;
    this.brim = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), hatMaterial);
    this.brim.scale.set(0.096, 0.007, 0.106);
    this.brim.position.set(0, 0.119, 0.105);
    this.glasses = new THREE.Group();
    const rim = new THREE.TorusGeometry(0.029, 0.0032, 6, 16);
    for (const side of [-1, 1]) {
      const lens = new THREE.Mesh(rim, frameMaterial);
      lens.position.set(0.042 * side, 0.097, 0.092);
      lens.scale.y = 0.73;
      this.glasses.add(lens);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.005, 0.085), frameMaterial);
      arm.position.set(0.081 * side, 0.102, 0.05);
      this.glasses.add(arm);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.029, 0.004, 0.004), frameMaterial);
    bridge.position.set(0, 0.101, 0.093);
    this.glasses.add(bridge);
    this.add(this.cap, this.band, this.brim, this.glasses);
    this.visible = false;
  }

  place(rig, look, helmet = false) {
    const hat = helmet ? 'none' : look.headwear;
    this.cap.visible = hat === 'cap';
    this.band.visible = hat === 'visor';
    this.brim.visible = hat !== 'none';
    this.glasses.visible = look.glasses;
    this.visible = this.brim.visible || this.glasses.visible;
    if (!this.visible) return;
    rig.headTransform(this.position, this.quaternion);
    this.scale.setScalar(rig.s);
    this.updateMatrixWorld(true);
  }

  dispose() {
    const geometries = new Set();
    this.traverse((object) => { if (object.geometry) geometries.add(object.geometry); });
    for (const geometry of geometries) geometry.dispose();
    this.removeFromParent();
  }
}
