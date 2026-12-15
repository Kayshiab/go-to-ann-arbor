import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Evaluate pure timeline exports without loading the browser renderer.
function moduleBody(path, names, args = {}, prefix = '') {
  const source = readFileSync(path, 'utf8').replace(/^import[\s\S]*?from ['"][^'"]+['"];\n/gm, '').replace(/^export /gm, '');
  return new Function(...Object.keys(args), `${prefix}\n${source}\nreturn { ${names.join(', ')} };`)(...Object.values(args));
}
const stadium = moduleBody('Web/js/michigan-game-day-stadium.js',
  ['GAME_DAY_PLAYS', 'ALL_LOOP_SECONDS', 'allHourAtSeconds', 'crowdShareAtHour',
    'possessionAtHour', 'scoreAtHour', 'playerPose', 'ballPose']);
const { GAME_DAY_PLAYS, possessionAtHour, scoreAtHour, playerPose, ballPose } = stadium;
const activities = await import('data:text/javascript,' + encodeURIComponent(readFileSync('Web/js/michigan-game-day-activities.js', 'utf8')));
for (const id of ['pioneer', 'golf']) {
  const start = () => activities.startGameDayActivity(id, 0);
  assert.equal(activities.pressGameDayActivity(start(), 540).lastPoints, 3);
  assert.equal(activities.pressGameDayActivity(start(), 71).lastPoints, 1);
  assert.equal(activities.pressGameDayActivity(start(), 270).lastPoints, 0);
}
assert.ok(Math.abs(650 / activities.GAME_DAY_TOSS_PERIOD_MS - .6) < .01, 'throw slider is about 40% slower');
for (const [at, points] of [[2500, 3], [1600, 1], [500, 0]])
  assert.equal(activities.pressGameDayActivity(activities.startGameDayActivity('burns', 0), at).lastPoints, points);
