// Serve Web/ locally, then run with Playwright and Chrome installed.
// PLAYWRIGHT_MODULE can point to an existing Playwright installation.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');

async function physics(page) {
  const result = await page.evaluate(() => {
    const cm = window.fitnessTestController;
    const p = cm.entities.person;
    cm.teleportActiveTo(488, 1119, 0);
    cm.updatePerson(1 / 60);
    const anchor = { x: p.position.x, z: p.position.z, grounded: p.grounded };

    // Use the live controller's fixed-step update on identical, level dry ground.
    const fixture = Object.create(cm);
    fixture.entities = { ...cm.entities, person: { ...p, position: p.position.clone() } };
    fixture.keys = { forward: 1 };
    fixture.getGroundHeight = () => 0;
    fixture.personRoof = () => 0;
    fixture.groundShadow = () => {};
    fixture.parkedCars = null;
    fixture.nearColliders = () => [];
    const walker = fixture.entities.person;

    function travel(backward, swimming = false) {
      walker.position.set(488, 0, 1119);
      walker.heading = walker.speed = 0;
      fixture.keys = backward ? { backward: 1 } : { forward: 1 };
      const step = () => {
        walker.swimming = swimming;
        fixture.updatePerson(1 / 60);
      };
      for (let i = 0; i < 180; i++) step();
      const start = walker.position.z;
      for (let i = 0; i < 60; i++) step();
      return walker.position.z - start;
    }

    const drives = [];
    for (const bought of [false, true]) {
      fixture.campusProgress = { has: () => bought };
      drives.push([travel(false), travel(true), travel(false, true)]);
    }
    const wall = { minX: 480, maxX: 496, minY: -2, maxY: 5, minZ: 1120, maxZ: 1122 };
    fixture.nearColliders = () => [wall];
    const atWall = travel(false);
    const wallZ = walker.position.z;

    const forces = [];
    const col = cm.parkedCars.colliders.find(c => c.parked && !c.parked.gone && c.obb);
    const car = col.parked;
    const { sn, cs, hz, cx, cz } = col.obb;
    const player = { position: { x: cx - sn * (hz + 0.4), y: col.minY, z: cz - cs * (hz + 0.4) } };
    fixture.parkedCars = cm.parkedCars;
    fixture.nearColliders = () => [col];
    for (const bought of [false, true]) {
      fixture.campusProgress = { has: () => bought };
      car.vx = car.vz = 0;
      fixture.pushParked(player, sn, cs, 1 / 60);
      const force = Math.hypot(car.vx, car.vz) * car.mass * 60;
      for (let i = 0; i < 600; i++) fixture.pushParked(player, sn, cs, 1 / 60);
      forces.push({ force, cap: Math.hypot(car.vx, car.vz) });
    }
    const x = car.x, z = car.z;
    cm.parkedCars.step(1 / 60);
    return { anchor, drives, atWall, wallZ, forces, mass: car.mass, move: Math.hypot(car.x - x, car.z - z) };
  });
  console.log(result);
  assert.ok(Math.hypot(result.anchor.x - 488, result.anchor.z - 1119) < 5 && result.anchor.grounded);
  for (const [index, expected] of [[0, 8.2], [1, 9.02]]) {
    const [forward, reverse, swim] = result.drives[index];
    assert.ok(Math.abs(forward - expected) < 0.1);
    assert.ok(Math.abs(reverse + 5.33) < 0.001 && Math.abs(swim - 2.6) < 0.001);
    assert.ok(Math.abs(result.forces[index].force - [800, 1000][index]) < 0.001);
    assert.ok(Math.abs(result.forces[index].cap - 1.4) < 0.001);
  }
  assert.ok(result.move > 0 && result.wallZ < 1120 && result.atWall === 0);
}

async function workouts(page) {
  for (const order of [['speed', 'strength'], ['strength', 'speed']]) {
    await page.evaluate(async () => {
      const { createProgress } = await import('/js/campus-progress.js');
      const { activities } = await import('/js/campus-fitness.js');
      document.querySelector('#fixture-workout')?.remove();
      const body = document.createElement('dialog');
      body.id = 'fixture-workout';
      document.body.append(body);
      body.showModal();
      const storage = new Map();
      window.testProgress = createProgress({ getItem: key => storage.get(key), setItem: (key, val) => storage.set(key, val) });
      activities[0].open({ body, progress: window.testProgress });
    });
    const dialog = page.locator('#fixture-workout');
    for (const [index, name] of ['Squats', 'Calf raises', 'Squats'].entries()) {
      await dialog.getByRole('button', { name: new RegExp(name) }).click();
      await page.keyboard.down('Enter');
      await page.keyboard.down('Enter');
      await page.keyboard.down('Enter');
      await page.keyboard.up('Enter');
      assert.match(await dialog.innerText(), /1\/3/);
      await page.keyboard.press('Enter');
      assert.match(await dialog.innerText(), /2\/3/);
      assert.equal(await page.evaluate(() => testProgress.points('fitness')), 0);
      await page.keyboard.press('Enter');
      assert.match(await dialog.innerText(), /3\/3/);
      assert.equal(await page.evaluate(() => testProgress.points('fitness')), index < 2 ? 1 : 0);
      if (index < 2) assert.equal(await page.evaluate(id => testProgress.buy(id), order[index]), true);
      await dialog.getByRole('button', { name: 'Choose a set' }).click();
    }
    console.log('Passed workout sequence and purchases:', order.join(', '));
  }
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: false });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.route('**/js/main.js*', async route => {
      const res = await route.fetch();
      const body = (await res.text()).replace('mapSystem.workSites =', 'window.fitnessTestController = controllerManager; mapSystem.workSites =');
      await route.fulfill({ response: res, body });
    });
    await page.goto(process.argv[2] || 'http://127.0.0.1:8502/?tier=phone');
    await page.locator('#loading-overlay.hidden').waitFor({ state: 'attached', timeout: 180000 });
    await page.keyboard.press('f');
    await physics(page);
    await workouts(page);
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
