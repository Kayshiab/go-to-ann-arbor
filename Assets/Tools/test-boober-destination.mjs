import test from 'node:test';
import assert from 'node:assert/strict';
import { isBooberDestinationInsideDowntown } from '../../Web/js/boober-destination.js';

const districtAt = (x, z) => x >= -100 && x <= 100 && z >= -100 && z <= 100 ? 'downtown' : 'old-west-side';

test('accepts finite destinations inside Downtown only', () => {
  assert.equal(isBooberDestinationInsideDowntown({ x: 20, z: -10 }, districtAt), true);
  assert.equal(isBooberDestinationInsideDowntown({ x: -200, z: 10 }, districtAt), false);
  assert.equal(isBooberDestinationInsideDowntown({ x: Number.NaN, z: 10 }, districtAt), false);
  assert.equal(isBooberDestinationInsideDowntown(null, districtAt), false);
});