assert.equal(activities.tickGameDayActivity(activities.startGameDayActivity('burns', 0), 4500).lastPoints, 0);
assert.notEqual(activities.gameDayResultColor(3), activities.gameDayResultColor(1));
assert.notEqual(activities.gameDayResultColor(1), activities.gameDayResultColor(0));
for (const [id, layout] of Object.entries(activities.GAME_DAY_ACTIVITY_LAYOUTS)) {
  assert.ok(Math.hypot(...layout.stand) > 4.8, `${id} stand spot is separate from quest checkpoint`);
  assert.ok(Math.hypot(layout.stand[0] - layout.target[0], layout.stand[1] - layout.target[1]) >= (id === 'burns' ? 2.5 : 5),
    `${id} throw/cook station has standing room`);
}
assert.equal(activities.GAME_DAY_ACTIVITY_LAYOUTS.burns.target[0], -20, 'grill moved into the park');
assert.equal(activities.GAME_DAY_ACTIVITY_LAYOUTS.burns.target[1], -1, 'grill is close to its stand spot');
for (const id of ['pioneer', 'golf']) {
  const stand = { x: 0, z: 0 }, target = { x: 0, z: 6 };
  const hit = activities.gameDayProjectilePose(id, stand, target, 3, 1, 1.25, 0);
  const near = activities.gameDayProjectilePose(id, stand, target, 1, 1, 1.25, 0);
  const miss = activities.gameDayProjectilePose(id, stand, target, 0, 1, 1.25, 0);
  assert.ok(hit.x < near.x && near.x < miss.x, `${id} result paths separate`);
  assert.ok(activities.gameDayProjectilePose(id, stand, target, 3, .5, 1.25, 0).y > hit.y,
    `${id} has a full arcing flight`);
}
const { townTime } = await import('data:text/javascript,' + encodeURIComponent(readFileSync('Web/js/town-clock.js', 'utf8')));
assert.equal(townTime('now', Date.parse('2026-12-10T14:00:00Z')).hour, 9);
assert.equal(townTime('now', Date.parse('2026-07-10T13:00:00Z')).hour, 9);
assert.equal(townTime('now', Date.parse('2026-03-08T06:59:00Z')).hour, 1 + 59 / 60);
assert.equal(townTime('now', Date.parse('2026-03-08T07:00:00Z')).hour, 3);
assert.equal(townTime('now', Date.parse('2026-11-01T05:59:00Z')).hour, 1 + 59 / 60);
assert.equal(townTime('now', Date.parse('2026-11-01T06:00:00Z')).hour, 1);
assert.equal(GAME_DAY_PLAYS.length, 10);
assert.equal(new Set(GAME_DAY_PLAYS.map((p) => p.name)).size, 10);
assert.equal(new Set(GAME_DAY_PLAYS.map((play, index) => {
  const state = { index, phase: 'michigan', action: .75 };
  const ball = ballPose(state);
  return `${ball.x.toFixed(2)},${ball.z.toFixed(2)}`;
})).size, 10, 'every scoring play has a distinct ball route');
assert.equal(stadium.ALL_LOOP_SECONDS, 360);
for (const [seconds, hour] of [[0, 8], [40, 9], [80, 10], [160, 12], [300, 15.5], [320, 16], [359.99, 16.99975], [360, 8], [720, 8]]) {
  assert.ok(Math.abs(stadium.allHourAtSeconds(seconds) - hour) < .001, `ALL ${seconds}s`);
}
for (const [hour, crowd] of [[8, 0], [10, 0], [11, .5], [12, 1], [15.5, 1], [15.75, .5], [16, 0], [17, 0]]) {
  assert.equal(stadium.crowdShareAtHour(hour), crowd);
}
for (let i = 0; i < 10; i++) {
  const at = (fraction) => 12 + (i + fraction) * 3.5 / 10;
  for (const [fraction, down] of [[.02, 1], [.12, 2], [.22, 3]]) {
    const state = possessionAtHour(at(fraction));
    assert.equal(state.index, i); assert.equal(state.phase, 'osu'); assert.equal(state.down, down);
    assert.equal(scoreAtHour(at(fraction)), i * 7);
  }
  assert.equal(possessionAtHour(at(.32)).phase, 'punt');
  const action = possessionAtHour(at(.7));
  assert.equal(action.phase, 'michigan');
  const play = GAME_DAY_PLAYS[i];
  if (play.pass) {
    const flight = { ...action, action: (play.throwAt + play.catchAt) / 2 };
    assert.equal(ballPose(flight).airborne, true);
    const caught = { ...action, action: play.catchAt };
    assert.equal(ballPose(caught).airborne, false);
    assert.deepEqual([ballPose(caught).x, ballPose(caught).z],
      [playerPose(caught, 0, play.runner).x, playerPose(caught, 0, play.runner).z]);
  }
  assert.ok(playerPose(possessionAtHour(at(.879)), 0, play.runner).z >= 45.7,
    'carrier reaches the end zone before the score changes');
  assert.equal(scoreAtHour(at(.879)), i * 7);
  const touchdown = possessionAtHour(at(.881));
  assert.equal(touchdown.phase, 'celebrate');
  assert.ok(playerPose(touchdown, 0, play.runner).z >= 45.7);
  assert.equal(scoreAtHour(at(.881)), (i + 1) * 7);
}
assert.equal(scoreAtHour(15.5), 70);
assert.equal(possessionAtHour(15.5), null);
assert.equal(stadium.crowdShareAtHour(16), 0);
const scoringSteps = new Set();
for (let second = 0; second <= 12600; second++) scoringSteps.add(scoreAtHour(12 + second / 3600));
assert.deepEqual([...scoringSteps], Array.from({ length: 11 }, (_, i) => i * 7));

