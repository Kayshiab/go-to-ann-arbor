// Exploration quests (docs/quests/exploration.md), and the quest system they run on (docs/quests/README.md):
// the panel, the HUD card, the map marks, the door's glow, the order-wait-grab flow, the prompt, the log, the save.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeWorld, QUESTS } from './harness.mjs';
import { QUEST_TYPES, INTERACT_COLOR } from '../../Web/js/quests.js';
import { GEO } from '../../Web/js/city-geodata.js';
import { readFileSync } from 'node:fs';
import { beginShopBays, setShopTypes, shopWallRow, shopBays, bayDoorLeft } from '../../Web/js/shop-types.js';

// the businesses' kinds, as the city loads them (shop-types.js setShopTypes)
const SHOP_DATA = JSON.parse(readFileSync(new URL('../../Web/data/shop-types.json', import.meta.url)));

const ID = 'comet-coffee';
// Comet Coffee's sign, as the city's data has it
function cometSign() {
  const { names, list } = GEO.signs, ni = names.indexOf('Comet Coffee');
  for (let i = 0; i < list.length / 7; i++) if (list[i * 7 + 5] === ni) return { i, x: list[i * 7], z: list[i * 7 + 1], deg: list[i * 7 + 2] };
  throw new Error('no Comet Coffee sign');
}
const text = (el) => el?.textContent ?? '';
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('the panel lists every quest with its colour-coded type, and following one sets up the HUD card, map and save', () => {
  const w = makeWorld();
  const rows = document.querySelectorAll('.quest-item');
  assert.equal(rows.length, QUESTS.length);
  for (const [k, q] of QUESTS.entries()) {
    const label = rows[k].querySelector('.quest-type');
    assert.equal(label.textContent, QUEST_TYPES[q.type].label, `${q.id}'s type label`);
    assert.equal(label.style.getPropertyValue('--quest-color'), QUEST_TYPES[q.type].color);
  }
  // the three types' colours are distinct, and none is the interact colour or the GPS route's maize
  const colours = Object.values(QUEST_TYPES).map((t) => t.color);
  assert.equal(new Set([...colours, INTERACT_COLOR, '#ffcb05']).size, colours.length + 2);

  rows[QUESTS.findIndex((q) => q.id === ID)].click();
  w.step();
  const q = w.quest(ID), card = document.getElementById('hud-quest');
  assert.equal(w.qs.active, q);
  assert.equal(card.hidden, false);
  assert.match(text(card), /Grab coffee at Comet Coffee/);
  assert.match(text(card), /Exploration/);
  assert.match(text(card), /Walk to Comet Coffee · [\d.]+ (m|mi)/);
  assert.equal(w.map.waypoint.name, q.name);
  assert.deepEqual(w.map.questMark, { x: q.target.x, z: q.target.z, color: QUEST_TYPES.explore.color });
  assert.equal(w.qs.beacon.visible, true);
  assert.equal(w.saved().active, ID);
  // the panel now marks it active and offers to stop following it
  assert.ok(document.querySelector('.quest-item.active'));
  assert.match(text(document.getElementById('quests-list')), /Stop following/);

  w.qs.stop();
  w.step();
  assert.equal(w.qs.active, null);
  assert.equal(card.hidden, true);
  assert.equal(w.map.waypoint, null);
  assert.equal(w.map.questMark, null);
  assert.equal(w.qs.beacon.visible, false);
  assert.equal(w.saved().active, null);
});

test('the glow and the spot to stand are fitted to the door the storefront paints, once the shop\'s bay is recorded', () => {
  const sign = cometSign();
  const w = makeWorld();
  w.qs.start(ID);
  const q = w.quest(ID);
  // before the buildings record their bays: the spot is 2 m out from the sign, and there's no glow yet
  const a = (sign.deg * Math.PI) / 180;
  assert.ok(dist(q.target, { x: sign.x + Math.sin(a) * 2, z: sign.z + Math.cos(a) * 2 }) < 0.01);
  w.moveTo(q.target.x, q.target.z);
  w.step();
  assert.equal(w.qs.glow.visible, false);

  // the shop's wall recorded as the city's buildings record it: the building to the west, its front facing State St
  beginShopBays();
  setShopTypes(SHOP_DATA);
  shopWallRow({ x: sign.x - 0.18, y: sign.z + 7.3 }, { x: sign.x - 0.18, y: sign.z - 7.7 }, { ground: 0 });
  const bay = shopBays().find((b) => b.sign === sign.i);
  assert.ok(bay, 'Comet Coffee has a bay');
  w.step(0.6);
  // the door: 1.12 m wide, 0.24 m in from the bay's left edge or 1.36 m in from its right, on the wall
  const door = q.door;
  assert.ok(door, 'the door was found');
  const along = (door.x - bay.x) * bay.ux + (door.z - bay.z) * bay.uz + bay.width / 2;
  assert.ok(Math.abs(along - ((bayDoorLeft(bay.biz, bay.col) ? 0.24 : bay.width - 1.36) + 0.56)) < 1e-6);
  assert.ok(Math.abs((door.x - bay.x) * bay.uz - (door.z - bay.z) * bay.ux) < 1e-6, 'on the wall');
  // the spot to stand is 1.3 m out in front of it, toward the street (east), and the route and marker moved there
  assert.ok(Math.abs(q.target.x - (door.x + 1.3)) < 0.05 && Math.abs(q.target.z - door.z) < 0.05);
  assert.deepEqual([w.map.waypoint.x, w.map.waypoint.z], [q.target.x, q.target.z]);
  assert.deepEqual([w.map.questMark.x, w.map.questMark.z], [q.target.x, q.target.z]);
  // the glow on the door, turned to face out of the wall, shown within 40 m and not from farther
  w.step();
  assert.equal(w.qs.glow.visible, true);
  assert.ok(Math.abs(Math.sin(w.qs.glow.rotation.y) - 1) < 0.01, 'facing east');
  w.moveTo(q.target.x + 45, q.target.z);
  w.step();
  assert.equal(w.qs.glow.visible, false);
});

