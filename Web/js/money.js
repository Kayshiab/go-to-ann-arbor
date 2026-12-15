import * as THREE from 'three/webgpu';
import { save, load, log } from '../lamp-game.js';

// Lamp: the player's cash (DESIGN.md): the wallet, kept between plays, shown over the minimap. Whatever earns it
// (rob-pedestrian.js, rob-store.js, jobs.js) pays in through here: `pay` at once, or `receive`, the bills flying from
// where they came from into the player's hand and paid as they land, a "+$" rising over them. Cited by the police,
// half of it is the fine (`busted`).

const usd = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const BILL_GEO = new THREE.BoxGeometry(0.16, 0.004, 0.07);
const BILL_MAT = new THREE.MeshStandardNodeMaterial({ color: 0x77b866, roughness: 0.8 });

function createMoney({ scene, cm, camera }) {
  let wallet = Math.max(0, Number(load('wallet')) || 0);
  // (the scene outlives the game's code run again: the last run's bills go)
  for (const old of scene.children.filter((c) => c.name === 'CashBill')) scene.remove(old);
  document.getElementById('wallet')?.remove();

  let el = null, shown = -1;
  function hud() {
    if (el && !el.isConnected) { el = null; shown = -1; }
    if (!el) {
      el = document.createElement('div');
      el.id = 'wallet';
      el.setAttribute('aria-label', 'Cash');
      const corner = document.querySelector('.hud-bottom-left');
      if (corner) corner.prepend(el); else document.body.appendChild(el);
    }
    if (shown === wallet) return;
    el.classList.remove('gain', 'loss');
    void el.offsetWidth;
    if (shown >= 0) el.classList.add(wallet > shown ? 'gain' : 'loss');
    shown = wallet;
    el.textContent = usd(wallet);
  }

  function pay(n, why) {
    n = Math.round(n);
    if (!n) return;
    wallet = Math.max(0, wallet + n);
    save('wallet', wallet);
    log(`[money] ${n > 0 ? '+' : ''}${n} (${why}) → ${wallet}`);
  }

  // "+$23" rising from a point in the world
  const _v = new THREE.Vector3();
  function pop(n, at) {
    const cam = camera();
    if (!cam) return;
    _v.set(at.x, at.y + 0.5, at.z).project(cam);
    if (_v.z > 1) return;
    const d = document.createElement('div');
    d.className = 'cash-pop';
    d.textContent = `+${usd(n)}`;
    d.style.left = `${(_v.x + 1) / 2 * innerWidth}px`;
    d.style.top = `${(1 - _v.y) / 2 * innerHeight}px`;
    document.body.appendChild(d);
    d.addEventListener('animationend', () => d.remove());
  }

  // bills in the air: from where they came from to the player's right hand, on an arc, turning over
  const bills = [];
  const hand = new THREE.Vector3();
  function receive(n, from, why, count = 3) {
    n = Math.round(n);
    if (n <= 0) return;
    const p = cm.entities.person;
    const dist = Math.hypot(from.x - p.position.x, from.z - p.position.z);
    const dur = 0.45 + Math.min(1.2, dist / 25);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(BILL_GEO, BILL_MAT);
      m.name = 'CashBill';
      m.frustumCulled = false;
      scene.add(m);
      bills.push({ m, from: new THREE.Vector3(from.x, from.y, from.z), t: -i * 0.09, dur,
        spin: (Math.random() - 0.5) * 18, last: i === count - 1, n, why });
    }
  }

  function update(dt) {
    if (bills.length) cm.entities.person.rig.handAt(1, hand);
    for (let i = bills.length - 1; i >= 0; i--) {
      const b = bills[i];
      b.t += dt;
      const u = Math.max(0, Math.min(1, b.t / b.dur));
      b.m.visible = b.t >= 0;
      b.m.position.lerpVectors(b.from, hand, u);
      b.m.position.y += Math.sin(Math.PI * u) * (0.4 + b.from.distanceTo(hand) * 0.08);
      b.m.rotation.set(b.spin * u * 0.4, b.spin * u, b.spin * u * 0.25);
      b.m.updateMatrixWorld(true);
      if (u < 1) continue;
      scene.remove(b.m);
      bills.splice(i, 1);
      if (b.last) { pay(b.n, b.why); pop(b.n, hand); }
    }
    hud();
  }

  // cited by the police: half the wallet is the fine (returns what was taken)
  function busted() {
    const fine = Math.floor(wallet / 2);
    if (fine > 0) pay(-fine, 'fine');
    return fine;
  }

  return { pay, receive, busted, update, usd, get wallet() { return wallet; } };
}

export { createMoney };