// Exercise the actual quest controller with a light DOM and Three.js stand-in.
class Object3D {
  constructor() {
    this.children = []; this.position = { x: 0, y: 0, z: 0, set: (x, y, z) => Object.assign(this.position, { x, y, z }) };
    this.rotation = { x: 0, y: 0, z: 0, set: (x, y, z) => Object.assign(this.rotation, { x, y, z }) };
    this.scale = { x: 1, y: 1, z: 1, set: (x, y, z) => Object.assign(this.scale, { x, y, z }) };
    this.matrix = {};
  }
  add(...objects) { for (const obj of objects) { this.children.push(obj); obj.parent = this; } }
  removeFromParent() { if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); }
  updateMatrix() {}
}
let matrixCalls = 0, createdMeshes = 0;
class Mesh extends Object3D {
  constructor(geometry, material, count = 0) { super(); createdMeshes++; this.geometry = geometry; this.material = material; this.instanceMatrix = {}; this.instanceColor = {}; this.count = count; }
  setMatrixAt() { matrixCalls++; }
  setColorAt(i, color) { this.colors ??= {}; this.colors[i] = color.hex; }
  computeBoundingSphere() { this.boundingSphere = {}; }
}
let disposedResources = 0, createdResources = 0;
class Disposable { constructor(...args) { createdResources++; this.args = args; this.color = { hex: null, setHex(hex) { this.hex = hex; } }; } translate() { return this; } dispose() { disposedResources++; } }
const THREE = { Group: Object3D, Mesh, InstancedMesh: Mesh, Object3D,
  MeshStandardMaterial: Disposable, BoxGeometry: Disposable, ConeGeometry: Disposable,
  CylinderGeometry: Disposable, SphereGeometry: Disposable, TorusGeometry: Disposable,
  PlaneGeometry: Disposable, MeshBasicNodeMaterial: Disposable, CanvasTexture: Disposable,
  Sprite: class extends Object3D { constructor(material) { super(); this.material = material; } },
  SpriteNodeMaterial: Disposable,
  Color: class { constructor(hex) { this.hex = hex; } }, DoubleSide: 2, SRGBColorSpace: 'srgb' };
const PERSON_STYLE = { MAIZE_BLUE: 2, CASUAL: 4, GAME_MICHIGAN: 8, GAME_OHIO: 16 };
let builtPeople = 0, disposedPeople = 0;
const crowdDetails = [];
class PersonCrowd {
  constructor(maxCount, options = {}) {
    this.maxCount = maxCount;
    crowdDetails.push(options.detail);
    this.meshes = [new Mesh(new Disposable(), new Disposable())];
    this.lods = [{ mesh: this.meshes[0], pose: { value: new Disposable() } }];
    builtPeople++;
  }
  begin() { this.count = 0; }
  add() { this.count++; }
  end() { this.meshes[0].count = this.count; }
}
const gameDayRigs = [];
const gameDayRig = (_seed, x, z) => {
  const rig = { x, z, update(_dt, nextX, nextZ) { this.x = nextX; this.z = nextZ; } };
  gameDayRigs.push(rig);
  return rig;
};
const disposeGameDayCrowd = (crowd) => {
  disposedPeople++;
  for (const lod of crowd.lods) {
    lod.mesh.removeFromParent(); lod.mesh.geometry.dispose(); lod.mesh.material.dispose(); lod.pose.value.dispose();
  }
};
class Element {
  constructor() { this.handlers = {}; this.classList = { toggle() {} }; this.check = { textContent: '' }; this.hidden = false; this.dataset = {}; this.style = {}; }
  addEventListener(type, handler) { this.handlers[type] = handler; }
  removeEventListener(type) { delete this.handlers[type]; }
  click(type = 'click') { this.handlers[type]?.(); }
  setAttribute() {}
  focus() {}
  querySelector() { return this.check; }
}
const ids = ['game-day-hud', 'game-day-phase', 'game-day-scoreboard', 'game-day-score-status',
  'game-day-score', 'game-day-play', 'game-day-count', 'game-day-next', 'game-day-preview',
  'game-day-reset', 'game-day-reset-confirm', 'game-day-reset-yes', 'game-day-reset-cancel',
  'game-day-activity', 'game-day-activity-title', 'game-day-activity-help',
  'game-day-activity-status', 'game-day-activity-meter-fill'];
const elements = Object.fromEntries(ids.map((id) => [id, new Element()]));
const rows = Object.fromEntries(['pioneer', 'golf', 'burns'].map((id) => [id, new Element()]));
const document = { getElementById: (id) => elements[id], querySelector: (selector) => rows[selector.match(/"(.*?)"/)[1]],
  createElement: () => ({ getContext: () => ({ fillRect() {}, strokeRect() {}, fillText() {} }) }) };
