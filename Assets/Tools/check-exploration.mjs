// Node 22+ and Chrome/Chromium. Uses the shipped page, a clean profile and the browser's input pipeline.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createReadStream, existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../Web', import.meta.url));
const executable = process.env.CHROME_BIN || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'
].find(existsSync);
assert(executable, 'Set CHROME_BIN to the Chrome or Chromium executable.');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const requests = new Set();
let missingPhoto = false;
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const file = resolve(root, '.' + (path === '/' ? '/index.html' : path));
  if (!file.startsWith(root + sep) || !statSync(file, { throwIfNoEntry: false })?.isFile() ||
      (missingPhoto && path.endsWith('/map-imagery/aerial.jpg'))) {
    res.writeHead(404).end();
    return;
  }
  requests.add(path);
  res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  createReadStream(file).pipe(res);
});
await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
const origin = 'http://127.0.0.1:' + server.address().port;
const profile = mkdtempSync(join(tmpdir(), 'aa-exploration-'));
const chrome = spawn(executable, ['--headless', '--remote-debugging-pipe', '--mute-audio',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox', '--no-first-run',
  '--disable-background-networking', '--user-data-dir=' + profile, '--window-size=1440,900', 'about:blank'
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const closed = once(chrome, 'close');
const pending = new Map();
const errors = [], logs = [];
let serial = 0, buffer = '';
function call(method, params = {}, sessionId) {
  const id = ++serial;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error('Timed out: ' + method)); }, 120_000);
    pending.set(id, msg => {
      clearTimeout(timer);
      if (msg.error) reject(new Error(method + ': ' + msg.error.message));
      else resolve(msg.result);
    });
    chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });
}
chrome.stdio[4].setEncoding('utf8');
chrome.stdio[4].on('data', data => {
  buffer += data;
  for (let end; (end = buffer.indexOf('\0')) >= 0;) {
    const msg = JSON.parse(buffer.slice(0, end));
    buffer = buffer.slice(end + 1);
    pending.get(msg.id)?.(msg);
    pending.delete(msg.id);
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    if (msg.method === 'Runtime.consoleAPICalled') {
      const line = msg.params.args.map(a => a.value ?? a.description).join(' ');
      logs.push(line);
      if (/\[frame\] skipped a frame|Error validating shader|Shader Error|couldn't be built/.test(line)) errors.push(line);
    }
  }
});
chrome.once('close', () => {
  for (const receive of pending.values()) receive({ error: { message: 'Chrome closed' } });
  pending.clear();
});
async function until(label, check, timeout = 90_000) {
  const end = Date.now() + timeout;
  do {
    if (errors.length) throw new Error(errors.at(-1));
    const result = await check();
    if (result) return result;
    await sleep(150);
  } while (Date.now() < end);
  throw new Error('Timed out: ' + label);
}

try {
  const targets = await call('Target.getTargets');
  const page = targets.targetInfos.find(t => t.type === 'page');
  const { sessionId } = await call('Target.attachToTarget', { targetId: page.targetId, flatten: true });
  const cdp = (method, params) => call(method, params, sessionId);
  const evaluate = async expression => {
    const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  const js = (fn, ...args) => evaluate('(' + fn.toString() + ')(' + args.map(a => JSON.stringify(a)).join(',') + ')');
  const read = selector => js(s => document.querySelector(s)?.textContent, selector);
  const pressed = selector => js(s => document.querySelector(s)?.getAttribute('aria-pressed'), selector);
  const point = selector => js(s => {
    const node = document.querySelector(s), r = node?.getBoundingClientRect();
    if (!r?.width || !r.height) throw Error('Control is hidden: ' + s);
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (!node.contains(document.elementFromPoint(x, y))) throw Error('Control is covered: ' + s);
    return { x, y };
  }, selector);
  const click = async (selector, button = 'left') => {
    const where = await point(selector);
    for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, ...where, button, clickCount: 1 });
  };
  const key = (type, code, key) => cdp('Input.dispatchKeyEvent', { type, code, key,
    windowsVirtualKeyCode: { Enter: 13, Escape: 27, Space: 32 }[code] ?? key.toUpperCase().charCodeAt(0) });
  const tap = async (code, letter = code.slice(-1).toLowerCase()) => {
    await key('keyDown', code, letter);
    await key('keyUp', code, letter);
  };
  const mode = () => evaluate('document.body?.dataset.mode');
  const saved = () => evaluate("JSON.parse(localStorage.getItem('lamp.save.player'))");
  const ready = () => evaluate("document.getElementById('loading-overlay')?.classList.contains('hidden')");
  const hasHorn = () => read('#sound-captions').then(t => t.includes('[Car horn]'));
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Network.enable');
  // Observe the actual photo reaching WebGL before the 2D map has been opened.
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
    const atlases = new WeakSet();
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function(source, ...args) {
      if (source?.src?.endsWith('/map-imagery/aerial.jpg')) atlases.add(this.canvas);
      return draw.call(this, source, ...args);
    };
    const gl = WebGL2RenderingContext.prototype;
    const upload = gl.texSubImage2D;
    gl.texSubImage2D = function(...args) {
      const result = upload.apply(this, args);
      if (atlases.has(args.at(-1))) window.photoReachedGPU = true;
      return result;
    };
  })()` });
  // All city assets must work with external services unreachable. The built-in weather fixture supplies a known wind.
  await cdp('Network.setBlockedURLs', { urls: ['https://*'] });
  await cdp('Page.navigate', { url: origin + '/?weather=wind' });
  await until('rendered city', ready, 150_000);
  await until('photographic terrain', () => logs.some(l => l.includes('far terrain: USDA NAIP')));
  await until('photograph uploaded to the terrain texture', () => evaluate('window.photoReachedGPU'));
  assert(requests.has('/data/map-imagery/aerial.jpg'));
  console.log('PASS 3D terrain loaded local USDA imagery');

  // Start identical glides over the loaded terrain to isolate the response to individual wind components.
  const trajectories = await js(async () => {
    const { eagleSpawn, placeEagle, updateEagle } = await import('/js/eagle-flight.js');
    const { groundHeight } = await import('/js/terrain.js');
    const { Vector3 } = await import('three/webgpu');
    function glide(x, z, left = false, fps = 60, wall = Infinity) {
      const eagle = { position: new Vector3(), pose() {} };
      const cm = { flightWind: { x, z }, eagleBlockedAt: px => px >= wall,
        keys: { forward: false, backward: false, left, right: false, up: false, down: false, boost: false } };
      placeEagle(eagle, { x: 700, y: groundHeight(700, -1100) + 150, z: -1100, heading: 0 }, 15);
      for (let i = 0; i < 8 * fps; i++) updateEagle(eagle, cm, 1 / fps);
      return { ...eagle.position, airspeed: eagle.speed, groundspeed: eagle.groundSpeed, heading: eagle.heading };
    }
    function takeoff(wall) {
      const x = 700, z = -1100, ground = groundHeight(x, z);
      const cm = { eagleBlockedAt: (px, py, pz) => pz >= wall };
      const eagle = { position: new Vector3(), pose() {} };
      placeEagle(eagle, eagleSpawn(cm, x, z, 0, ground + 5, ground));
      for (let i = 0; eagle.takeoff && i < 90; i++) updateEagle(eagle, cm, 1 / 60);
      return { distance: eagle.position.z - z, height: eagle.position.y - ground, flying: !eagle.takeoff };
    }
    return { launch: takeoff(Infinity), confined: takeoff(-1098), calm: glide(0, 0), head: glide(0, -5), tail: glide(0, 5), cross: glide(5, 0),
      lowFps: glide(5, 0, false, 20), turn: glide(0, 0, true), wall: glide(5, 0, false, 20, 710) };
  });
  const { calm, head, tail, cross, lowFps, turn, wall } = trajectories;
  assert(trajectories.launch.flying && trajectories.launch.distance > 4 && trajectories.launch.height > 4.9);
  assert(trajectories.confined.flying && trajectories.confined.distance < 2 && trajectories.confined.height > 4.9);
  assert(head.z < calm.z - 25 && tail.z > calm.z + 25);
  assert(head.groundspeed < calm.groundspeed && tail.groundspeed > calm.groundspeed);
  assert(Math.abs(head.airspeed - tail.airspeed) < 0.01);
  assert(cross.x > calm.x + 25 && cross.heading === calm.heading);
  assert(Math.hypot(lowFps.x - cross.x, lowFps.z - cross.z) < 0.5);
  assert(turn.y < calm.y - 1 && turn.heading > calm.heading);
  assert(wall.x < 710 && wall.groundspeed === 0);
  console.log('PASS headwind, tailwind, crosswind, banked glide and collision at lower frame rates');

  await click('#btn-open-map');
  await until('hybrid map', async () => /USDA/.test(await read('#map-imagery-credit')));
  await click('#map-center-player');
  await until('NAIP detail', () => [...requests].some(s => s.startsWith('/data/map-imagery/naip/')));
  await click('#fullmap-canvas', 'right');
  await tap('KeyL');
  assert.equal(await pressed('[data-map-layer="imagery"]'), 'true');
  assert.equal(await evaluate("document.querySelector('#map-clear-route').classList.contains('hidden')"), false);
  await click('[data-map-layer="streets"]');
  assert.equal(await pressed('[data-map-layer="streets"]'), 'true');
  await click('[data-map-layer="hybrid"]');
  await click('#map-view-all');
  for (let i = 0; i < 5; i++) await click('#map-zoom-out');
  assert.match(await read('#map-imagery-credit'), /NASA GIBS/);
  await click('#fullmap-search');
  await cdp('Input.insertText', { text: 'Michigan Stadium' });
  await tap('Enter', 'Enter');
  await until('stadium teleport', async () => /Big House|Michigan Stadium/.test(await read('#hud-location')));
  console.log('PASS map layers, route, zoom, search and stadium teleport');

  if (await pressed('#btn-sound') === 'true') await click('#btn-sound');
  assert.equal(await pressed('#btn-captions'), 'false');
  await tap('KeyB');
  assert.equal(await hasHorn(), false);
  await click('#btn-captions');
  await tap('KeyB');
  await until('muted horn caption', hasHorn);
  await tap('KeyB');
  assert.equal(await evaluate("Array.from(document.querySelectorAll('.sound-caption')).filter(e => e.textContent === '[Car horn]').length"), 1);
  await until('caption expiry', async () => !await hasHorn());
  await tap('KeyK');
  assert.equal(await pressed('#btn-captions'), 'false');
  await tap('KeyK');
  await tap('Digit1');
  await tap('KeyU');
  await click('[data-outfit="jersey"]');
  await click('[data-hat="beanie"]');
  await tap('Escape', 'Escape');
  await tap('KeyJ');
  await until('eagle launch', async () => await mode() === 'eagle');
  const departure = (await saved()).entities.person;
  const launch = (await saved()).eagle;
  await key('keyDown', 'Space', ' ');
  await key('keyDown', 'KeyW', 'w');
  await key('keyDown', 'KeyA', 'a');
  await until('climbing, banking and moving', async () => {
    const e = (await saved()).eagle;
    return e.y > launch.y + 4 && Math.abs(e.heading - launch.heading) > 0.04 && Math.hypot(e.x - launch.x, e.z - launch.z) > 3;
  });
  await key('keyUp', 'KeyA', 'a');
  await key('keyUp', 'KeyW', 'w');
  await key('keyUp', 'Space', ' ');
  await tap('KeyV');
  assert.match(await read('#hud-active-camera'), /Bird/);
  await tap('Digit8');
  assert.match(await read('#hud-active-camera'), /Eagle/);
  console.log('PASS muted captions, wardrobe, eagle flight controls and cameras');

  await click('#btn-open-map');
  const frozen = await saved();
  await until('map pause recorded', async () => (await saved()).eagle.camera === 'eagleEyes');
  const paused = (await saved()).eagle;
  await sleep(5500);
  assert.deepEqual((await saved()).eagle, paused);
  await click('#close-fullmap-btn');
  assert.equal(frozen.activeMode, 'eagle');

  // Reload mid-flight in a touch viewport. Lose the overview file to exercise the painted terrain and Landsat fallback.
  const firstPage = await evaluate('performance.timeOrigin');
  missingPhoto = true;
  await cdp('Emulation.setDeviceMetricsOverride', { width: 900, height: 500, deviceScaleFactor: 1, mobile: true });
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  await cdp('Page.reload', { ignoreCache: true });
  await until('second rendered city', async () => await evaluate('performance.timeOrigin') !== firstPage && await ready(), 150_000);
  await until('painted terrain fallback', () => logs.some(l => l.includes('far terrain: painted city')));
  assert.equal(await mode(), 'eagle');
  assert.match(await read('#hud-active-camera'), /Eagle/);
  assert.equal(await pressed('#btn-sound'), 'false');
  assert.equal(await pressed('#btn-captions'), 'true');
  assert.equal((await saved()).wardrobe.outfit, 'jersey');
  assert.equal((await saved()).wardrobe.hat, 'beanie');
  const touch = async selector => {
    await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [await point(selector)] });
    await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  if (await pressed('#btn-toggle-hud') === 'true') await touch('#btn-toggle-hud');
  await touch('#btn-open-map');
  await until('satellite-only fallback', async () => /NASA GIBS/.test(await read('#map-imagery-credit')));
  await touch('#close-fullmap-btn');
  await until('touch flight controls', () => evaluate("document.body.classList.contains('touch-enabled')"));
  await touch('[data-touch-tap="getinout"]');
  await until('touch return', async () => await mode() === 'person');
  const landed = (await saved()).entities.person;
  assert(Math.hypot(landed.x - departure.x, landed.z - departure.z) < 2, 'returned to departure');
  // Lamp's native controller bridge feeds the same frame loop as a physical pad.
  const padTap = name => js(async name => {
    const { BUTTON } = await import('/lamp-game.js');
    const tick = () => new Promise(resolve => requestAnimationFrame(resolve));
    window.lampNativePad(0, 0, 0, 0, 0, 0, BUTTON[name]);
    await tick(); await tick();
    window.lampNativePad(0, 0, 0, 0, 0, 0, 0);
    await tick(); await tick();
  }, name);
  await padTap('LB');
  assert.equal(await mode(), 'eagle');
  await padTap('Y');
  assert.match(await read('#hud-active-camera'), /Bird/);
  await padTap('MENU');
  await padTap('LB');
  assert.equal(await pressed('[data-map-layer="imagery"]'), 'true');
  await padTap('MENU');
  await padTap('X');
  assert.equal(await mode(), 'person');
  assert.deepEqual(errors, []);
  console.log('PASS map pause, mid-flight reload, saved clothing and captions, imagery fallback, touch return and controller bridge');
} catch (err) {
  console.error(logs.slice(-6).map(l => l.slice(0, 400)).join('\n'));
  throw err;
} finally {
  chrome.kill();
  await closed;
  server.closeAllConnections();
  server.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
}
