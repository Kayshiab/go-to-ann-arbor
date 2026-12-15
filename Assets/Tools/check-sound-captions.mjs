import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SoundCaptions } from '../../Web/js/sound-captions.js';

class Element {
  children = [];
  attributes = new Map();

  setAttribute(key, value) { this.attributes.set(key, value); }
  replaceChildren() { this.children.length = 0; }
  appendChild(child) { this.children.push(child); child.parent = this; }
  remove() { this.parent.children.splice(this.parent.children.indexOf(this), 1); }
}

globalThis.document = { hidden: false, createElement: () => new Element() };

function setup(enabled = true) {
  const region = new Element(), button = new Element();
  const captions = new SoundCaptions(region, button, enabled);
  captions.update({ x: 0, y: 0, z: 0 }, 0);
  return { captions, region, button };
}

test('closed captions are optional and clear immediately when disabled', () => {
  const { captions, region, button } = setup(false);
  captions.sound('horn', null, 140, { now: 0 });
  assert.equal(region.children.length, 0);
  assert.equal(button.attributes.get('aria-pressed'), 'false');
  captions.setEnabled(true);
  captions.sound('horn', null, 140, { now: 0 });
  assert.equal(region.children[0].textContent, '[Car horn]');
  captions.setEnabled(false);
  assert.equal(region.children.length, 0);
});

test('nearby sounds repeat in a single line and expire after the last cue', () => {
  const { captions, region } = setup();
  captions.sound('door', { x: 501, y: 0, z: 0 }, 35, { now: 0 });
  assert.equal(region.children.length, 0);
  captions.sound('door', { x: 5, y: 0, z: 0 }, 35, { now: 0 });
  captions.sound('door', { x: 5, y: 0, z: 0 }, 35, { now: 1000 });
  captions.expire(3000);
  assert.equal(region.children.length, 1);
  captions.expire(3500);
  assert.equal(region.children.length, 0);
});

test('important events take priority, and bus captions include the stop name', () => {
  const { captions, region } = setup();
  for (const kind of ['footstep', 'chirp', 'creak', 'buschime']) {
    captions.sound(kind, null, 100, { now: 0, text: kind === 'buschime' ? 'State Street' : undefined });
  }
  assert.equal(region.children.length, 3);
  assert.equal(region.children.at(-1).textContent, '[Bus stop chime] State Street');
  assert(!region.children.some(child => child.textContent === '[Footsteps]'));
});

test('a camera jump clears captions from the old location', () => {
  const { captions, region } = setup();
  captions.sound('trainhorn', null, 1200, { now: 0 });
  captions.update({ x: 180, y: 0, z: 0 }, 100);
  assert.equal(region.children.length, 0);
});
