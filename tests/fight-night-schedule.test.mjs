import assert from 'node:assert/strict';
import test from 'node:test';
import { eventPhase, eventWords, clockWords } from '../Web/js/fight-night-schedule.js';

const H = 3600;

test('a winter day: closed, doors at sunset, main event at 9 PM, closed at 1 AM', () => {
  const sunset = 17 * H + 3 * 60; // 5:03 PM
  assert.equal(eventPhase(12 * H, sunset).phase, 'closed');
  assert.equal(eventPhase(17 * H, sunset).phase, 'closed');
  assert.equal(eventPhase(17 * H + 3 * 60, sunset).phase, 'doors');
  assert.equal(eventPhase(20 * H + 59 * 60, sunset).phase, 'doors');
  assert.equal(eventPhase(21 * H, sunset).phase, 'main');
  assert.equal(eventPhase(23 * H, sunset).phase, 'main'); // the Night button's hour
  assert.equal(eventPhase(0.5 * H, sunset).phase, 'main');
  assert.equal(eventPhase(1 * H, sunset).phase, 'closed');
});

test('a summer sunset after 9 PM still opens the doors by 8:30 PM', () => {
  const sunset = 21 * H + 14 * 60;
  assert.equal(eventPhase(20.4 * H, sunset).phase, 'closed');
  assert.equal(eventPhase(20.5 * H, sunset).phase, 'doors');
  assert.equal(eventPhase(21 * H, sunset).phase, 'main');
});

test('a missing sunset falls back to 6 PM', () => {
  assert.equal(eventPhase(18 * H, undefined).phase, 'doors');
  assert.equal(eventPhase(17.9 * H, NaN).phase, 'closed');
});

test('the words name the doors time and the main event', () => {
  assert.equal(clockWords(17 * H + 3 * 60), '5:03 PM');
  assert.equal(clockWords(0), '12:00 AM');
  assert.equal(clockWords(12 * H), '12:00 PM');
  assert.match(eventWords(eventPhase(12 * H, 17 * H + 3 * 60)), /doors 5:03 PM, main event 9:00 PM/);
  assert.match(eventWords(eventPhase(19 * H, 17 * H)), /doors are open/);
  assert.match(eventWords(eventPhase(22 * H, 17 * H)), /main event is on/);
});
