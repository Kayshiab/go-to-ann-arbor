import assert from 'node:assert/strict';
import test from 'node:test';
import { STATES, SHOW_DURATION, showState } from '../Web/js/fight-night-timeline.js';

test('every state includes its start and excludes its end', () => {
  let elapsed = 0;
  for (const [name, duration] of STATES) {
    assert.equal(showState(elapsed).name, name);
    assert.equal(showState(elapsed + duration - 1e-6).name, name);
    elapsed += duration;
  }
  assert.equal(elapsed, SHOW_DURATION);
  assert.deepEqual(showState(elapsed), { name: 'entranceA', t: 0, duration: 28, cycle: 1, key: '1:entranceA' });
});

test('large clock jumps land in the right state and repeated loops get new event keys', () => {
  let elapsed = 0;
  for (const [name, duration] of STATES) {
    const first = showState(elapsed + duration / 2);
    const later = showState(SHOW_DURATION * 100 + elapsed + duration / 2);
    assert.equal(later.name, name);
    assert.equal(later.t, first.t);
    assert.notEqual(later.key, first.key);
    elapsed += duration;
  }
});

test('negative startup time is clamped and fractional frames stay within a state', () => {
  assert.equal(showState(-1).key, '0:entranceA');
  for (let t = 0; t < SHOW_DURATION * 3; t += 1 / 47) {
    const state = showState(t);
    assert.ok(state.t >= 0 && state.t < state.duration);
  }
});