const saved = new Map();
let now = 0, elapsed = 0, autoHour = 8, resetCalls = 0, rewardCalls = 0, stadiumDisposes = 0;
let person = null, carLook = { kind: 'sedan', hex: 0xabcdef, style: 2 };
const stadiumUpdates = [];
const game = moduleBody('Web/js/michigan-game-day.js',
  ['createMichiganGameDay', 'gameDayPhase', 'gameDayPreviewHour', 'MICHIGAN_CAR_LOOK', 'STOPS',
    'isMichiganRewardLook', 'defaultPaintAfterGameDayReset'],
  { THREE, load: (key) => saved.get(key), save: (key, value) => saved.set(key, value),
    townTime: (_id, instant) => autoHour === null ? townTime('now', instant) : { hour: autoHour },
    createMichiganGameDayStadium: () => ({ update: (...args) => stadiumUpdates.push(args), dispose() { stadiumDisposes++; } }),
    PersonCrowd, PERSON_STYLE, gameDayRig, disposeGameDayCrowd,
    ...activities,
    scoreAtHour, allHourAtSeconds: stadium.allHourAtSeconds,
    playAtHour: possessionAtHour, GAME_DAY_PLAYS, document,
    Date: { now: () => now }, performance: { now: () => elapsed } });
const mainSource = readFileSync('Web/js/main.js', 'utf8');
assert.match(mainSource, /createMichiganGameDay\(\{/);
assert.match(mainSource, /gameDay\.update\(\)/);
assert.match(mainSource, /gameDay\.dispose\(\)/);
assert.match(mainSource, /interactOnE = \(e\) => gameDay\.tryInteract\(e\)/);
assert.match(readFileSync('Web/js/controllers.js', 'utf8'), /e\.code === 'KeyE' && this\.interactOnE\?\.\(e\)/);
assert.deepEqual(game.defaultPaintAfterGameDayReset({ ...game.MICHIGAN_CAR_LOOK }),
  { ...game.MICHIGAN_CAR_LOOK, hex: 0xffcb05, style: 0 });
assert.equal(game.defaultPaintAfterGameDayReset(carLook), null);
assert.equal(game.isMichiganRewardLook(carLook), false);
for (const stop of game.STOPS) {
  const { stand, target } = activities.GAME_DAY_ACTIVITY_LAYOUTS[stop.id];
  for (const [tx, tz] of stop.tents) {
    assert.ok(Math.hypot(target[0] - tx, target[1] - tz) > 6.7, `${stop.id} activity clears tents`);
    assert.ok(Math.hypot(stand[0] - tx, stand[1] - tz) > 6.7, `${stop.id} stand clears tents`);
  }
}
assert.equal(game.gameDayPhase(8.99), 'upcoming');
assert.equal(game.gameDayPhase(9), 'pregame');
assert.equal(game.gameDayPhase(12), 'live');
assert.equal(game.gameDayPhase(15.5), 'final');
assert.equal(game.gameDayPreviewHour('auto', 0, 10.25), 10.25);
let scene = new Object3D();
const player = { position: { x: 0, y: 0, z: 0 } };
const makeController = () => game.createMichiganGameDay({ scene, groundHeight: () => 0,
  getPlayer: () => player, getPerson: () => person,
  onReward: () => { rewardCalls++; carLook = { ...game.MICHIGAN_CAR_LOOK }; return true; },
  onResetReward: () => { resetCalls++; const look = game.defaultPaintAfterGameDayReset(carLook); if (look) carLook = look; return !!look; } });
let controller = makeController();
assert.equal(builtPeople, 2, 'tailgate and Ani use the shared person builder');
assert.deepEqual(crowdDetails, [1, 1]);
assert.equal(gameDayRigs.length, 34, '30 tent fans, three greeters, and Ani');
assert.equal(scene.children[0].children.filter((child) => child instanceof THREE.Sprite).length, 0);
assert.equal(scene.children[0].children.filter((child) => child.name?.startsWith('Tailgate ')
  && child.children.some((item) => item instanceof THREE.Sprite)).length, 3, 'three world labels');
assert.ok(scene.children[1].children.some((item) => item instanceof THREE.Sprite), 'Ani world label');
for (const [id, site] of ['pioneer', 'golf', 'burns'].map((id, i) => [id, scene.children[0].children[i]])) {
  const mark = site.children.find((item) => item.name === `GameDayStandHere:${id}`);
  assert.ok(mark, `${id} has a visible stand spot`);
  assert.ok(mark.geometry.args[0] <= .5 && mark.geometry.args[1] <= .07, `${id} stand ring is small`);
  assert.ok(site.children.some((item) => item.geometry?.args[0] === 2.8 && item.geometry?.args[1] === .7),
    `${id} has a small flat instruction plate`);
}
assert.ok(gameDayRigs.slice(0, 5).every((rig) => Math.abs(rig.x - (-192 - 18)) <= 3
  && Math.abs(rig.z - (1758 - 10)) <= 3), 'fans stay under the Pioneer tent');
assert.ok(scene.children[0].children.filter((child) => child instanceof Mesh && child.count > 10).length >= 3,
  'tailgate furniture and food are instanced');
assert.equal(elements['game-day-hud'].dataset.phase, 'upcoming');
for (const [hour, phase] of [[9, 'pregame'], [10, 'pregame'], [12, 'live'], [15.5, 'final'], [16, 'final']]) {
  autoHour = hour; now += 60000; controller.update();
  assert.equal(elements['game-day-hud'].dataset.phase, phase, `Auto ${hour}`);
  assert.equal(stadiumUpdates.at(-1)[0], hour);
  assert.equal(scene.children[0].visible, phase === 'pregame', `tailgates at ${hour}`);
}
assert.equal(stadiumUpdates.at(-1)[2], false);
for (const [iso, phase] of [
  ['2026-03-08T06:59:00Z', 'upcoming'], ['2026-03-08T07:00:00Z', 'upcoming'],
  ['2026-11-01T05:59:00Z', 'upcoming'], ['2026-11-01T06:00:00Z', 'upcoming'],
  ['2026-07-10T12:59:00Z', 'upcoming'], ['2026-07-10T13:00:00Z', 'pregame'],
  ['2026-07-10T16:00:00Z', 'live'], ['2026-07-10T19:30:00Z', 'final'],
  ['2026-12-10T14:00:00Z', 'pregame'], ['2026-12-10T17:00:00Z', 'live'],
  ['2026-12-10T20:30:00Z', 'final']]) {
  autoHour = null; now = Date.parse(iso); controller.update();
  assert.equal(elements['game-day-hud'].dataset.phase, phase, `Auto ${iso}`);
}
const preview = elements['game-day-preview']; preview.value = 'all'; elapsed = 100000; preview.click('change'); controller.update();
assert.equal(stadiumUpdates.at(-1)[0], 8);
assert.equal(elements['game-day-reset'].hidden, false);
elapsed += 60000; // 09:30 in the six-minute ALL loop
assert.equal(controller.tryInteract({ code: 'KeyE' }), false, 'E passes through away from Ani');
for (const [id, x, z] of [['pioneer', -192, 1758], ['golf', 425.2, 1829.4]]) {
  person = { position: { x, y: 0, z } };
  assert.equal(controller.tryInteract({ repeat: false }), false, 'quest checkpoint does not start the activity');
  const [sx, sz] = activities.GAME_DAY_ACTIVITY_LAYOUTS[id].stand;
  person.position = { x: x + sx + 2.5, y: 0, z: z + sz };
  assert.equal(controller.tryInteract({ repeat: false }), false, 'E stays outside the existing range');
  person.position = { x: x + sx + 2.3, y: 0, z: z + sz };
  controller.update();
  assert.equal(controller.tryInteract({ repeat: false }), true);
  person.position = { x: x + sx, y: 0, z: z + sz };
  assert.equal(controller.tryInteract({ repeat: true }), true);
  assert.match(elements['game-day-activity-status'].textContent, /0\/3 · 0\/9 points/, 'held E does not throw');
  for (const [throwIndex, wait] of [1620, 1508, 1937].entries()) {
    elapsed += wait;
    assert.equal(controller.tryInteract({ repeat: false }), true);
    if (throwIndex === 0) {
      controller.tryInteract({ repeat: false });
      assert.match(elements['game-day-activity-status'].textContent, /1\/3 · 3\/9 points/,
        'a second press cannot interrupt a throw');
    }
  }
  assert.match(elements['game-day-activity-status'].textContent, /3\/3 · 9\/9 points/);
  elapsed += 450; controller.update();
  const site = scene.children[0].children[id === 'pioneer' ? 0 : 1];
  const trail = site.children.find((item) => item.name === `GameDayTrail:${id}`);
  const projectile = site.children.find((item) => item.name === `GameDayProjectile:${id}`);
  assert.ok(trail.visible && trail.count > 2 && projectile.visible, `${id} shows its flight path`);
  assert.equal(trail.colors[0], activities.gameDayResultColor(3), `${id} perfect throw is green`);
  assert.equal(controller.tryInteract({ repeat: false }), true, `${id} replay starts`);
  assert.match(elements['game-day-activity-status'].textContent, /0\/3 · 0\/9 points/);
}
person = { position: { x: 1765, y: 0, z: 1584 } }; controller.update();
controller.tryInteract({ repeat: false }); // start grill
elapsed += 2500; controller.tryInteract({ repeat: false }); // perfect
elapsed += 4600; controller.update(); // burned automatically
elapsed += 2500; controller.tryInteract({ repeat: false }); // perfect
controller.update();
assert.match(elements['game-day-activity-status'].textContent, /3\/3 · 6\/9 points/);
const grillSite = scene.children[0].children[2];
const cooked = grillSite.children.filter((item) => item.geometry && item.material?.color?.hex === activities.gameDayResultColor(3));
assert.ok(cooked.length >= 1, 'perfectly cooked food turns green');
const cookedY = cooked.at(-1).position.y;
elapsed += 300; controller.update();
assert.ok(cooked.at(-1).position.y > cookedY, 'cooked result animates');
controller.tryInteract({ repeat: false }); // replay
assert.match(elements['game-day-activity-status'].textContent, /0\/3 · 0\/9 points/);
assert.equal(saved.has('michiganGameDay'), false, 'activities do not alter quest save');
person = null;
player.position = { x: -192, y: 10, z: 1758 }; controller.update();
assert.equal(saved.has('michiganGameDay'), false, 'vertical distance prevents false visits');
for (const [x, z] of [[-192, 1758], [425.2, 1829.4], [1785, 1588]]) {
  player.position = { x, y: 0, z }; controller.update();
}
assert.equal(saved.get('michiganGameDay').visited.length, 3);
person = { position: { x: -180, y: 0, z: 1470 } };
controller.update();
assert.equal(controller.tryInteract({ repeat: true }), true);
assert.equal(rewardCalls, 0, 'held E does not unlock');
assert.equal(controller.tryInteract({ repeat: false }), true);
assert.equal(rewardCalls, 1);
assert.equal(saved.get('michiganGameDay').unlocked, true);
assert.equal(game.isMichiganRewardLook(carLook), true);
saved.set('unrelatedProgress', { level: 4 });
elapsed = 460000; controller.update(); // wrap to 08:00; visits persist
assert.equal(saved.get('michiganGameDay').visited.length, 3);
assert.equal(saved.get('michiganGameDay').unlocked, true);
assert.equal(stadiumUpdates.at(-1)[0], 8);
controller.dispose();
assert.equal(scene.children.length, 0);
assert.equal(stadiumDisposes, 1);
assert.ok(disposedResources > 0);
for (const id of ['game-day-preview', 'game-day-reset', 'game-day-reset-yes', 'game-day-reset-cancel']) {
  assert.deepEqual(elements[id].handlers, {}, `${id} listener removed`);
}
scene = new Object3D(); controller = makeController();
assert.equal(elements['game-day-count'].textContent, '3/3', 'visits survive recreation');
assert.equal(saved.get('michiganGameDay').unlocked, true);
elements['game-day-reset'].click();
assert.equal(elements['game-day-reset-confirm'].hidden, false);
elements['game-day-reset-cancel'].click();
assert.equal(saved.get('michiganGameDay').visited.length, 3, 'cancel preserves visits');
elements['game-day-reset'].click(); elements['game-day-reset-yes'].click();
assert.deepEqual(saved.get('michiganGameDay').visited, []);
assert.equal(saved.get('michiganGameDay').unlocked, false);
assert.equal(resetCalls, 1);
assert.equal(carLook.hex, 0xffcb05, 'reward paint restored');
assert.deepEqual(saved.get('unrelatedProgress'), { level: 4 });
elapsed += 60000; controller.update(); // ALL 09:30; player still at Burns checkpoint
assert.deepEqual(saved.get('michiganGameDay').visited, [], 'reset blocks immediate revisit');
player.position = { x: 1800, y: 0, z: 1588 }; controller.update();
player.position = { x: 1785, y: 0, z: 1588 }; controller.update();
assert.deepEqual(saved.get('michiganGameDay').visited, ['burns'], 'leaving and returning counts');
carLook = { kind: 'sedan', hex: 0xabcdef, style: 2 };
elements['game-day-reset'].click(); elements['game-day-reset-yes'].click();
assert.equal(carLook.hex, 0xabcdef, 'reset preserves unrelated car');
preview.value = 'final'; preview.click('change'); controller.update();
assert.equal(stadiumUpdates.at(-1)[0], 16);
assert.equal(stadiumUpdates.at(-1)[2], true);
assert.equal(elements['game-day-reset'].hidden, true);
person = { position: { x: -192, y: 0, z: 1764 } };
assert.equal(controller.tryInteract({ repeat: false }), false, 'activities close outside tailgate hours');
person = null;
preview.value = 'auto'; preview.click('change');
now = Date.parse('2026-12-10T14:00:00Z'); player.position = { x: 0, y: 0, z: 0 };
controller.update();
assert.equal(elements['game-day-hud'].dataset.phase, 'pregame', 'Auto resumes Detroit clock after previews');
assert.equal(stadiumUpdates.at(-1)[2], false);
assert.equal(elements['game-day-reset'].hidden, true);
controller.dispose();
assert.equal(scene.children.length, 0);
assert.equal(stadiumDisposes, 2);
assert.equal(disposedPeople, 4, 'Ani and tailgate character pools cleaned up');
const canvasCalls = [];
const canvasDocument = { createElement: () => ({ getContext: () => ({
  fillRect() {}, strokeRect() {}, fillText: (...args) => canvasCalls.push(args)
}) }) };
const stadiumScene = new Object3D();
const realStadium = moduleBody('Web/js/michigan-game-day-stadium.js', ['createMichiganGameDayStadium'], {
  THREE, STADIUM: { cx: 0, cz: 0, pitch: { cx: 0, cz: 0, angle: 0 } }, N: 180,
  radiiAt: () => [40, 100], FIELD_Y: -15, WALL_TOP: -13.6, SEAT_TOP: 5,
  AISLE_IN: 1.6, CONCOURSE: 6.5, stadiumGround: () => 0,
  TIER: { name: 'phone' }, XBOX: false, document: canvasDocument,
  PersonCrowd, PERSON_STYLE, gameDayRig, disposeGameDayCrowd,
  mergeGeometries: () => new Disposable()
}).createMichiganGameDayStadium(stadiumScene);
assert.deepEqual(crowdDetails.slice(-3), [0, 1, 1], 'crowd uses far and near NPC detail; players use near detail');
assert.equal(realStadium.playerCount, 22);
assert.ok(realStadium.spectatorCount > 4000, 'compact tier still packs the stands');
const stadiumGroup = stadiumScene.children[0];
const [crowd, field, boards] = stadiumGroup.children;
realStadium.update(8, 0);
assert.equal(stadiumGroup.visible, false);
assert.equal(crowd.visible, false); assert.equal(field.visible, false); assert.equal(boards.visible, false);
realStadium.update(11, 1);
assert.ok(crowd.children[0].count > 0 && crowd.children[0].count < realStadium.spectatorCount);
assert.ok(Math.abs(crowd.children[1].count - realStadium.spectatorCount / 2) <= 1,
  'dense seating arrives gradually');
realStadium.update(12.5, 2);
assert.equal(crowd.children[1].count, realStadium.spectatorCount);
assert.equal(crowd.children[2].count, realStadium.spectatorCount);
assert.ok(crowd.children[3].count > 0, 'near detail visible close to stadium');
assert.equal(field.visible, true); assert.equal(boards.visible, true);
const drawnNearStadium = matrixCalls;
realStadium.update(12.5, 2.1, false, { x: 5000, z: 5000 });
assert.equal(stadiumGroup.visible, false, 'distant stadium NPCs are hidden');
assert.equal(matrixCalls, drawnNearStadium, 'distant stadium skips poses');
realStadium.update(12.5, 2.2, false, { x: 0, z: 0 });
assert.equal(stadiumGroup.visible, true);
realStadium.update(12.5, 2.25, false, { x: 500, z: 0 });
assert.equal(crowd.children[3].count, 0, 'near-detail fans are culled at distance');
assert.equal(crowd.children[1].count, realStadium.spectatorCount);
realStadium.update(12.5, 2.3, false, { x: 0, z: 0 });
const moved = matrixCalls, drawn = canvasCalls.length;
realStadium.update(12.5001, 2.31);
assert.equal(matrixCalls, moved, 'player matrices throttled between frames');
assert.equal(canvasCalls.length, drawn, 'unchanged board not redrawn');
realStadium.update(12.501, 2.36);
assert.ok(matrixCalls > moved, 'player matrices advance after throttle interval');
realStadium.update(15.55, 3);
assert.equal(field.visible, false);
realStadium.update(16, 4);
assert.equal(crowd.visible, false); assert.equal(field.visible, false);
realStadium.update(12.5, 5, true);
assert.equal(crowd.visible, false); assert.equal(field.visible, false, 'Final preview empties stadium');
const fixedSceneChildren = stadiumGroup.children.length;
const fixedResources = createdResources, fixedMeshes = createdMeshes;
for (let second = 0; second < 720; second++) {
  realStadium.update(stadium.allHourAtSeconds(second), second + 6);
  assert.equal(stadiumGroup.children.length, fixedSceneChildren);
}
assert.equal(createdResources, fixedResources, 'two ALL loops allocate no GPU resources');
assert.equal(createdMeshes, fixedMeshes, 'two ALL loops allocate no meshes');
assert.equal(crowd.visible, false); assert.equal(field.visible, false);
const resourcesBefore = disposedResources;
realStadium.dispose();
assert.equal(stadiumScene.children.length, 0);
assert.ok(disposedResources > resourcesBefore, 'stadium GPU resources disposed');
const fullScene = new Object3D();
const fullStadium = moduleBody('Web/js/michigan-game-day-stadium.js', ['createMichiganGameDayStadium'], {
  THREE, STADIUM: { cx: 0, cz: 0, pitch: { cx: 0, cz: 0, angle: 0 } }, N: 180,
  radiiAt: () => [40, 100], FIELD_Y: -15, WALL_TOP: -13.6, SEAT_TOP: 5,
  AISLE_IN: 1.6, CONCOURSE: 6.5, stadiumGround: () => 0,
  TIER: { name: 'full' }, XBOX: false, document: canvasDocument,
  PersonCrowd, PERSON_STYLE, gameDayRig, disposeGameDayCrowd,
  mergeGeometries: () => new Disposable()
}).createMichiganGameDayStadium(fullScene);
assert.ok(fullStadium.spectatorCount > 10000, 'full tier has packed seating');
fullStadium.update(12.5, 1);
assert.equal(fullScene.children[0].children[0].children[1].count, fullStadium.spectatorCount);
fullStadium.dispose();
assert.equal(fullScene.children.length, 0);
console.log('Game Day timing, DST, scoring, activities, crowd density, saves, resets and cleanup passed');
