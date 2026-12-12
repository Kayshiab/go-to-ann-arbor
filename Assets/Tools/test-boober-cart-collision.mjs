import test from 'node:test';
import assert from 'node:assert/strict';
import { booberObstacleGap } from '../../Web/js/boober-cart-collision.js';

function boxOverlapWithObstacle(obstacle) {
  return ({ x, z, yaw, halfWidth, halfLength }) => {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const dx = obstacle.x - x, dz = obstacle.z - z;
    const along = dx * fx + dz * fz;
    const across = dx * fz - dz * fx;
    return Math.abs(along) < halfLength + obstacle.halfLength
      && Math.abs(across) < halfWidth + obstacle.halfWidth;
  };
}

test('stops for a tree or parked car before the cart footprint reaches it', () => {
  const obstacles = [
    { name: 'tree', x: 0, z: 14, halfWidth: 0.3, halfLength: 0.3 },
    { name: 'parked car', x: 0, z: 24, halfWidth: 0.9, halfLength: 2 }
  ];
  for (const obstacle of obstacles) {
    const cartStartZ = -2.55;
    const expectedGap = obstacle.z - cartStartZ - obstacle.halfLength - 1.07 - 0.45;
    const gap = booberObstacleGap({
      x: 0, z: 0, yaw: 0, speed: 10,
      back: 2.55, halfWidth: 0.74, halfLength: 1.07,
      blocked: boxOverlapWithObstacle(obstacle)
    });
    assert.ok(Number.isFinite(gap), `${obstacle.name} should be detected`);
    assert.ok(gap > 0, `${obstacle.name} should be detected ahead of the cart`);
    assert.ok(Math.abs(gap - expectedGap) < 0.1, `${obstacle.name} should stop the Boober just before contact`);
  }

  const outsideLane = booberObstacleGap({
    x: 0, z: 0, yaw: 0, speed: 10,
    blocked: boxOverlapWithObstacle({ x: 2, z: 12, halfWidth: 0.2, halfLength: 0.2 })
  });
  assert.equal(outsideLane, Infinity, 'an obstacle clear of the cart lane should not stop the Boober');
});

test('glides along or away from a collider already touching the cart', () => {
  const curb = {};
  const tangent = booberObstacleGap({
    x: 0, z: 0, yaw: 0, speed: 3, back: 2.55,
    allowInitialContactGlide: true,
    blocked: () => [{ collider: curb, nx: 1, nz: 0, depth: 0.08 }]
  });
  assert.equal(tangent, Infinity, 'tangential movement along the curb should not deadlock the Boober');

  const separating = booberObstacleGap({
    x: 0, z: 0, yaw: 0, speed: 1, back: 2.55,
    escapeLateral: -1.2, escapeDistance: 4,
    allowInitialContactGlide: true,
    blocked: () => [{ collider: curb, nx: 1, nz: 0, depth: 0.08 }]
  });
  assert.equal(separating, Infinity, 'steering away from the initial contact should remain clear');
});

test('keeps braking when motion pushes into contact or reaches a new collider', () => {
  const frontWall = {};
  const intoWall = booberObstacleGap({
    x: 0, z: 0, yaw: 0, speed: 3, back: 2.55,
    allowInitialContactGlide: true,
    blocked: () => [{ collider: frontWall, nx: 0, nz: -1, depth: 0.02 }]
  });
  assert.ok(intoWall < 0, 'motion into an existing front contact should still brake to a stop');

  const curb = {}, bollard = {};
  const beforeBollard = booberObstacleGap({
    x: 0, z: 0, yaw: 0, speed: 8, back: 2.55, lookAhead: 20,
    allowInitialContactGlide: true,
    blocked: ({ z }) => [
      { collider: curb, nx: 1, nz: 0, depth: 0.04 },
      ...(z >= 5.45 ? [{ collider: bollard, nx: 0, nz: -1, depth: 0.04 }] : [])
    ]
  });
  assert.ok(Number.isFinite(beforeBollard) && beforeBollard > 0,
    'gliding along a curb must still stop before a new obstacle ahead');
});
