// Kerrytown Night Run's closed course (Web/js/night-run-course.js onCourseRoad, nearCourse) against the city's own road
// graph: which stretches of road are shut to traffic while a run is on, and which parked cars are taken away
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COURSE, onCourseRoad, nearCourse } from '../../Web/js/night-run-course.js';
import { GEO } from '../../Web/js/city-geodata.js';

// every piece of every link of the road graph near Kerrytown (links run node to node, split at the junctions, as the
// traffic network's edges are), with its street's name and length
const { nodes, links, names } = GEO.roadGraph;
const pieces = [];
for (const [a, b, name, , , , mid] of links) {
  const pts = [nodes[a * 2], nodes[a * 2 + 1], ...(mid || []), nodes[b * 2], nodes[b * 2 + 1]];
  for (let i = 2; i < pts.length; i += 2) {
    const [ax, az, bx, bz] = [pts[i - 2], pts[i - 1], pts[i], pts[i + 1]];
    if (Math.max(ax, bx) < 0 || Math.min(ax, bx) > 450 || Math.max(az, bz) < -820 || Math.min(az, bz) > -330) continue;
    pieces.push({ street: names[name], ax, az, bx, bz, len: Math.hypot(bx - ax, bz - az), shut: onCourseRoad(ax, az, bx, bz) });
  }
}
const COURSE_STREETS = ['E Kingsley St', 'N Fifth Ave', 'Catherine St', 'N Fourth Ave'];

test('only the lap\'s four streets are shut, and each of them along its whole leg', () => {
  const shut = pieces.filter((p) => p.shut);
  assert.ok(shut.length > 0);
  for (const p of shut) assert.ok(COURSE_STREETS.includes(p.street), `${p.street} ${p.ax},${p.az} → ${p.bx},${p.bz} shut`);
  // how much of each street is shut: about its leg of the lap, each way of a two-way one
  const len = (street) => shut.filter((p) => p.street === street).reduce((s, p) => s + p.len, 0);
  const legs = { 'E Kingsley St': 95, 'N Fifth Ave': 170, 'Catherine St': 95, 'N Fourth Ave': 170 };
  for (const [street, leg] of Object.entries(legs)) assert.ok(len(street) >= leg * 0.8, `${street}: ${len(street).toFixed(0)} m shut of a ${leg} m leg`);
});

test('the streets crossing or meeting the lap stay open (Detroit, Division, Main, Beakes; Kingsley past Fifth)', () => {
  for (const street of ['Detroit St', 'N Division St', 'N Main St', 'Beakes St', 'E Ann St', 'Lawrence St'])
    assert.ok(!pieces.some((p) => p.street === street && p.shut), `${street} shut`);
  // Kingsley east of Fifth and Fifth north of Kingsley are off the lap
  assert.ok(!pieces.some((p) => p.shut && Math.min(p.ax, p.bx) > 215 && p.street === 'E Kingsley St'));
  assert.ok(!pieces.some((p) => p.shut && Math.min(p.az, p.bz) < -590 && p.street === 'N Fifth Ave'));
});

test('parked cars along the lap\'s curbs are cleared; the market, Kerrytown\'s buildings and the next streets aren\'t', () => {
  assert.ok(nearCourse(COURSE.grid.x, COURSE.grid.z));
  // the curbs: Fifth's parking lanes either side of its split, Fourth's and Kingsley's
  for (const [x, z] of [[197.5, -505], [216, -520], [98, -480], [112, -490], [160, -571], [160, -585], [150, -388]]) assert.ok(nearCourse(x, z), `${x},${z}`);
  for (const [x, z] of [[167, -435], [175, -556], [149, -482], [300, -572], [209, -640], [60, -400]]) assert.ok(!nearCourse(x, z), `${x},${z}`);
});