test('order, wait and grab: the prompt only once the key works, then a celebration before the fact card', () => {
  const w = makeWorld();
  w.qs.start(ID);
  const q = w.quest(ID), prompt = document.getElementById('quest-prompt');
  // 5 m away: no prompt and no hint, and the key does nothing
  w.moveTo(q.target.x + 5, q.target.z);
  w.step();
  assert.equal(prompt.hidden, true);
  assert.equal(w.qs.hintWords(), '');
  assert.equal(w.qs.interact(), false);
  // at the door: the prompt appears at once, and the key opens the menu
  w.moveTo(q.target.x + 1, q.target.z);
  w.step();
  assert.equal(prompt.hidden, false);
  assert.match(text(prompt), /F\s*Order coffee/);
  assert.equal(w.qs.hintWords(), 'Order coffee');
  prompt.click(); // (a tap on the prompt does what the key does)
  const items = document.querySelectorAll('.quest-menu-item');
  assert.deepEqual(items.map(text), q.menu);
  assert.equal(document.getElementById('quest-dialog').hidden, false);
  // a drink picked: the wait, with its bar filling
  items[1].click();
  assert.equal(w.qs.step, 'wait');
  assert.equal(document.getElementById('quest-dialog').hidden, true);
  w.step(q.waitSecs / 2);
  assert.match(text(document.getElementById('hud-quest')), /Waiting for your latte · \d s/);
  const fill = document.querySelector('.quest-bar').children[0];
  assert.equal(fill.style.width, '50%');
  w.step(q.waitSecs / 2 + 0.1);
  assert.equal(w.qs.step, 'ready');
  assert.equal(w.qs.hintWords(), 'Grab latte');
  // grabbed: won, saved, celebrated; the fact card only once the celebration's done
  assert.equal(w.qs.interact(), true);
  assert.equal(w.qs.status[ID], 'won');
  assert.equal(w.saved().status[ID], 'won');
  assert.equal(w.qs.active, null);
  const party = document.querySelector('.quest-celebrate');
  assert.ok(party, 'the celebration is up');
  assert.match(text(party), /Quest complete.*Grab coffee at Comet Coffee.*Exploration/);
  assert.equal(document.getElementById('quest-dialog').hidden, true);
  w.qs.celebration.end();
  assert.equal(document.querySelector('.quest-celebrate'), null);
  assert.equal(document.getElementById('quest-dialog').hidden, false);
  assert.match(text(document.getElementById('quest-dialog')), /You grabbed a latte\..*Nickels Arcade/);
  // and it can be followed again
  w.qs.start(ID);
  assert.equal(w.qs.active?.id, ID);
});

test('walking away cancels an order, and in a car the quest asks the player to get out', () => {
  const w = makeWorld();
  w.qs.start(ID);
  const q = w.quest(ID);
  w.moveTo(q.target.x, q.target.z);
  w.step();
  w.qs.interact();
  assert.equal(w.qs.step, 'menu');
  // the menu closes if they walk off from it
  w.moveTo(q.target.x + q.leaveRadius + 1, q.target.z);
  w.step();
  assert.equal(w.qs.step, 'go');
  assert.equal(document.getElementById('quest-dialog').hidden, true);
  // an order left before it's ready is lost, with a line in the log saying so
  w.moveTo(q.target.x, q.target.z);
  w.step();
  w.qs.interact();
  w.qs.order('Tea');
  w.step(2);
  w.moveTo(q.target.x + q.leaveRadius + 1, q.target.z);
  w.step(0.5, 2);
  assert.equal(w.qs.step, 'go');
  assert.ok(w.log().some((l) => /You left before your tea was ready/.test(l)), w.log().join(' | '));
  // in a car beside the door: told to get out, and no prompt or hint
  w.cm.activeMode = 'car';
  w.moveTo(q.target.x + 3, q.target.z);
  w.step();
  assert.match(text(document.getElementById('hud-quest')), /Get out and walk to the door/);
  assert.equal(document.getElementById('quest-prompt').hidden, true);
  assert.equal(w.qs.hintWords(), '');
});

test('a quest followed when the game closed comes back with its GPS route, and the log types in, keeps four and fades', () => {
  const w = makeWorld({ saved: { status: {}, medals: {}, active: ID } });
  assert.equal(w.qs.active?.id, ID);
  assert.ok(w.map.waypoint, 'the GPS route came back too');
  assert.equal(w.map.waypoint.name, w.quest(ID).name);
  // a quest that's done isn't restored as followed... but a won exploration quest can still be picked again
  const v = makeWorld({ saved: { status: { [ID]: 'won' }, active: null } });
  assert.equal(v.qs.active, null);
  assert.equal(v.qs.status[ID], 'won');
  assert.equal(v.qs.canStart(v.quest(ID)), true);

  // the log: typed in a character at a time, at most four lines, each gone after about six seconds
  v.qs.say('One');
  v.step(0.01);
  assert.ok(v.log()[0].length < 'One'.length + 1);
  v.step(1);
  assert.deepEqual(v.log(), ['One']);
  for (const t of ['Two', 'Three', 'Four', 'Five']) v.qs.say(t);
  v.step(1);
  assert.deepEqual(v.log(), ['Two', 'Three', 'Four', 'Five']);
  v.step(5.2);
  assert.ok(document.querySelector('.quest-log-line').classList.contains('fade'), 'old lines fade');
  v.step(0.5);
  assert.equal(v.log().length, 0);
});
