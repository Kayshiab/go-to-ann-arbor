// Stands in for Web/lamp-game.js (Lamp's runtime) in the quest tests: the same exports, but saves kept in memory,
// the log collected for the tests to read, and nothing hooked to a page, a controller or sound.
const bits = new Proxy({}, { get: (t, k) => (typeof k === 'string' ? 1 << (k.length % 16) : undefined) });
export const WIDTH = 1920;
export const BUTTON = bits, STICK = bits, TRIGGER = bits;
export const saves = new Map();
export const lines = [];
export const rumbles = [];
export function random() { return Math.random(); }
export function log(...parts) { lines.push(parts.map((p) => (typeof p === 'string' ? p : JSON.stringify(p))).join(' ')); }
export function save(name, value) { saves.set(name, JSON.stringify(value)); return true; }
export function load(name) { return saves.has(name) ? JSON.parse(saves.get(name)) : null; }
export async function asset() { return new ArrayBuffer(0); }
export function work(fn) { return fn; }
export async function texture() { return null; }
export async function model() { return null; }
export const sound = { load: async () => null, play() {}, stop() {} };
export function rumble(pad, low, high, seconds) { rumbles.push({ pad, low, high, seconds }); }
export function input() { return { kind: 'keyboard' }; }
export function onInput() {}
export function label(code) { return code.replace(/^Key/, ''); }
export function glyph() { return null; }
export function fixedStep(fn) { return fn; }
export const game = {};
export function hot() { return { keep: (name, make) => make(), accept() {}, dispose() {}, data: {} }; }
export function pendingRestore() { return null; }
