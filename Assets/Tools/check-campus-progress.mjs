import assert from 'node:assert/strict';
import { createProgress, inTrainingRange } from '../../Web/js/campus-progress.js';
const unavailable = {
  getItem() { throw Error('unavailable'); },
  setItem() { throw Error('unavailable'); }
};
const skills = createProgress(unavailable);
const balances = () => ['fitness', 'academics', 'social'].map(id => skills.points(id));
assert.deepEqual(balances(), [0, 0, 0]);
assert.ok(skills.complete('fitness-1'));
assert.equal(skills.complete('fitness-1'), false);
assert.deepEqual(balances(), [1, 0, 0]);
assert.ok(skills.buy('strength'));
assert.equal(skills.buy('speed'), false);
assert.deepEqual(balances(), [0, 0, 0]);
const stop = { x: 0, z: 0 };
for (const [x, y, mode, grounded, expected] of [
  [4.9, 1.9, 'person', true, true], [5.1, 1.9, 'person', true, false],
  [4.9, 2.1, 'person', true, false], [4.9, 1.9, 'car', true, false],
  [4.9, 1.9, 'person', false, false]
]) {
  assert.equal(inTrainingRange(mode, { position: { x, y, z: 0 }, grounded }, stop, 0), expected);
}
console.log('PASS · session-only progress, balances, repeat completion, insufficient points, five eligibility fixtures');
