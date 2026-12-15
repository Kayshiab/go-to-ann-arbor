import * as THREE from 'three/webgpu';
import { BUTTON } from '../lamp-game.js';
import { PersonCrowd, PersonRig } from './pedestrians.js';
import { PLAYER_LOOK, CharacterAccessories, CharacterStyle, defaultLook, hats, hairstyles, outfits, saveLook, swatches } from './character-look.js';

const labels = { skin: 'Skin tone', hairColor: 'Hair color', jacket: 'Jacket', shirt: 'Shirt', trousers: 'Trousers' };
const width = 192, height = 252;
const button = (text) => Object.assign(document.createElement('button'), { type: 'button', textContent: text });

export class CharacterEditor {
  constructor(renderer, playerStyle, opener) {
    this.renderer = renderer;
    this.playerStyle = playerStyle;
    this.opener = opener;
    this.previewStyle = new CharacterStyle();
    const dialog = this.dialog = document.createElement('dialog');
    dialog.className = 'character-editor';
    dialog.setAttribute('aria-labelledby', 'character-heading');
    dialog.innerHTML = `<h2 id="character-heading">Character</h2>
      <div class="character-layout">
        <canvas width="${width}" height="${height}" role="img" aria-label="Full-body character preview"></canvas>
        <div class="character-fields"></div>
      </div>
      <footer><button type="button" data-restore>Restore default</button>
        <button type="button" data-cancel>Cancel</button><button type="button" data-apply>Apply</button></footer>
      <p role="status" hidden></p>`;
    document.body.append(dialog);
    this.canvas = dialog.querySelector('canvas');
    const fields = dialog.querySelector('.character-fields');
    const presets = document.createElement('fieldset');
    presets.innerHTML = '<legend>Outfits</legend>';
    for (const [name, [jacket, shirt, trousers]] of Object.entries(outfits)) {
      const preset = button(name);
      preset.onclick = () => this.change({ jacket, shirt, trousers });
      presets.append(preset);
    }
    fields.append(presets);
    for (const [field, choices] of Object.entries(swatches)) {
      this.addOptions(fields, field, labels[field], { default: ['Default'], ...choices });
    }
    this.addOptions(fields, 'hair', 'Hairstyle', hairstyles);
    this.addOptions(fields, 'headwear', 'Headwear', hats);
    const accessories = document.createElement('fieldset');
    accessories.innerHTML = '<legend>Accessories</legend>';
    for (const [id, title] of [['glasses', 'Glasses'], ['backpack', 'Backpack']]) {
      const toggle = button(title);
      toggle.dataset.field = id;
      toggle.onclick = () => this.change({ [id]: !this.isOn(id) });
      accessories.append(toggle);
    }
    fields.append(accessories);

    this.status = dialog.querySelector('[role="status"]');
    dialog.querySelector('[data-restore]').onclick = () => { this.draft = { ...defaultLook }; this.refresh(); };
    dialog.querySelector('[data-cancel]').onclick = () => dialog.close();
    dialog.querySelector('[data-apply]').onclick = () => {
      if (!saveLook(this.draft)) {
        this.status.textContent = 'Could not save character on this device.';
        this.status.hidden = false;
        return;
      }
      playerStyle.set(this.draft);
      dialog.close();
    };
    opener.onclick = () => {
      this.draft = { ...playerStyle.look };
      this.status.hidden = true;
      dialog.showModal();
      this.onOpen?.();
      this.refresh();
    };
  }

  addOptions(container, id, title, choices) {
    const group = document.createElement('fieldset');
    group.innerHTML = `<legend>${title}</legend>`;
    for (const [value, choice] of Object.entries(choices)) {
      const [name, hex] = Array.isArray(choice) ? choice : [choice];
      const option = button(name);
      option.dataset.field = id;
      option.dataset.value = value;
      if (hex !== undefined) option.style.setProperty('--swatch', '#' + hex.toString(16).padStart(6, '0'));
      option.onclick = () => this.change({ [id]: value });
      group.append(option);
    }
    container.append(group);
  }

  isOn(id) {
    return this.draft[id] === true;
  }

  change(changes) {
    Object.assign(this.draft, changes);
    this.refresh();
  }

  refresh() {
    for (const option of this.dialog.querySelectorAll('[data-field]')) {
      const { field, value } = option.dataset;
      option.setAttribute('aria-pressed', value === undefined ? this.isOn(field) : this.draft[field] === value);
    }
    this.previewStyle.set(this.draft);
    this.revision = (this.revision ?? 0) + 1;
    this.dirty = true;
  }

  handlePad(pad) {
    if (!pad?.pressed) return;
    const pressed = pad.pressed;
    if (pressed & BUTTON.B) { this.dialog.close(); return; }
    if (pressed & BUTTON.A) {
      if (this.dialog.contains(document.activeElement)) document.activeElement.click();
      return;
    }
    const direction = pressed & (BUTTON.RIGHT | BUTTON.DOWN) ? 1 : pressed & (BUTTON.LEFT | BUTTON.UP) ? -1 : 0;
    if (!direction) return;
    const buttons = [...this.dialog.querySelectorAll('button')];
    const current = buttons.indexOf(document.activeElement);
    buttons[(current + direction + buttons.length) % buttons.length].focus();
  }

  buildPreview() {
    this.preview = new THREE.Scene();
    this.preview.background = new THREE.Color(0x303a3c);
    this.camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 20);
    this.camera.position.set(2.15, 1.25, 3.25);
    this.camera.lookAt(0, 0.96, 0);
    const key = new THREE.DirectionalLight(0xffedd8, 2.2);
    key.position.set(2, 4, 3);
    this.preview.add(key, new THREE.HemisphereLight(0xdfedff, 0xad9587, 2.2));
    this.rig = new PersonRig(PLAYER_LOOK);
    this.rig.update(0, 0, 0, 0, () => 0);
    this.crowd = new PersonCrowd(1, { farDistance: Infinity, castShadow: false, style: this.previewStyle });
    this.crowd.begin();
    this.crowd.add(this.rig);
    this.crowd.end();
    this.accessories = new CharacterAccessories();
    this.preview.add(this.accessories, ...this.crowd.meshes);
    this.target = new THREE.RenderTarget(width, height, { colorSpace: THREE.SRGBColorSpace });
  }

  render() {
    if (!this.dialog.open || !this.dirty || this.reading) return;
    if (!this.preview) this.buildPreview();
    const { renderer, revision } = this;
    this.dirty = false;
    this.accessories.place(this.rig, this.previewStyle.look);
    renderer.setRenderTarget(this.target);
    try {
      renderer.render(this.preview, this.camera);
      this.reading = true;
      renderer.readRenderTargetPixelsAsync(this.target, 0, 0, width, height).then((pixels) => {
        if (revision !== this.revision || !this.dialog.open) return;
        const ctx = this.canvas.getContext('2d'), frame = ctx.createImageData(width, height);
        const stride = width * 4;
        for (let y = 0; y < height; y++) {
          const row = (height - y - 1) * stride;
          frame.data.set(pixels.subarray(row, row + stride), y * stride);
        }
        ctx.putImageData(frame, 0, 0);
      }).catch(() => {
        this.status.textContent = 'Character preview unavailable.';
        this.status.hidden = false;
      }).finally(() => { this.reading = false; });
    } finally {
      renderer.setRenderTarget(null);
    }
  }

  dispose() {
    this.opener.onclick = null;
    this.dialog.remove();
    this.accessories?.dispose();
    for (const mesh of this.crowd?.meshes ?? []) mesh.material.dispose();
    this.target?.dispose();
  }
}
