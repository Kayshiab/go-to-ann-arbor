// Optional integration suite. Requires Playwright and a local Chrome installation; see docs/delivery-testing.md.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const { mkdtempSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

(async () => {
  const output = mkdtempSync(join(tmpdir(), 'aa-delivery-test-'));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
  const checks = [], errors = [], networkFailures = [], consoleErrors = [];
  let page;
  try {
    page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', e => { errors.push(e.message); console.error('PAGE ERROR', e.message); });
    page.on('requestfailed', r => { networkFailures.push({ url: r.url(), error: r.failure()?.errorText }); console.error('REQUEST FAILED', r.url(), r.failure()?.errorText); });
    page.on('console', m => {
      if (m.type() === 'error') { consoleErrors.push(m.text()); console.error('CONSOLE ERROR', m.text().slice(0, 350)); }
      if (/\[frame\] skipped a frame that failed|\[init\] the city couldn't be built/.test(m.text())) { errors.push(m.text()); console.error('GAME ERROR', m.text().slice(0, 350)); }
    });
    await page.route('**/js/main.js', async route => {
      const response = await route.fetch();
      const anchor = 'delivery = createDeliveryUI({ scene, cm: controllerManager, map: mapSystem, groundHeight });';
      const original = await response.text();
      assert.ok(original.includes(anchor), 'Test harness anchor must match main.js');
      const body = original.replace(anchor, anchor + ' window.__missionTest = { cm: controllerManager, delivery, map: mapSystem, scene, cameraSystem, teleportTo, travelBy, resetGame, groundHeight, selectMode, getInOrOut };');
      await route.fulfill({ response, body });
    });
    const base = process.env.DELIVERY_TEST_URL || 'http://127.0.0.1:8000/?tier=slow';
    const loaded = async () => {
      await page.waitForFunction(() => document.getElementById('loading-overlay')?.classList.contains('hidden') || document.getElementById('loading-status')?.textContent.includes("couldn't load"), null, { timeout: 180000 });
      assert.ok(!await page.locator('#loading-status').textContent().then(t => t.includes("couldn't load")), 'City startup failed; inspect network/console diagnostics');
      await page.waitForTimeout(1000);
    };
    await page.goto(base); await loaded();
    const action = page.locator('[data-delivery="action"]');
    const result = page.locator('.delivery-result');
    const objective = page.locator('.delivery-objective');
    const check = async (name, fn) => { await fn(); checks.push(name); console.log('PASS', name); };
    const { pickup, destinations } = await page.evaluate(async () => {
      const data = await import('/js/delivery-data.js');
      return { pickup: data.DELIVERY_PICKUP, destinations: data.DELIVERY_DESTINATIONS };
    });
    const library = destinations[0];
    const checkMarkers = async target => {
      const positions = await page.evaluate(() => {
        const { scene } = window.__missionTest;
        return ['DeliverySign', 'DeliveryObjective'].map(name => {
          const matrix = scene.getObjectByName(name).matrixWorld.elements;
          return [matrix[12], matrix[14]];
        });
      });
      for (const point of positions) assert.deepEqual(point, [target.x, target.z], target.name);
    };
    const place = async (x, z, mode = 'car') => {
      await page.evaluate(({ x, z, mode }) => {
        const t = window.__missionTest; t.map.toggleFullMap(false); t.cm.setMode(mode);
        t.cm.teleportActiveTo(x, z, Math.PI); t.cm.resetInput();
        if (mode === 'car') t.cm.stopCar(t.cm.entities.car);
        t.delivery.update();
      }, { x, z, mode });
      await page.waitForTimeout(500);
    };
    const fresh = async (mode = 'car') => {
      await page.evaluate(() => window.__missionTest.delivery.reset()); await place(pickup.x, pickup.z, mode);
    };
    const active = async () => { await fresh(); await action.click(); assert.match(await objective.textContent(), /Deliver to/); };
    await check('pickup is reachable on foot, by car, and by bicycle', async () => {
      await place(pickup.x, pickup.z + 16, 'person');
      await page.waitForTimeout(500);
      await page.screenshot({ path: join(output, 'pickup-sign.png') });
      for (const mode of ['person', 'car', 'cyclist']) { await fresh(mode); assert.equal(await action.isEnabled(), true, mode); }
    });
    await check('keyboard pickup, repeat suppression, explicit completion, and result dismissal', async () => {
      await fresh(); await page.keyboard.press('p');
      assert.match(await objective.textContent(), /Deliver to Downtown Library/);
      await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', repeat: true })));
      await place(library.x, library.z); assert.equal(await result.textContent(), '');
      await page.keyboard.press('p'); assert.match(await result.textContent(), /Delivered to Downtown Library/);
      await checkMarkers(pickup);
      await page.screenshot({ path: join(output, 'completed.png') });
      await page.keyboard.press('p'); assert.match(await action.textContent(), /Start delivery/);
    });
    await check('all five orders rotate and accept roadside handoffs by car, bicycle and foot', async () => {
      assert.deepEqual(destinations.map(d => d.id), ['downtown-library', 'michigan-union', 'rackham', 'michigan-stadium', 'gallup-park']);
      // Start each final approach outside the zone, on the adjacent road or parking aisle.
      const approaches = [[241, 200], [633, 485], [865, -79], [-157, 1426], [3870, 257]];
      for (const mode of ['car', 'cyclist', 'person']) {
        await fresh(mode);
        for (const [i, stop] of destinations.entries()) {
          await place(pickup.x, pickup.z, mode); await action.click();
          assert.equal(await objective.textContent(), 'Deliver to ' + stop.name);
          await checkMarkers(stop);
          assert.ok((await page.locator('.delivery-description').textContent()).includes(stop.order));
          await place(...approaches[i], mode);
          assert.equal(await action.isEnabled(), false, 'Approach must start outside ' + stop.name);
          const arrival = await page.evaluate(({ stop, mode }) => {
            const t = window.__missionTest, cm = t.cm, e = cm.getActiveEntity();
            const step = () => {
              if (mode === 'car') cm.updateCar(1 / 60);
              else if (mode === 'cyclist') cm.updateCyclist(1 / 60);
              else cm.updatePerson(1 / 60);
            };
            cm.setTouchInput('forward', 0.5);
            for (let i = 0; i < 1800 && Math.hypot(e.position.x - stop.x, e.position.z - stop.z) > 6; i++) {
              e.heading = Math.atan2(stop.x - e.position.x, stop.z - e.position.z);
              step();
            }
            cm.resetInput();
            if (mode !== 'person') cm.setTouchInput('up', 1);
            for (let i = 0; i < 180; i++) step();
            cm.resetInput();
            t.delivery.update();
            return { x: e.position.x, z: e.position.z, hint: document.querySelector('.delivery-hint').textContent };
          }, { stop, mode });
          assert.ok(await action.isEnabled(), mode + ' at ' + stop.name + ': ' + JSON.stringify(arrival));
          await action.click(); assert.ok((await result.textContent()).includes('Delivered to ' + stop.name));
          await action.click();
        }
      }
    });
    await check('reverse, sideways slide, airborne, and wrong-floor actions are rejected', async () => {
      await active(); await place(library.x, library.z);
      for (const patch of [{ speed: -10 }, { speed: 0, vx: 8 }, { speed: 0, vz: 8 }, { airborne: true }]) {
        const text = await page.evaluate(patch => {
          const t = window.__missionTest, e = t.cm.getActiveEntity(), before = {};
          for (const key of Object.keys(patch)) { before[key] = e[key]; e[key] = patch[key]; }
          document.querySelector('[data-delivery="action"]').dispatchEvent(new MouseEvent('click'));
          const text = document.querySelector('.delivery-result').textContent;
          Object.assign(e, before); return text;
        }, patch);
        assert.equal(text, '');
      }
      const text = await page.evaluate(() => {
        const t = window.__missionTest, e = t.cm.getActiveEntity(), y = e.position.y; e.position.y += 6;
        document.querySelector('[data-delivery="action"]').dispatchEvent(new MouseEvent('click'));
        const text = document.querySelector('.delivery-result').textContent; e.position.y = y; return text;
      }); assert.equal(text, '');
    });
    await check('blocked activity rejects direct button and keyboard actions', async () => {
      await fresh();
      const text = await page.evaluate(() => {
        const t = window.__missionTest; t.cm.entities.person.golf = {};
        document.querySelector('[data-delivery="action"]').dispatchEvent(new MouseEvent('click'));
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }));
        const text = document.querySelector('.delivery-objective').textContent;
        t.cm.entities.person.golf = null; return text;
      }); assert.match(text, /Pick up/);
      await page.waitForTimeout(100);
      await page.locator('#btn-reset').click(); await page.keyboard.press('p');
      assert.match(await objective.textContent(), /Pick up/);
      await page.keyboard.press('Escape');
    });
    await check('typing and modifier shortcuts do not start a mission', async () => {
      await fresh();
      await page.evaluate(() => { const el = document.createElement('input'); el.id = 'delivery-test-input'; document.body.appendChild(el); el.style.cssText = 'position:fixed;top:450px;z-index:200'; el.focus(); });
      await page.keyboard.press('p'); assert.match(await objective.textContent(), /Pick up/);
      await page.evaluate(() => document.getElementById('delivery-test-input').remove());
      await page.keyboard.press('Shift+p'); assert.match(await objective.textContent(), /Pick up/);
      await page.keyboard.press('Control+p'); assert.match(await objective.textContent(), /Pick up/);
    });
    await check('map browsing advances timer; clearing GPS keeps the delivery objective', async () => {
      await active(); await page.waitForTimeout(1200);
      const before = await page.locator('.delivery-progress').textContent();
      await page.evaluate(() => { window.__missionTest.map.waypoint = { name: 'My stop', x: -700, z: 130 }; });
      await page.locator('[data-delivery="find"]').click();
      assert.equal(await page.evaluate(() => window.__missionTest.map.waypoint?.name), 'My stop'); await page.waitForTimeout(1500);
      assert.equal(await page.locator('#delivery-panel').isVisible(), false);
      assert.equal(await page.evaluate(() => window.__missionTest.map.deliveryObjective.id), 'downtown-library');
      const routeFits = await page.evaluate(() => {
        const { map } = window.__missionTest, { w, h } = map.fullSize();
        return map.deliveryRoute.every(point =>
          Math.abs(point.x - map.viewCenterX) * map.viewZoom < w / 2 &&
          Math.abs(point.z - map.viewCenterZ) * map.viewZoom < h / 2);
      });
      assert.ok(routeFits, 'The player and the whole delivery route should fit on the map');
      await page.screenshot({ path: join(output, 'map.png') });
      await page.evaluate(() => { const t = window.__missionTest; t.map.waypoint = null; t.map.toggleFullMap(false); });
      await page.waitForTimeout(100); assert.notEqual(await page.locator('.delivery-progress').textContent(), before);
      assert.match(await objective.textContent(), /Deliver to/);
    });
    await check('local car exit retains order; teleport, distant shortcut, and unsupported transport cancel', async () => {
      await active();
      await page.evaluate(() => { const t = window.__missionTest; t.getInOrOut(); t.delivery.update(); });
      assert.match(await objective.textContent(), /Deliver to/);
      await page.evaluate(() => window.__missionTest.teleportTo(195, 190)); assert.match(await result.textContent(), /teleported/);
      await active(); await page.evaluate(() => { const t = window.__missionTest; t.cm.entities.cyclist.position.set(3912, t.groundHeight(3912, 520), 520); t.travelBy('cyclist'); });
      assert.match(await result.textContent(), /travel shortcut/);
      await active(); await page.evaluate(() => { const t = window.__missionTest; t.cm.setMode('helicopter'); t.delivery.update(); });
      assert.match(await result.textContent(), /unsupported transport/);
    });
    await check('manual cancellation retains reason and supports another order', async () => {
      await active(); await page.locator('[data-delivery="cancel"]').click();
      assert.match(await result.textContent(), /canceled by you/); await page.waitForTimeout(200);
      assert.match(await result.textContent(), /canceled by you/); await action.click(); await action.click();
      assert.match(await objective.textContent(), /Deliver to/);
    });
    await check('desktop layouts keep mission actions visible and inside viewport', async () => {
      for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 1024, height: 768 }]) {
        await page.setViewportSize(size); await page.waitForTimeout(150);
        const rect = await page.locator('#delivery-panel').boundingBox();
        assert.ok(rect && rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= size.width && rect.y + rect.height <= size.height);
        await page.screenshot({ path: join(output, `layout-${size.width}.png`) });
      }
      await page.setViewportSize({ width: 1440, height: 900 });
    });
    await check('repeated mission transitions do not add world meshes or duplicate panels', async () => {
      await fresh();
      const counts = await page.evaluate(() => {
        const t = window.__missionTest, before = t.scene.children.length;
        for (let i = 0; i < 30; i++) {
          document.querySelector('[data-delivery="action"]').dispatchEvent(new MouseEvent('click'));
          t.delivery.cancel('Repeated lifecycle check');
          document.querySelector('[data-delivery="action"]').dispatchEvent(new MouseEvent('click'));
        }
        return { before, after: t.scene.children.length, panels: document.querySelectorAll('#delivery-panel').length,
          markers: t.scene.children.filter(e => e.name === 'DeliveryObjective').length };
      }); assert.equal(counts.before, counts.after); assert.equal(counts.panels, 1); assert.equal(counts.markers, 1);
    });
    await check('game reset clears mission/result; browser reload does not restore an order', async () => {
      await active(); await page.evaluate(() => window.__missionTest.resetGame());
      assert.equal(await result.textContent(), ''); assert.match(await action.textContent(), /Start delivery/);
      await active(); await page.reload(); await loaded();
      assert.equal(await result.textContent(), ''); assert.match(await action.textContent(), /Start delivery/);
    });
    if (process.env.DELIVERY_TEST_TRAVERSE === '1') await check('five continuous round trips and a new delivery cycle', async () => {
      await page.evaluate(() => window.__missionTest.resetGame());
      await page.keyboard.press('f');
      await page.waitForFunction(() => window.__missionTest.cm.activeMode === 'person');
      // Fast-forward the actual walking controller using fixed simulation steps between browser frames.
      // The game owns translation, terrain, and collisions. Only steering and forward input are supplied.
      const walk = async (stop, screenshot) => {
        await page.locator('[data-delivery="find"]').click();
        const route = await page.evaluate(() => window.__missionTest.map.deliveryRoute.slice(1));
        assert.deepEqual(route.at(-1), { x: stop.x, z: stop.z });
        if (screenshot) {
          await page.waitForTimeout(500);
          await page.screenshot({ path: join(output, screenshot + '-route.png') });
        }
        await page.keyboard.press('Escape');
        await page.locator('#delivery-panel').waitFor({ state: 'visible', timeout: 5000 });
        let next = 0;
        const deadline = Date.now() + 120000;
        while (next < route.length) {
          assert.ok(Date.now() < deadline, 'Timed out walking to ' + stop.name);
          const state = await page.evaluate(({ route, next }) => {
            const { cm } = window.__missionTest, e = cm.getActiveEntity(), dt = 1 / 60;
            const startX = e.position.x, startZ = e.position.z, first = next;
            cm.setTouchInput('forward', 1);
            try {
              for (let i = 0; i < 600 && next < route.length; i++) {
                const target = route[next], dx = target.x - e.position.x, dz = target.z - e.position.z;
                // Stop in the travel lane within the 12 m zone, without walking into curbside parking.
                const tolerance = next === route.length - 1 ? 9 : 1.5;
                if (Math.hypot(dx, dz) < tolerance) { next++; continue; }
                e.heading = Math.atan2(dx, dz); cm.updatePerson(dt);
              }
            } finally { cm.resetInput(); }
            return { next, moved: next > first || Math.hypot(e.position.x - startX, e.position.z - startZ) > 1,
              x: e.position.x, z: e.position.z };
          }, { route, next });
          assert.ok(state.moved, 'Walking route to ' + stop.name + ' obstructed at ' + JSON.stringify(state) + ' heading to ' + JSON.stringify(route[state.next]));
          next = state.next;
          await page.evaluate(() => new Promise(requestAnimationFrame));
        }
        await page.evaluate(() => {
          const { cm, delivery } = window.__missionTest;
          for (let i = 0; i < 90; i++) cm.updatePerson(1 / 60);
          delivery.update();
        });
        assert.equal(await action.isEnabled(), true, 'Stopped at ' + stop.name);
      };
      await walk(pickup, 'spawn');
      console.log('Reached pickup from the starting car on Main Street');
      for (const [i, stop] of destinations.entries()) {
        await action.click(); assert.equal(await objective.textContent(), 'Deliver to ' + stop.name);
        await walk(stop);
        if (i === 0) {
          await page.waitForTimeout(600);
          await page.screenshot({ path: join(output, 'library-arrival.png') });
        }
        await action.click();
        assert.equal(await page.evaluate(() => window.__missionTest.map.deliveryRoute), null);
        assert.ok((await result.textContent()).includes('Delivered to ' + stop.name));
        console.log('Completed continuous trip to', stop.name);
        await action.click();
        await walk(pickup, 'return-' + stop.id);
        console.log('Returned to pickup from', stop.name);
      }
      await page.keyboard.press('p');
      assert.equal(await objective.textContent(), 'Deliver to ' + library.name);
    });
    await check('disposing the feature removes its panel and world marker', async () => {
      await page.evaluate(() => window.__missionTest.delivery.dispose());
      assert.equal(await page.locator('#delivery-panel').count(), 0);
      assert.equal(await page.evaluate(() => window.__missionTest.scene.children.filter(e => ['DeliveryObjective', 'DeliverySign'].includes(e.name)).length), 0);
      await page.keyboard.press('p'); await page.waitForTimeout(100);
    });
    assert.deepEqual(errors, []); console.log('PASS no uncaught browser errors');
  } catch (e) {
    if (page) { await page.screenshot({ path: join(output, 'failure.png') }).catch(() => {}); console.error('Loading status:', await page.locator('#loading-status').textContent().catch(() => 'unavailable')); }
    throw e;
  } finally {
    writeFileSync(join(output, 'report.json'), JSON.stringify({ checks, errors, networkFailures, consoleErrors }, null, 2));
    console.log('Browser artifacts:', output); await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
