// Run the fixed DJ opening through the shared dialog and the game's controller adapter.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (const method of ['keyboard', 'touch', 'gamepad']) {
      const page = await browser.newPage({ hasTouch: method === 'touch' });
      await page.route('**/input-fixture', route => route.fulfill({
        contentType: 'text/html',
        body: '<dialog id="campus-dialog"><h2></h2><button class="campus-close">Close</button><main class="campus-body"></main></dialog>'
      }));
      await page.goto((process.env.TEST_ORIGIN || 'http://localhost:8000') + '/input-fixture');
      await page.evaluate(async () => {
        const [{ createCampusUI }, { openParty }, { createProgress }, { GamepadControls }, { BUTTON }] = await Promise.all([
          import('/js/campus-ui.js'), import('/js/campus-social.js'), import('/js/campus-progress.js'),
          import('/js/gamepad-controls.js'), import('/lamp-game.js')
        ]);
        const progress = createProgress(null);
        progress.complete('ricks-chat');
        progress.buy('connections');
        let beat = 0;
        const stop = { name: 'Booth', open: ctx => openParty(ctx, () => [1, 3, 2][beat++ % 3]) };
        const ui = createCampusUI({ progress, activities: [stop], hour: () => 23, soundOn: () => false,
          setModal() {}, syncPins() {} });
        const pad = new GamepadControls({ clearGamepadInput() {} }, {}, { onCampusInput: edges => ui.pad(edges) });
        window.pressPad = key => {
          for (const down of [0, BUTTON[key], 0]) {
            pad.supply({ down, lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0 });
            pad.update(1 / 60);
          }
        };
        ui.activity(stop);
      });
      if (method === 'touch') await page.getByText('Start set').tap();
      else if (method === 'keyboard') await page.getByText('Start set').press('Enter');
      else await page.evaluate(() => pressPad('A'));
      await page.getByText(/Your turn/).waitFor();
      if (method === 'gamepad') {
        await page.evaluate(() => ['A', 'RIGHT', 'RIGHT', 'A', 'LEFT', 'A'].forEach(pressPad));
      } else {
        for (const key of ['1', '3', '2']) {
          if (method === 'touch') await page.locator('[data-pad="' + key + '"]').tap();
          else await page.keyboard.press(key);
        }
      }
      assert.equal(await page.getByText('Personal best · 1/6 rounds').count(), 1);
      console.log('PASS ·', method, 'muted 1–3–2; best 1');
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
