import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source = await readFile(new URL('../Web/js/landmark-tour.js', import.meta.url), 'utf8');
const { createLandmarkTour } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
function setup(saved) {
  const nodes = Object.fromEntries(['status', 'start', 'cancel', 'route'].map(k => [k, {}]));
  const map = { waypoint: null }, tracker = {}, saves = [];
  const destinations = { kerrytown: { x: 0, z: 0 }, burton: { x: 1000, z: 0 }, stadium: { x: 2000, z: 0 } };
  const tour = createLandmarkTour({ saved, save: s => saves.push(s), destinations, groundHeight: () => 100,
    map, notify() {}, panel: { querySelector: s => nodes[s.match(/tour-(\w+)/)[1]] }, tracker });
  return { tour, nodes, map, tracker, saves };
}
test('arrival boundaries, ordered stops, persistence, completion and replay', () => {
  let s = setup();
  s.nodes.start.onclick();
  for (const p of [{ x: 40.01, y: 100, z: 0 }, { x: 0, y: 120.01, z: 0 }, { x: 0, y: 79.99, z: 0 }, { x: 2000, y: 100, z: 0 }]) s.tour.update(p);
  assert.equal(s.saves.at(-1).completed, 0);
  s.tour.update({ x: 40, y: 120, z: 0 });
  assert.equal(s.saves.at(-1).completed, 1);
  s.tour.update({ x: 0, y: 100, z: 0 });
  assert.equal(s.saves.at(-1).completed, 1);
  s = setup(s.saves.at(-1));
  assert.equal(s.map.waypoint.name, 'Burton Memorial Tower');
  s.tour.update({ x: 1000, y: 80, z: 0 });
  s.tour.update({ x: 2000, y: 100, z: 0 });
  assert.equal(s.saves.at(-1).completed, 3);
  s = setup(s.saves.at(-1));
  assert.equal(s.nodes.start.textContent, 'Replay tour');
  assert.equal(s.tracker.hidden, true);
  s.nodes.start.onclick();
  assert.equal(s.saves.at(-1).completed, 0);
});
test('teleport clearing the route still routes the next stop', () => {
  const s = setup({ version: 1, completed: 0 });
  s.map.waypoint = null;
  s.tour.update({ x: 0, y: 100, z: 0 });
  assert.equal(s.map.waypoint.name, 'Burton Memorial Tower');
});
test('custom waypoints survive advance/cancel; explicit route button restores tour', () => {
  const s = setup({ version: 1, completed: 0 });
  const custom = { x: 55, z: 55 };
  s.map.waypoint = custom;
  s.tour.update({ x: 0, y: 100, z: 0 });
  assert.equal(s.map.waypoint, custom);
  s.nodes.route.onclick();
  assert.equal(s.map.waypoint.name, 'Burton Memorial Tower');
  s.map.waypoint = custom;
  s.nodes.cancel.onclick();
  assert.equal(s.map.waypoint, custom);
  assert.equal(s.saves.at(-1), null);
  s.nodes.start.onclick();
  s.tour.reset();
  assert.equal(s.map.waypoint, null);
  assert.equal(s.tracker.hidden, true);
  assert.equal(s.saves.at(-1), null);
});
test('invalid saved progress is discarded', () => {
  for (const saved of [{version: 2, completed: 1}, {version: 1, completed: -1}, {version: 1, completed: 4}, {version: 1, completed: 1.5}, {version: 1, completed: '1'}]) {
    const s = setup(saved);
    assert.equal(s.saves.at(-1), null);
    assert.equal(s.map.waypoint, null);
    assert.equal(s.nodes.start.textContent, 'Start tour');
  }
});
