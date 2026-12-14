// A quest system set up as main.js sets it up, around stand-ins for the rest of the game: the controller manager
// (the player on foot and their car), the maps, the camera, the sound and the traffic system's police switch.
// Each test gets a fresh page, save and log.
import * as THREE from 'three/webgpu';
import { QuestSystem, QUESTS } from '../../Web/js/quests.js';
import { PersonRig } from '../../Web/js/pedestrians.js';
import { saves, lines, rumbles } from '../../Web/lamp-game.js';
import { installWindow, resetDocument } from './dom.mjs';

// a sound card that makes nothing but counts what it was asked to make
export function fakeAudio() {
  const made = [];
  const node = (kind) => {
    const n = { kind, gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      Q: { value: 0 }, type: '', buffer: null, connect: (o) => o, start() {}, stop() {} };
    made.push(n);
    return n;
  };
  const context = {
    state: 'running', currentTime: 0, sampleRate: 8000,
    createOscillator: () => node('osc'), createGain: () => node('gain'), createBiquadFilter: () => node('filter'), createBufferSource: () => node('noise'),
    createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) })
  };
  return { system: { context, enabled: true, mix: node('mix') }, made, count: (kind) => made.filter((n) => n.kind === kind).length };
}

export function makeWorld({ at = { x: 0, z: 0 }, mode = 'person', stars = 0, saved = null } = {}) {
  installWindow();
  resetDocument();
  saves.clear();
  lines.length = 0;
  rumbles.length = 0;
  if (saved) saves.set('quests', JSON.stringify(saved));
  const ground = () => 0;
  const person = { type: 'person', position: new THREE.Vector3(at.x, 0, at.z), heading: 0, speed: 0, rig: new PersonRig({ seed: 1 }), sitting: false, fallen: null, onBus: false };
  const car = { type: 'car', position: new THREE.Vector3(at.x, 0, at.z), heading: 0, speed: 0, vx: 0, vz: 0 };
  const calls = { knockDown: [], takeCar: [], giveCar: [], police: [], press: 0 };
  const cm = {
    activeMode: mode,
    entities: { person, car },
    carLook: { kind: 'sports', hex: 0xffcb05, style: 0 },
    getActiveEntity() { return this.entities[this.activeMode]; },
    personFloor: () => 0,
    getGroundHeight: () => 0,
    knockDown(...a) { calls.knockDown.push(a); person.fallen = { getUp: -1 }; }
  };
  const map = { waypoint: null, questMark: null, questLine: null };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1280 / 800, 0.1, 5000);
  const audio = fakeAudio();
  const world = { stars, cm, map, scene, camera, audio, calls, notices: [], changes: 0 };
  const qs = new QuestSystem({
    scene, cm, mapSystem: map, camera: () => camera, audio: () => audio.system,
    notice: (t) => world.notices.push(t),
    onChange: () => { world.changes++; },
    keyGlyph: () => { const k = document.createElement('kbd'); k.textContent = 'F'; return k; },
    press: () => { calls.press++; qs.interact(); },
    takeCar: (look, x, z, heading) => {
      calls.takeCar.push({ look, x, z, heading });
      const was = { ...cm.carLook };
      cm.carLook = look;
      cm.activeMode = 'car';
      car.position.set(x, 0, z);
      car.heading = heading;
      return was;
    },
    giveCar: (look) => { calls.giveCar.push(look); cm.carLook = look; },
    policeHold: (on) => calls.police.push(on),
    wanted: () => world.stars
  });
  world.qs = qs;
  // the frame: the player's body posed where they are, the camera behind them, then the quests
  world.step = (dt = 1 / 60, n = 1) => {
    for (let i = 0; i < n; i++) {
      if (!person.fallen) person.rig.update(dt, person.position.x, person.position.z, person.heading, ground);
      const p = cm.getActiveEntity().position;
      camera.position.set(p.x - Math.sin(person.heading) * 5, 3, p.z - Math.cos(person.heading) * 5);
      camera.lookAt(p.x, 1.5, p.z);
      camera.updateMatrixWorld();
      qs.update(dt);
    }
  };
  // the player put somewhere, on foot or in their car
  world.moveTo = (x, z, heading) => {
    const e = cm.getActiveEntity();
    e.position.set(x, 0, z);
    if (heading !== undefined) { e.heading = heading; if (e === person) person.heading = heading; }
  };
  world.quest = (id) => qs.quests.find((q) => q.id === id);
  world.log = () => [...document.querySelectorAll('.quest-log-line')].map((l) => l.textContent);
  world.saved = () => JSON.parse(saves.get('quests') ?? 'null');
  return world;
}

export { QUESTS, saves, lines, rumbles };
