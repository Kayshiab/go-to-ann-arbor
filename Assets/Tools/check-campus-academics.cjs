// Run against a static server rooted at Web. Instrument only this page's module responses.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function run() {
  const browser = await chromium.launch({ channel: 'chrome', headless: false });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const hooks = {
      'traffic.js': ['  function pursuitTick(dt) {', '  window.sim = {pursuit, player, wanted, step: pursuitTick};\n  function pursuitTick(dt) {'],
      'main.js': ['  mapSystem.workSites =', '  window.game = {cm: controllerManager, map: mapSystem, traffic: trafficSystem};\n  mapSystem.workSites ='],
      'city-map.js': ['function drawPolice(ctx, x, y, r) {', 'function drawPolice(ctx, x, y, r) { window.sample?.markers.push({x, y, edge:false});'],
      'campus-scanner.js': ['  ctx.translate(x, y);', '  window.sample?.markers.push({x, y, edge:true}); ctx.translate(x, y);']
    };
    for (const [name, [from, to]] of Object.entries(hooks)) {
      await page.route('**/js/' + name + '*', async route => {
        const response = await route.fetch();
        const source = await response.text();
        assert.ok(source.includes(from), name + ' observation point');
        await route.fulfill({ response, body: source.replace(from, to) });
      });
    }
    await page.goto((process.env.TEST_ORIGIN || 'http://127.0.0.1:8503') + '/?tier=phone');
    await page.waitForSelector('#loading-overlay.hidden', { state: 'attached', timeout: 180000 });
    const anchor = await page.evaluate(async () => {
      const [{ activities }, { createProgress }] = await Promise.all([
        import('./js/campus-academics.js'), import('./js/campus-progress.js')
      ]);
      const lesson = activities[0];
      game.cm.setMode('person');
      game.cm.teleportActiveTo(lesson.x, lesson.z);
      const p = game.cm.entities.person.position;
      const body = document.createElement('dialog');
      body.id = 'fixture-lesson';
      document.body.append(body);
      body.showModal();
      window.progress = createProgress(localStorage);
      window.openLesson = () => lesson.open({ body, progress });
      window.openLesson();
      return { x: p.x, z: p.z, sidewalk: game.cm.isPointOnSidewalk(p.x, p.z) };
    });
    console.log('Entrance', anchor);
    assert.deepEqual(anchor, { x: 1128, z: 433, sidewalk: true });
    const points = () => page.evaluate(() => progress.points('academics'));
    const answer = label => page.getByRole('button', { name: label, exact: true }).click();
    const feedback = () => page.locator('#fixture-lesson [role=status]').innerText();
    assert.equal(await page.evaluate(() => progress.buy('scanner')), false);
    await answer('Upper · 420 m');
    assert.match(await feedback(), /Compare/);
    await answer('Lower · 310 m');
    assert.equal(await points(), 0);
    await answer('Left');
    assert.match(await feedback(), /arrowhead/);
    const started = Date.now();
    await page.evaluate(() => openLesson());
    await answer('Lower · 310 m');
    await answer('Right');
    assert.match(await feedback(), /Class complete/);
    const seconds = (Date.now() - started) / 1000;
    assert.ok(seconds <= 45);
    assert.equal(await points(), 1);
    await page.evaluate(() => openLesson());
    await answer('Lower · 310 m');
    await answer('Right');
    assert.equal(await points(), 1);
    assert.equal(await page.evaluate(() => progress.buy('scanner')), true);
    console.log('Lesson Pass, opened to complete in', seconds, 'seconds');
    const result = await page.evaluate(() => {
      document.getElementById('fixture-lesson').close();
      const { cm, map, traffic } = game;
      const { player, pursuit, wanted, step } = sim;
      const pos = cm.entities.person.position;
      const ctx = map.miniCtx, fillText = ctx.fillText.bind(ctx);
      ctx.fillText = (word, ...args) => {
        if (window.sample && /^(Waypoint ·|Escape in)/.test(word)) sample.labels.push(word);
        fillText(word, ...args);
      };
      const read = () => {
        window.sample = { labels: [], markers: [] };
        map.setPursuer(traffic.pursuer());
        map.renderMinimap();
        const data = sample;
        window.sample = null;
        return data;
      };
      cm.campusProgress = progress;
      const turn = {x:pos.x+100,z:pos.z};
      map.waypoint = {x:turn.x,z:turn.z+100};
      map.routeFor = () => [pos, turn, map.waypoint];
      const distance = [read().labels];
      pos.x += 40;
      distance.push(read().labels);
      map.waypoint = null;
      distance.push(read().labels);
      Object.assign(player, {x:pos.x,z:pos.z,active:false,police:false,vx:10,vz:0});
      const unit = dx => ({x:pos.x+dx,z:pos.z,ay:0,edge:{},v0:1});
      function begin(kind) {
        traffic.resetPolice();
        wanted.offence(kind, traffic.clock, { seen:true });
        Object.assign(pursuit, { state:'chase', since:traffic.clock, hidden:0, fled:false });
      }
      begin('red');
      pursuit.units.push(unit(50), unit(10000));
      cm.campusProgress = null;
      const locked = read();
      cm.campusProgress = progress;
      pursuit.hidden = 5.8;
      const running = read(), rightEdge = map.miniSize.w * 0.44;
      step(0.25);
      const reset = read();
      traffic.resetPolice();
      const ended = read();
      begin('pedestrian');
      wanted.offence('cop', traffic.clock, {seen:true});
      wanted.offence('cop', traffic.clock + 5, {seen:true});
      for (let i = 1; i <= 6; i++) wanted.offence('cop', traffic.clock + 5 + i, {seen:true, again:0});
      if (wanted.stars < 4) throw new Error('Four-star fixture failed to start');
      pursuit.hidden = 5.8;
      const unavailable = read();
      function finish(equipped) {
        begin('red');
        cm.campusProgress = equipped ? progress : null;
        for (let tick=1; tick<=160; tick++) {
          step(0.25);
          read();
          if (!traffic.chasing) return tick;
        }
        return null;
      }
      const ticks = [finish(false),finish(true)];
      delete map.routeFor;
      return {distance,locked,running,rightEdge,reset,ended,unavailable,ticks};
    });
    console.log(JSON.stringify(result));
    assert.deepEqual(result.distance,[['Waypoint · 200 m'],['Waypoint · 160 m'],[]]);
    assert.equal(result.locked.markers.length, 1);
    assert.equal(result.running.markers.length, 2);
    assert.equal(result.running.markers[1].edge, true);
    assert.ok(Math.abs(result.running.markers[1].x - result.rightEdge) < 0.001);
    assert.deepEqual(result.running.labels, ['Escape in 5 s']);
    assert.deepEqual(result.reset.labels, []);
    assert.deepEqual(result.ended, {labels:[], markers:[]});
    assert.deepEqual(result.unavailable.labels, []);
    assert.deepEqual(result.ticks, [41,41]);
    console.log('Scanner Pass');
    const initial = await page.evaluate(() => {
      const { cm, map } = game;
      cm.setMode('car');
      const p = cm.getActiveEntity().position;
      map.waypoint = { x:p.x + 250, z:p.z + 50, name:'Drive fixture' };
      return { x:p.x, z:p.z };
    });
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(({x,z}) => {
        const p = game.cm.getActiveEntity().position;
        return Math.hypot(x - p.x, z - p.z) > 2 && game.map.route?.pts.length > 1;
      }, initial, {timeout:30000});
    } finally {
      await page.keyboard.up('w');
    }
    if (process.env.CAPTURE_PREFIX) await page.screenshot({path:process.env.CAPTURE_PREFIX + '-route.png'});
    await page.evaluate(() => sim.wanted.offence('crash', game.traffic.clock, { seen:true }));
    await page.waitForFunction(() => game.traffic.chasing && game.traffic.pursuers.length > 0);
    if (process.env.CAPTURE_PREFIX) await page.screenshot({path:process.env.CAPTURE_PREFIX + '-chase.png'});
    console.log('Drive Pass', await page.evaluate(({x,z}) => {
      const p = game.cm.getActiveEntity().position;
      return { movedMetres: Math.hypot(x - p.x, z - p.z), routePoints:game.map.route.pts.length,
        activePursuers:game.traffic.pursuers.length };
    }, initial));
  } finally {
    await browser.close();
  }
}
run().catch(err => { console.error(err); process.exitCode=1; });
