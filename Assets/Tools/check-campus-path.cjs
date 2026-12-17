// Serve Web/ and run with Node and Playwright (or set PLAYWRIGHT_MODULE).
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');

async function path(page, fitnessOnly) {
  const dialog = page.locator('#campus-dialog');
  const button = name => dialog.getByRole('button', { name, exact: true });
  const close = () => page.keyboard.press('Escape');
  const tree = () => page.keyboard.press('k');
  const ready = () => page.locator('#loading-overlay.hidden').waitFor({ state: 'attached', timeout: 240000 });
  async function visit(stop) {
    await tree();
    await dialog.locator('.campus-stop').filter({ hasText: stop }).getByRole('button', { name: 'Visit' }).click();
    await page.waitForFunction(name => document.querySelector('#hud-controls-hint').textContent.includes(name), stop);
    console.log('Reached', stop);
    await page.keyboard.press('f');
    await dialog.waitFor();
  }
  async function buy(name) {
    await close();
    await tree();
    await button('Buy ' + name + ' · 1 point').click();
    assert.ok(await button('Purchased · ' + name).isDisabled());
    await close();
  }
  await ready();
  await tree();
  const fresh = await dialog.innerText();
  for (const branch of ['Fitness', 'Academics', 'Social']) assert.ok(fresh.includes(branch + ' · 0 points'));
  assert.ok(!fresh.includes('Hill Street house party'));
  const destination = dialog.locator('.campus-stop').filter({ hasText: 'IMSB workout' });
  await destination.getByRole('button', { name: 'Route' }).click();
  await page.locator('#fullmap-canvas').waitFor();
  await page.keyboard.press('Escape');
  await visit('IMSB workout');
  await button('Squats').click();
  await page.keyboard.press('Enter');
  await close();
  await visit('IMSB workout');
  await button('Squats').click();
  assert.ok((await dialog.innerText()).includes('0/3'));
  for (let i = 0; i < 3; i++) await page.keyboard.press('Enter');
  await buy('Speed');
  await visit('IMSB workout');
  await button('Calf raises').click();
  for (let i = 0; i < 3; i++) await page.keyboard.press('Enter');
  await buy('Strength');
  console.log('PASS · canceled attempt reset, both IMSB sets and purchases');
  if (fitnessOnly) return;
  await visit('East Hall');
  await button('Lower · 310 m').click();
  await button('Right').click();
  await buy('City Scanner');
  await page.locator('#time-midnight').click();
  await visit('Rick’s');
  await button('I know the DJ').click();
  await buy('Connections');
  await visit('Hill Street house party');
  await dialog.evaluate(el => {
    window.campusBeats = [];
    const status = el.querySelector('[aria-live]');
    new MutationObserver(() => {
      const match = status.textContent.match(/^Beat (\d+) of 3 · (\d)/);
      if (match) window.campusBeats[Number(match[1]) - 1] = match[2];
    }).observe(status, { childList: true });
  });
  await button('Start set').click();
  await dialog.getByText(/Your turn/).waitFor();
  const beats = await page.evaluate(() => window.campusBeats);
  assert.equal(beats.length, 3);
  for (const key of beats) await page.keyboard.press(key);
  await dialog.getByText('Personal best · 1/6 rounds').waitFor();
  console.log('PASS · shuttle class, scanner, wristband, night party and DJ pattern', beats);
  await close();
  await page.reload();
  await ready();
  async function verifySaved() {
    await tree();
    for (const name of ['Speed', 'Strength', 'City Scanner', 'Connections']) assert.ok(await button('Purchased · ' + name).isDisabled());
    assert.ok((await dialog.innerText()).includes('DJ best · 1/6 rounds'));
    await close();
  }
  await verifySaved();
  await page.locator('[popovertarget="reset-popover"]').click();
  await page.locator('#reset-confirm').click();
  await verifySaved();
  console.log('PASS · reload and vehicle reset retained four perks and DJ best 1');
  await visit('IMSB workout');
  await button('Squats · completed').click();
  await page.keyboard.press('Enter');
  await page.reload();
  await ready();
  await visit('IMSB workout');
  await button('Squats · completed').click();
  assert.ok((await dialog.innerText()).includes('0/3'));
  console.log('PASS · reload discarded the partial set');
}
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: false });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on('pageerror', e => console.error(e.message));
    page.setDefaultTimeout(35000);
    await page.goto(process.argv[2] || 'http://localhost:8000/?tier=phone');
    try { await path(page, process.argv.includes('--fitness')); }
    catch (e) { console.error(await page.evaluate(() => ({ hud: document.querySelector('#hud-controls-hint').textContent, dialog: document.querySelector('#campus-dialog').innerText }))); throw e; }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
