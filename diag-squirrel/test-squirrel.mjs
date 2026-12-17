// Functional test for Diag Squirrel (Web/js/acorn-play.js and its hooks in controllers.js, cameras.js, crowd-props.js,
// main.js). It opens the app in headless Chrome with ?squirreltest, which puts the game on window.__diagSquirrel, waits
// for the city to load, then plays: becomes the squirrel, runs, hits the walls, picks up acorns, lets one expire,
// climbs a tree and jumps off, gets chased and caught by a dog, and turns back into a person. It checks the
// game's state at each step (not how it looks) and prints PASS / FAIL for each.
//
//   cd Web && python3 -m http.server 8000      (in another terminal, or any static server)
//   node diag-squirrel/test-squirrel.mjs [http://localhost:8000/]
//
// Needs Google Chrome (CHROME=/path/to/chrome to use another). Loading the city headless takes a few minutes.
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const URL_ = (process.argv[2] || 'http://localhost:8000/') + '?squirreltest';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9300 + Math.floor(Math.random() * 500);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'squirrel-test-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--window-size=1280,800', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const errors = [];
function done(code) { try { chrome.kill(); } catch {} setTimeout(() => { try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {} process.exit(code); }, 500); }

let ws, nextId = 0;
const pending = new Map();
async function connect() {
  for (let i = 0; i < 100; i++) {
    try { const t = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((x) => x.type === 'page'); if (t) return t.webSocketDebuggerUrl; } catch {}
    await sleep(200);
  }
  throw new Error('Chrome did not start');
}
const send = (method, params = {}) => new Promise((res) => { const id = ++nextId; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
async function page(expr) {
  const r = await send('Runtime.evaluate', { expression: `(async () => { const G = window.__diagSquirrel, A = G && G.acorns, cm = G && G.cm, p = cm && cm.entities.person; ${expr} })()`, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
  return r.result?.result?.value;
}
async function hold(code, key, ms) {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) });
  await sleep(ms);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) });
}
const press = (code, key) => hold(code, key, 120);
function check(name, ok, detail = '') { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); }

ws = new WebSocket(await connect());
await new Promise((r) => { ws.onopen = r; });
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
  if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  if (d.method === 'Runtime.consoleAPICalled') {
    const line = d.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
    if (/Error:/.test(line)) errors.push(line);
  }
};
await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url: URL_ });

console.log(`Loading ${URL_} (this takes a while headless)...`);
let ready = false;
for (let i = 0; i < 600 && !ready; i++) {
  await sleep(1000);
  try { ready = await page(`return !!G && document.getElementById('loading-overlay')?.classList.contains('hidden');`); } catch {}
  if (i % 30 === 29) console.log(`  ...${i + 1} s`);
}
if (!ready) { console.log('FAIL  the app never finished loading'); done(1); }
await sleep(3000);

