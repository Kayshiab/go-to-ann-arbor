// Exercise the actual F prompt/action with deterministic world positions and an overlapping vehicle.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: false });
  try {
    const page = await browser.newPage();
    await page.route('**/js/main.js*', async route => {
      const response = await route.fetch();
      const source = await response.text();
      const hook = 'window.worldCheck = { cm: controllerManager, getInNow, getInOrOut, groundHeight, selectMode, skillStops, mapSystem, campusProgress, campusUI };';
      await route.fulfill({ response, body: source.replace("  document.getElementById('btn-campus').onclick", hook + " document.getElementById('btn-campus').onclick") });
    });
    await page.goto((process.env.TEST_ORIGIN || 'http://localhost:8000') + '/?tier=phone');
    await page.waitForSelector('#loading-overlay.hidden', { state: 'attached', timeout: 180000 });
    const results = await page.evaluate(() => {
      const { cm, getInNow, getInOrOut, groundHeight, selectMode, skillStops, mapSystem, campusProgress, campusUI } = worldCheck;
      const stop = skillStops[0];
      const dialog = document.querySelector('#campus-dialog');
      selectMode('person');
      cm.teleportActiveTo(stop.x, stop.z, 0);
      const p = cm.entities.person;
      const floor = cm.getGroundHeight(stop.x, stop.z, 'person', -Infinity);
      const probes = [];
      for (const [x, y] of [[4.9, 1.9], [5.1, 1.9], [4.9, 2.1]]) {
        p.position.set(stop.x + x, floor + y, stop.z);
        p.grounded = true;
        const hint = getInNow();
        getInOrOut();
        probes.push([hint === stop.name, dialog.open]);
        if (dialog.open) dialog.querySelector('.campus-close').click();
      }
      const car = cm.entities.car;
      p.position.set(stop.x, floor, stop.z);
      car.position.copy(p.position);
      car.position.x += 1;
      const priority = getInNow();
      getInOrOut();
      const vehicleWins = cm.activeMode === 'car' && !dialog.open;
      const vehicleHint = getInNow();
      const party = skillStops.find(s => s.requires === 'connections');
      selectMode('person');
      cm.teleportActiveTo(party.x, party.z);
      p.grounded = true;
      const lockedHint = getInNow();
      getInOrOut();
      const locked = !dialog.open && lockedHint !== party.name;
      const knowsParty = () => mapSystem.searchPlaceList().some(place => place.names.includes(party.name));
      const before = knowsParty();
      campusProgress.complete('ricks-chat');
      campusUI.tree();
      [...dialog.querySelectorAll('button')].find(b => b.textContent.startsWith('Buy Connections')).click();
      return { probes, priority, vehicleWins, vehicleHint, locked, before, after: knowsParty() };
    });
    console.log(results);
    assert.deepEqual(results.probes, [[true,true],[false,false],[false,false]]);
    assert.ok(results.vehicleWins && results.priority === 'Get in' && !results.vehicleHint);
    assert.ok(results.locked && !results.before && results.after);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
