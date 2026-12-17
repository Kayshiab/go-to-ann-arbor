// Run this fixture against either the starter or the integrated Web directory.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: false });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.route('**/js/main.js*', async route => {
      const response = await route.fetch();
      const source = await response.text();
      const observe = 'window.fixture = { cm: controllerManager, map: mapSystem, fish: fishing, getInNow, toFishingSpot };';
      await route.fulfill({ response, body: source.replace('mapSystem.workSites =', observe + ' mapSystem.workSites =') });
    });
    await page.goto(process.argv[2] || 'http://localhost:8000/');
    await page.waitForSelector('#loading-overlay.hidden', { state: 'attached', timeout: 240000 });
    await page.keyboard.press('f');
    assert.equal(await page.evaluate(() => fixture.cm.activeMode), 'person');
    const observed = await page.evaluate(() => {
      const { map, cm, fish } = fixture;
      const pos = cm.getActiveEntity().position;
      map.waypoint = { x: pos.x + 140, z: pos.z, name: 'Baseline' };
      map.update();
      const points = map.route.pts.length;
      const before = !!map.waypoint;
      cm.teleportActiveTo(pos.x + 140, pos.z, 0);
      map.update();
      const cleared = !map.waypoint;
      for (const spot of fish.spotsHere()) {
        fixture.toFishingSpot(spot.x, spot.z);
        if (fixture.getInNow() === 'Fish') return { before, cleared, points, spot: spot.name };
      }
      throw Error('No fishing entrance reached');
    });
    assert.ok(observed.before && observed.cleared && observed.points >= 2);
    await page.keyboard.press('f');
    assert.equal(await page.evaluate(() => fixture.fish.active), true);
    console.log('PASS · vehicle exit, street route, arrival and fishing entry', observed);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