try {
  // 1. Squirrel on the mode bar
  const s1 = await page(`
    G.travelBy('squirrel');
    await new Promise((r) => setTimeout(r, 1500));
    return { active: A.active, mode: cm.activeMode, squirrel: p.squirrel, bounds: p.bounds, cap: p.speedCap, scale: p.speedScale,
      button: document.getElementById('mode-squirrel').classList.contains('active'), x: p.position.x, z: p.position.z,
      ground: A.slots.filter((s) => s && !s.inTree && s.regrow == null).length, inTree: A.slots.filter((s) => s && s.inTree).length,
      trees: A.trees.length, drawn: !!A.squirrel?.root.parent, chaseTarget: !!A.chaseTarget };`);
  check('Squirrel button makes you a squirrel on foot', s1.active && s1.mode === 'person' && s1.squirrel);
  check('Squirrel button is highlighted', s1.button);
  check('Set down at the middle of the Diag', Math.hypot(s1.x - 839.5, s1.z - 297.5) < 6, `${s1.x.toFixed(1)}, ${s1.z.toFixed(1)}`);
  check('Walls set to the four streets', s1.bounds && s1.bounds.minX === 631 && s1.bounds.maxX === 1126 && s1.bounds.minZ === 124 && s1.bounds.maxZ === 512);
  check('Speed capped at 6 m/s (13 mph)', s1.cap === 6 && s1.scale === 0.6);
  check('Trees found in the area', s1.trees > 0, `${s1.trees} trees`);
  check('24 ground acorns and tree acorns out', s1.ground === 24 && s1.inTree > 0, `${s1.ground} ground, ${s1.inTree} in trees`);
  check('Squirrel model in the scene', s1.drawn);
  const s1s = await page(`return A.squirrel.root.scale.x;`);
  check('Drawn in proportion, a little over life size', Math.abs(s1s - 0.45) < 1e-6, `scale ${s1s}`);
  const s1l = await page(`await new Promise((r) => setTimeout(r, 500)); return document.getElementById('hud-active-mode')?.dataset.label || document.getElementById('hud-active-mode')?.textContent || '';`);
  check('The speed panel says Squirrel', /squirrel/i.test(s1l), s1l.trim().slice(0, 40));

  // 2. Running: faster than nothing, never past the cap
  await page(`window.__maxSpeed = 0; window.__sp = setInterval(() => { window.__maxSpeed = Math.max(window.__maxSpeed, Math.abs(p.speed)); }, 50); window.__from = { x: p.position.x, z: p.position.z };`);
  await hold('KeyW', 'w', 3000);
  const s2 = await page(`clearInterval(window.__sp); return { max: window.__maxSpeed, moved: Math.hypot(p.position.x - window.__from.x, p.position.z - window.__from.z) };`);
  check('Running moves the squirrel', s2.moved > 3, `${s2.moved.toFixed(1)} m in 3 s`);
  check('Running pace about 11 mph, at or under the cap', s2.max <= 6.05 && s2.max > 4.5, `top ${s2.max.toFixed(2)} m/s`);

  // 3. The west wall (S State St): run at it, stay inside
  await page(`cm.teleportActiveTo(633, 300, -Math.PI / 2, null); await new Promise((r) => setTimeout(r, 500));`);
  await hold('KeyW', 'w', 2000);
  const s3 = await page(`return { x: p.position.x, active: A.active };`);
  check('Invisible wall at S State St holds', s3.x >= 631 - 0.01 && s3.active, `x ${s3.x.toFixed(2)}`);
  // and the south one (S University)
  await page(`cm.teleportActiveTo(880, 510, 0, null); await new Promise((r) => setTimeout(r, 500));`);
  await hold('KeyW', 'w', 2000);
  const s3b = await page(`return { z: p.position.z, active: A.active };`);
  check('Invisible wall at S University holds', s3b.z <= 512 + 0.01 && s3b.active, `z ${s3b.z.toFixed(2)}`);

  // 4. Picking up a ground acorn
  const s4 = await page(`
    const before = A.count;
    const i = A.slots.findIndex((s) => s && !s.inTree && s.regrow == null && s.y <= s.floor + 0.01);
    const s = A.slots[i];
    cm.teleportActiveTo(s.x, s.z, 0, null);
    await new Promise((r) => setTimeout(r, 800));
    return { before, after: A.count };`);
  check('Walking onto a ground acorn picks it up', s4.after > s4.before, `${s4.before} → ${s4.after}`);

  // 5. A ground acorn left too long: gone, and another drops somewhere else
  const s5 = await page(`
    const i = A.slots.findIndex((s) => s && !s.inTree && s.regrow == null);
    const was = { x: A.slots[i].x, z: A.slots[i].z };
    A.slots[i].life = 0.05;
    await new Promise((r) => setTimeout(r, 600));
    const now = A.slots[i];
    return { moved: Math.hypot(now.x - was.x, now.z - was.z), life: now.life, ground: A.slots.filter((s) => s && !s.inTree && s.regrow == null).length };`);
  check('An expired acorn vanishes and a new one drops elsewhere', s5.moved > 1 && s5.life > 20, `moved ${s5.moved.toFixed(1)} m`);
  check('Still 24 ground acorns', s5.ground === 24);

  // 6. Climbing: up against a trunk, F, up, jump off
  const s6 = await page(`
    // a tree with room around it: the squirrel set down just off its trunk on its east side, facing west at it
    for (const t of A.trees) {
      cm.teleportActiveTo(t.x + t.r + 0.45, t.z, -Math.PI / 2, null);
      await new Promise((r) => setTimeout(r, 300));
      if (A.fWord() === 'Climb') return { ok: true, word: A.fWord(), floor: A.floor(p.position.x, p.position.z) };
    }
    return { ok: false };`);
  check('"Climb" offered next to a trunk', s6.ok && s6.word === 'Climb');
  if (s6.ok) {
    await press('KeyF', 'f');
    await sleep(300);
    const c1 = await page(`return { climbing: !!p.climbing, word: A.fWord(), povZ: p.pov?.z,
      hints: [...document.querySelectorAll('#hud-controls-hint .hint-label')].map((e) => e.textContent) };`);
    check('Up a trunk, the hints are the climbing ones', c1.hints.includes('Climb up · down') && c1.hints.includes('Round the trunk') && c1.hints.includes('Jump off'), c1.hints.join(', '));
    check('F climbs the tree', c1.climbing && c1.word === 'Jump off');
    check('First-Person eye is out of the trunk while climbing', c1.povZ <= -0.5, `pov z ${c1.povZ}`);
    // → goes round the trunk to the right as the camera behind sees it, and ← to the left
    // (the camera's own right, from its matrix: what's right on the screen)
    const at = `const e = G.camera.matrixWorld.elements; return { x: p.position.x, z: p.position.z, rx: e[0], rz: e[2] };`;
    const r0 = await page(at);
    await hold('KeyD', 'd', 400);
    const r1 = await page(at);
    await hold('KeyA', 'a', 400);
    const r2 = await page(at);
    const toRight = (a, b) => ((b.x - a.x) * a.rx + (b.z - a.z) * a.rz) / (Math.hypot(a.rx, a.rz) || 1);
    check('Up a trunk, → goes round to the right and ← to the left', toRight(r0, r1) > 0.05 && toRight(r1, r2) < -0.05,
      `→ ${toRight(r0, r1).toFixed(2)} m, ← ${toRight(r1, r2).toFixed(2)} m`);
    await hold('KeyW', 'w', 1500);
    const c2 = await page(`return { y: p.position.y, top: p.climbing?.top, climbing: !!p.climbing };`);
    check('Forward climbs up the trunk', c2.climbing && c2.y - s6.floor > 1.5, `${(c2.y - s6.floor).toFixed(2)} m up`);
    check('Not above the climb top', c2.y <= c2.top + 0.01);
    await hold('KeyW', 'w', 6000);
    const c3 = await page(`return { y: p.position.y, top: p.climbing?.top };`);
    check('Stops at the top', Math.abs(c3.y - c3.top) < 0.05, `${c3.y.toFixed(2)} vs top ${c3.top?.toFixed(2)}`);
    await sleep(1500);
    const c3b = await page(`return { sit: A.sit, perch: A.perch };`);
    check('At the top it perches, sitting up', c3b.sit > 0.9 && c3b.perch > 0.9, `sit ${c3b.sit?.toFixed(2)}, perch ${c3b.perch?.toFixed(2)}`);
    await press('Space', ' ');
    await sleep(2500);
    const c4 = await page(`return { climbing: !!p.climbing, y: p.position.y, floor: A.floor(p.position.x, p.position.z), povZ: p.pov?.z };`);
    check('Space jumps off the tree', !c4.climbing);
    check('Lands back on the ground', Math.abs(c4.y - c4.floor) < 0.4, `${(c4.y - c4.floor).toFixed(2)} m over it`);
    const c5 = await page(`return { sit: A.sit, perch: A.perch, speed: Math.abs(p.speed || 0) };`);
    check('Stopped on the ground it sits up', c5.sit > 0.9 && c5.perch === 0, `sit ${c5.sit?.toFixed(2)}, speed ${c5.speed.toFixed(2)}`);
    check('First-Person eye back to normal off the tree', c4.povZ > -0.5, `pov z ${c4.povZ}`);
  }

  // 7. No goal: an acorn is just one more, no win, no score kept
  const s7 = await page(`
    A.setStash(0); A.count = 9;
    // (a teleport onto a spot that's blocked, or with a parked vehicle in the camera's way, lands 4 m off: try another)
    let at = null;
    for (const s of A.slots.filter((s) => s && !s.inTree && s.regrow == null && s.y <= s.floor + 0.01)) {
      at = { x: s.x, z: s.z };
      cm.teleportActiveTo(at.x, at.z, 0, null);
      for (let k = 0; k < 15 && A.count < 10; k++) await new Promise((r) => setTimeout(r, 200));
      if (A.count >= 10 || Math.hypot(p.position.x - at.x, p.position.z - at.z) < 1) break;
    }
    return { off: Math.hypot(p.position.x - at.x, p.position.z - at.z), count: A.count, win: typeof A.win, lap: A.lap, best: A.best, active: A.active };`);
  check('No goal: the 10th acorn is just another', s7.count === 10 && s7.win === 'undefined' && s7.lap === undefined && s7.best === undefined, `count ${s7.count}, ${s7.off.toFixed(2)} m from the acorn`);
  check('Still a squirrel after it', s7.active);

  // 8. Dogs: one chases a running squirrel and catches it; one waits under a tree (the dog logic, stepped directly)
  const s8 = await page(`
    const m = await import('/js/crowd-props.js');
    const real = m.dogChase.target, realCatch = m.dogChase.onCatch;
    let caught = 0;
    // (up: the squirrel runs by, the dog sets off, then it's up a tree a third of a second later)
    const run = (up) => {
      const dogs = m.createDogs(1), d = dogs.take(0.5);
      const target = m.dogChase.target = { x: 0, z: 0, speed: 4.9, up: false };
      m.dogChase.onCatch = () => caught++;
      let closest = Infinity, chased = false;
      for (let f = 0; f < 240; f++) {
        if (up && f === 20) target.up = true;
        dogs.begin(); dogs.step(d, 1 / 60, 5, 0, 0, 1, () => 0, false, null); dogs.end();
        if (d.chase > 0) chased = true;
        closest = Math.min(closest, Math.hypot(d.x, d.z));
      }
      return { chased, closest };
    };
    const ground = run(false), caughtOnGround = caught;
    const tree = run(true);
    m.dogChase.target = real; m.dogChase.onCatch = realCatch;
    return { ground, caughtOnGround, tree, caughtUpTree: caught - caughtOnGround };`);
  check('A dog near a running squirrel chases it', s8.ground.chased);
  check('The dog catches a squirrel on the ground', s8.caughtOnGround === 1);
  check('Up a tree, the dog waits at the foot and does not catch it', s8.tree.chased && s8.caughtUpTree === 0 && s8.tree.closest > 1, `closest ${s8.tree.closest.toFixed(2)} m`);
  const s8b = await page(`A.setStash(0); A.caughtCool = 0; A.caught(); return { stash: A.stash, active: A.active };`);
  check('Caught by a dog with empty cheeks is just a fright', s8b.stash === 0 && s8b.active);

  // 8c. The inventory: cheeks, full cheeks, eating, burying, digging, spilling
  const k1 = await page(`
    A.setStash(0);
    const before = A.stash;
    let at = null;
    for (const s of A.slots.filter((s) => s && !s.inTree && s.regrow == null && s.y <= s.floor + 0.01)) {
      at = { x: s.x, z: s.z };
      cm.teleportActiveTo(at.x, at.z, 0, null);
      for (let k = 0; k < 15 && A.stash === before; k++) await new Promise((r) => setTimeout(r, 200));
      if (A.stash !== before || Math.hypot(p.position.x - at.x, p.position.z - at.z) < 1) break;
    }
    return { off: Math.hypot(p.position.x - at.x, p.position.z - at.z), before, after: A.stash, saved: JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.endsWith('acornStash')) || 'null')) };`);
  check('A picked-up acorn goes into your cheeks', k1.after === k1.before + 1, `${k1.before} → ${k1.after}, ${k1.off.toFixed(2)} m from the acorn`);
  const k2 = await page(`
    A.setStash(5);
    const count = A.count, i = A.slots.findIndex((s) => s && !s.inTree && s.regrow == null && s.y <= s.floor + 0.01);
    const at = { x: A.slots[i].x, z: A.slots[i].z };
    cm.teleportActiveTo(at.x, at.z, 0, null);
    await new Promise((r) => setTimeout(r, 800));
    return { count: A.count === count, stash: A.stash, still: !!A.slots[i] && Math.hypot(A.slots[i].x - at.x, A.slots[i].z - at.z) < 0.01 };`);
  check('With full cheeks (5) you can\u2019t pick up more', k2.count && k2.stash === 5 && k2.still);
  // eat: one fewer, and faster for a while (still under the squirrel's cap)
  await page(`cm.teleportActiveTo(860, 300, 0, null); await new Promise((r) => setTimeout(r, 500));`);
  await press('KeyY', 'y');
  await sleep(200);
  const k3 = await page(`return { stash: A.stash, boost: p.boost, scale: p.boostScale };`);
  check('Y eats an acorn for a speed boost', k3.stash === 4 && k3.boost > 4 && k3.scale > 1, `${k3.stash} left, ${k3.boost?.toFixed(1)} s`);
  await page(`window.__maxSpeed = 0; window.__sp = setInterval(() => { window.__maxSpeed = Math.max(window.__maxSpeed, Math.abs(p.speed)); }, 50);`);
  await hold('KeyW', 'w', 2500);
  const k4 = await page(`clearInterval(window.__sp); return { max: window.__maxSpeed };`);
  check('Boosted squirrel runs faster but still at or under 6 m/s', k4.max > 5.2 && k4.max <= 6.05, `top ${k4.max.toFixed(2)} m/s`);
  // bury, then dig it back up
  // (onto grass with no mound: acorns are only buried in the grass)
  await page(`
    window.__toGrass = async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      for (let k = 0; k < 400; k++) {
        const x = 700 + Math.random() * 350, z = 180 + Math.random() * 280, g = A.grassAt(x, z);
        if (g === null) { await wait(200); continue; }
        if (!g || A.moundNear(x, z) >= 0) continue;
        cm.teleportActiveTo(x, z, 0, null); await wait(500);
        if (A.grassAt(p.position.x, p.position.z) === true && A.moundNear(p.position.x, p.position.z) < 0) return true;
      }
      return false;
    };`);
  // on the paving at the M: no burying there
  const k5w = await page(`
    cm.teleportActiveTo(839.5, 297.5, 0, null);
    for (let k = 0; k < 20 && A.grassAt(p.position.x, p.position.z) === null; k++) await new Promise((r) => setTimeout(r, 200));
    await new Promise((r) => setTimeout(r, 400));
    const grass = A.grassAt(p.position.x, p.position.z), word = A.hintFor('bury'), before = A.buried.length, stash = A.stash;
    A.buryOrDig();
    return { grass, word, same: A.buried.length === before && A.stash === stash };`);
  check('On the walk at the M it isn\u2019t grass, and no burying there', k5w.grass === false && k5w.word === '' && k5w.same, `grass ${k5w.grass}, hint "${k5w.word}"`);
  const k5 = await page(`
    const onGrass = await window.__toGrass();
    return { onGrass, stash: A.stash, buried: A.buried.length, word: A.hintFor('bury') };`);
  check('"Bury acorn" offered on the grass', k5.onGrass && k5.word === 'Bury acorn');
  await press('KeyU', 'u');
  await sleep(300);
  const k6 = await page(`return { stash: A.stash, buried: A.buried.length, word: A.hintFor('bury'), stored: (JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.endsWith('acornBuried')) || 'null')) || []).length };`);
  check('U buries an acorn: one fewer in your cheeks, a mound there', k6.stash === k5.stash - 1 && k6.buried === k5.buried + 1, `${k5.stash} → ${k6.stash}, ${k6.buried} buried`);
  check('The buried acorn is saved for next time', k6.stored === k6.buried);
  check('"Dig up" offered on the mound', k6.word === 'Dig up');
  await press('KeyU', 'u');
  await sleep(300);
  const k7 = await page(`return { stash: A.stash, buried: A.buried.length };`);
  check('U on the mound digs it back up', k7.stash === k6.stash + 1 && k7.buried === k6.buried - 1, `${k7.stash} in cheeks, ${k7.buried} buried`);
  // a dog catching a squirrel with acorns: one spills out, to grab back
  const k8 = await page(`
    const before = A.stash; A.caughtCool = 0; A.caught();
    const spill = A.slots.filter((s) => s && s.spill), spilled = spill.length;
    await new Promise((r) => setTimeout(r, 1000));
    for (const s of spill) { cm.teleportActiveTo(s.x, s.z, 0, null); await new Promise((r) => setTimeout(r, 600)); }
    return { before, after: A.stash, spilled, back: A.stash };`);
  check('Caught by a dog spills an acorn from your cheeks', k8.after <= k8.before && k8.spilled >= 1);
  check('…which you can grab back', k8.back === k8.before, `${k8.before} → ${k8.back}`);
  // climbing: no burying up a tree
  const k9 = await page(`
    for (const t of A.trees) { cm.teleportActiveTo(t.x + t.r + 0.45, t.z, -Math.PI / 2, null); await new Promise((r) => setTimeout(r, 300)); if (A.fWord() === 'Climb') break; }
    A.pressF(); await new Promise((r) => setTimeout(r, 300));
    const word = A.hintFor('bury'), before = A.buried.length; A.buryOrDig();
    const after = A.buried.length; cm.leaveTrunk(p, false); await new Promise((r) => setTimeout(r, 500));
    return { word, same: before === after };`);
  check('No burying up a tree', k9.word === '' && k9.same);

  // 8d. The squirrel's own hints, and a gamepad's B (eat) and the pad's left (bury or dig)
  const g1 = await page(`
    const hints = [...document.querySelectorAll('#hud-controls-hint .hint-label')].map((e) => e.textContent);
    const fake = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', index: 0, connected: true, mapping: 'standard',
      timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    const real = navigator.getGamepads;
    Object.defineProperty(navigator, 'getGamepads', { value: () => [fake], configurable: true });
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const tap = async (i) => { fake.buttons[i] = { pressed: true, value: 1 }; await wait(300); fake.buttons[i] = { pressed: false, value: 0 }; await wait(300); };
    await wait(500);
    A.setStash(3); p.boost = 0;
    await wait(300);
    await tap(1);
    const eaten = { stash: A.stash, boost: p.boost };
    await window.__toGrass();
    const buried = A.buried.length, stash = A.stash;
    await tap(14);
    const bury = { stash: A.stash, buried: A.buried.length };
    Object.defineProperty(navigator, 'getGamepads', { value: real, configurable: true });
    await wait(300);
    return { hints, eaten, buried, stash, bury };`);
  check('A squirrel has its own hints', g1.hints.includes('Run') && g1.hints.includes('Turn') && !g1.hints.includes('Walk'), g1.hints.join(', '));
  check('Gamepad B eats an acorn', g1.eaten.stash === 2 && g1.eaten.boost > 0, `3 → ${g1.eaten.stash}, boost ${g1.eaten.boost?.toFixed(1)}`);
  check('Gamepad left buries an acorn or digs one up', g1.bury.buried !== g1.buried && Math.abs(g1.bury.stash - g1.stash) === 1,
    `${g1.stash} → ${g1.bury.stash} in cheeks, ${g1.buried} → ${g1.bury.buried} buried`);

  // 8e. Touch: the acorn buttons, shown as a squirrel only when there's one to eat or bury, and tapped
  const t1 = await page(`
    const T = G.touch, wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const eatB = document.querySelector('[data-touch-tap="eat"]'), buryB = document.querySelector('[data-touch-tap="bury"]');
    const was = T.available; T.available = true; // (as a phone: input().kind === 'touch')
    const tap = async (b) => { b.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true })); b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); await wait(300); };
    // on the grass, off any mound
    await window.__toGrass();
    A.setStash(0); await wait(200);
    const empty = { eat: eatB.hidden, bury: buryB.hidden };
    A.setStash(2); p.boost = 0; await wait(200);
    const some = { eat: eatB.hidden, bury: buryB.hidden, label: eatB.getAttribute('aria-label') };
    await tap(eatB);
    const eaten = { stash: A.stash, boost: p.boost };
    const buried = A.buried.length;
    await tap(buryB);
    const bury = { stash: A.stash, buried: A.buried.length };
    T.available = was;
    return { empty, some, eaten, buried, bury };`);
  check('Touch: no acorn buttons with empty cheeks', t1.empty.eat && t1.empty.bury);
  check('Touch: Eat and Bury buttons show with acorns in your cheeks', !t1.some.eat && !t1.some.bury, t1.some.label);
  check('Touch: the acorn button eats one', t1.eaten.stash === 1 && t1.eaten.boost > 0, `2 → ${t1.eaten.stash}`);
  check('Touch: the shovel button buries one', t1.bury.stash === 0 && t1.bury.buried === t1.buried + 1, `${t1.buried} → ${t1.bury.buried} buried`);

  // 9. Walk on the mode bar: a person again, everything put back
  const s9 = await page(`
    G.travelBy('person');
    await new Promise((r) => setTimeout(r, 1000));
    const m = await import('/js/crowd-props.js');
    return { active: A.active, mode: cm.activeMode, squirrel: !!p.squirrel, bounds: !!p.bounds, cap: !!p.speedCap, scale: !!p.speedScale,
      walkCam: !!p.walkCam, pov: !!p.pov, action: !!p.actionCam, body: !!p.squirrelBody, dogTarget: !!m.dogChase.target,
      drawn: !!A.squirrel?.root.parent, walk: document.getElementById('mode-person').classList.contains('active') };`);
  check('Walk turns the squirrel back into a person', !s9.active && s9.mode === 'person' && s9.walk);
  const s9t = await page(`return { eat: document.querySelector('[data-touch-tap="eat"]').hidden, bury: document.querySelector('[data-touch-tap="bury"]').hidden };`);
  check('Touch: no acorn buttons as a person', s9t.eat && s9t.bury);
  const s9l = await page(`await new Promise((r) => setTimeout(r, 500)); return document.getElementById('hud-active-mode')?.dataset.label || '';`);
  check('The speed panel says Pedestrian again', /pedestrian/i.test(s9l), s9l);
  const s9b = await page(`
    const before = A.stash;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyY', key: 'y' }));
    await new Promise((r) => setTimeout(r, 200));
    return { before, after: A.stash, boost: p.boost };`);
  check('As a person, your acorns are still there and Y still eats one', s9b.before > 0 ? s9b.after === s9b.before - 1 && s9b.boost > 0 : true, `${s9b.before} → ${s9b.after}`);
    check('Everything the squirrel changed is put back', !s9.squirrel && !s9.bounds && !s9.cap && !s9.scale && !s9.walkCam && !s9.pov && !s9.action && !s9.body && !s9.dogTarget && !s9.drawn);

  // 10. Squirrel then Drive: out of the squirrel into the car
  const s10 = await page(`
    G.travelBy('squirrel');
    await new Promise((r) => setTimeout(r, 800));
    const was = A.active;
    G.travelBy('car');
    await new Promise((r) => setTimeout(r, 1500));
    return { was, active: A.active, mode: cm.activeMode, squirrel: !!p.squirrel };`);
  check('Drive from the squirrel ends it and drives', s10.was && !s10.active && s10.mode === 'car' && !s10.squirrel);

  // 11. Squirrel from across town: the Diag's trees may not be planted yet when it starts, so they're found as they
  // stream in, and a trunk can still be climbed
  const s11 = await page(`
    G.travelBy('person');
    await new Promise((r) => setTimeout(r, 800));
    cm.teleportActiveTo(839.5 + 3500, 297.5 + 2500, 0, null);
    await new Promise((r) => setTimeout(r, 8000));
    G.travelBy('squirrel');
    await new Promise((r) => setTimeout(r, 300));
    const atStart = A.trees.length;
    for (let i = 0; i < 60 && A.trees.length < 5; i++) await new Promise((r) => setTimeout(r, 500));
    await new Promise((r) => setTimeout(r, 2500));
    let word = '';
    for (const t of A.trees) { cm.teleportActiveTo(t.x + t.r + 0.45, t.z, -Math.PI / 2, null); await new Promise((r) => setTimeout(r, 300)); word = A.fWord(); if (word === 'Climb') break; }
    A.pressF(); await new Promise((r) => setTimeout(r, 300));
    const climbing = !!p.climbing, inTree = A.slots.filter((s) => s && s.inTree).length;
    cm.leaveTrunk(p, false);
    return { atStart, trees: A.trees.length, solid: p.solidTrunks === A.trees, word, climbing, inTree };`);
  check('Squirrel from across town finds the Diag trees as they load', s11.trees > 0 && s11.solid, `${s11.atStart} at the start, ${s11.trees} after`);
  check('…and climbs one', s11.word === 'Climb' && s11.climbing);
  check('…with acorns up in the trees', s11.inTree > 0, `${s11.inTree} in trees`);

  // 12. Teleported away as a squirrel (the map, a landmark): a person there, and the mode bar shows Walk, not Squirrel
  const s12 = await page(`
    G.travelBy('squirrel');
    await new Promise((r) => setTimeout(r, 1500));
    const was = A.active;
    cm.teleportActiveTo(839.5 + 1500, 297.5 + 900, 0, null);
    await new Promise((r) => setTimeout(r, 1500));
    const on = (m) => document.getElementById('mode-' + m)?.classList.contains('active');
    return { was, active: A.active, mode: cm.activeMode, walk: on('person'), squirrel: on('squirrel'),
      label: document.getElementById('hud-active-mode')?.dataset.label || '' };`);
  check('Teleported away: a person again, and the mode bar shows Walk', s12.was && !s12.active && s12.mode === 'person' && s12.walk && !s12.squirrel, `walk ${s12.walk}, squirrel ${s12.squirrel}`);
  check('…and the speed panel says Pedestrian', /pedestrian/i.test(s12.label), s12.label);
} catch (e) {
  check('test ran without a script error', false, e.message);
}

check('No errors in the page', errors.length === 0, errors.slice(0, 3).join(' | '));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} / ${results.length} passed`);
done(failed ? 1 : 0);
