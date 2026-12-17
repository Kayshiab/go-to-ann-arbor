import * as THREE from 'three/webgpu';
import { load, save } from '../lamp-game.js';
import { townTime } from './town-clock.js';
import { createMichiganGameDayStadium, scoreAtHour, allHourAtSeconds, playAtHour, GAME_DAY_PLAYS } from './michigan-game-day-stadium.js';
import { PersonCrowd, PERSON_STYLE, gameDayRig, disposeGameDayCrowd } from './michigan-game-day-people.js';
import { GAME_DAY_ACTIVITIES, GAME_DAY_ACTIVITY_LAYOUTS, GAME_DAY_PROJECTILE_MS,
  gameDayResultColor, gameDayProjectilePose, startGameDayActivity, gameDayActivityMeter,
  pressGameDayActivity, tickGameDayActivity } from './michigan-game-day-activities.js';

// Pioneer uses the open southwest corner of W Stadium Blvd and S Main St; the other checkpoints use mapped parking.
const STOPS = [
  { id: 'pioneer', name: 'Pioneer High School', x: -192, z: 1758, tents: [[-18, -10], [10, -10]] },
  { id: 'golf', name: 'U-M Golf Course', x: 425.2, z: 1829.4, tents: [[-12, 14], [6, 16]] },
  { id: 'burns', name: 'Burns Park', x: 1785, z: 1588, tents: [[-34, -13], [-53, 6]] }
];
const SAVE_KEY = 'michiganGameDay';
const BLUE = 0x00274c, MAIZE = 0xffcb05;
const ANI = { x: -180, z: 1470 }; // open ground west of the stadium, off S Main St and Potter Ave
export const MICHIGAN_CAR_LOOK = Object.freeze({ kind: 'sports', hex: BLUE, style: 7, nos: true });
export const isMichiganRewardLook = (look) => look?.kind === MICHIGAN_CAR_LOOK.kind
  && look.hex === BLUE && (look.style & 7) === 7;
export const defaultPaintAfterGameDayReset = (look) => isMichiganRewardLook(look)
  ? { ...look, hex: MAIZE, style: 0 } : null;

export function gameDayPhase(hour) {
  if (hour < 9) return 'upcoming';
  if (hour < 12) return 'pregame';
  if (hour < 15.5) return 'live';
  return 'final';
}
export function gameDayPreviewHour(mode, elapsedSeconds, autoHour) {
  if (mode === 'all') return allHourAtSeconds(elapsedSeconds);
  if (mode === 'pregame') return 11;
  if (mode === 'live') return Math.min(16, 12 + Math.max(0, elapsedSeconds) / 50 * 3.5);
  if (mode === 'final') return 16;
  return autoHour;
}

export function createMichiganGameDay({ scene, groundHeight, getPlayer, getPerson, onReward, onResetReward, onNotice }) {
  const group = new THREE.Group();
  group.name = 'MichiganGameDayTailgates';
  scene.add(group);
  const geometries = new Set(), materials = new Set(), textures = new Set();
  const geometry = (g) => { geometries.add(g); return g; };
  const material = (hex) => { const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.92 }); materials.add(m); return m; };
  const blue = material(BLUE), maize = material(MAIZE), white = material(0xe9e9df);
  const pole = geometry(new THREE.CylinderGeometry(0.075, 0.075, 2.7, 6));
  const roof = geometry(new THREE.ConeGeometry(5.5, 2.1, 4));
  const ring = geometry(new THREE.TorusGeometry(4.5, 0.19, 5, 32));
  const standRing = geometry(new THREE.TorusGeometry(.48, .06, 5, 24));
  const standGreen = material(0x49c878);
  const beacon = geometry(new THREE.CylinderGeometry(0.13, 0.2, 2.2, 6));
  const cap = geometry(new THREE.SphereGeometry(0.37, 8, 6));
  const dummy = new THREE.Object3D();
  const furnitureBoxes = [], furnitureCups = [], furnitureFood = [], fanSpecs = [];
  const projectiles = new Map(), grillPatties = [], grillColors = [];
  const box = (x, y, z, sx, sy, sz, color) => furnitureBoxes.push({ x, y, z, sx, sy, sz, color });
  const cup = (x, y, z, color) => furnitureCups.push({ x, y, z, sx: 0.13, sy: 0.23, sz: 0.13, color });
  const food = (x, y, z, color) => furnitureFood.push({ x, y, z, sx: 0.25, sy: 0.1, sz: 0.2, color });

  function mesh(g, m, x, y, z, parent = group) {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  }
  function worldLabel(parent, title, x, y, z, width = 16) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#00274c'; ctx.fillRect(10, 12, 1004, 232);
    ctx.strokeStyle = '#ffcb05'; ctx.lineWidth = 16; ctx.strokeRect(18, 20, 988, 216);
    ctx.fillStyle = '#ffcb05'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 106px system-ui'; ctx.fillText(title, 512, 130, 940);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    textures.add(texture);
    const sign = new THREE.Sprite(new THREE.SpriteNodeMaterial({ map: texture, transparent: true,
      depthTest: true, depthWrite: false, fog: false }));
    materials.add(sign.material);
    sign.position.set(x, y, z);
    sign.scale.set(width, width / 4, 1);
    parent.add(sign);
  }
  function groundLabel(parent, title, x, z) {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#00274c'; ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#ffcb05'; ctx.lineWidth = 8; ctx.strokeRect(5, 5, 502, 118);
    ctx.fillStyle = '#ffcb05'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 57px system-ui'; ctx.fillText(title, 256, 64, 475);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace; textures.add(texture);
    const mat = new THREE.MeshBasicNodeMaterial({ map: texture, side: THREE.DoubleSide,
      depthWrite: false });
    materials.add(mat);
    const sign = mesh(geometry(new THREE.PlaneGeometry(2.8, .7)), mat,
      x, groundHeight(x, z) + .045, z, parent);
    sign.rotation.x = -Math.PI / 2;
  }
  function tent(parent, x, z, accent) {
    const y = groundHeight(x, z);
    const canopy = mesh(roof, accent ? maize : blue, x, y + 3.65, z, parent);
    canopy.rotation.y = Math.PI / 4;
    for (const dx of [-3.35, 3.35]) for (const dz of [-3.35, 3.35]) {
      mesh(pole, white, x + dx, groundHeight(x + dx, z + dz) + 1.35, z + dz, parent);
    }
    const trim = accent ? BLUE : MAIZE;
    for (const side of [-1, 1]) {
      box(x, y + 2.77, z + side * 3.5, 7.1, .3, .18, trim);
      box(x + side * 3.5, y + 2.77, z, .18, .3, 7.1, trim);
    }
    // Furniture remains inside the four tent legs, leaving a clear path to the checkpoint.
    box(x, y + .9, z, 2.15, .1, 1.05, 0xe4dac3);
    for (const dx of [-.85, .85]) for (const dz of [-.38, .38])
      box(x + dx, groundHeight(x + dx, z + dz) + .43, z + dz, .09, .86, .09, 0x666365);
    for (const dx of [-1.75, 1.75]) {
      box(x + dx, groundHeight(x + dx, z + .2) + .45, z + .2, .58, .11, .58, accent ? BLUE : MAIZE);
      box(x + dx, groundHeight(x + dx, z + .48) + .8, z + .48, .58, .72, .1, accent ? BLUE : MAIZE);
      for (const dz of [-.02, .42]) box(x + dx, groundHeight(x + dx, z + dz) + .23, z + dz, .07, .45, .07, 0x303d49);
    }
    box(x + 2.35, groundHeight(x + 2.35, z - 2.2) + .38, z - 2.2, .95, .76, .65, accent ? 0xc7e3ed : 0x276593);
    box(x + 2.35, groundHeight(x + 2.35, z - 2.2) + .79, z - 2.2, 1, .08, .7, 0xf4f1e7);
    for (const dx of [-.6, 0, .6]) cup(x + dx, y + 1.04, z - .18, [0xffcb05, 0xffffff, 0x00274c][Math.round((dx + .6) / .6)]);
    food(x - .35, y + 1.03, z + .22, 0xa75c25);
    food(x + .25, y + 1.03, z + .22, 0xd4a640);
  }
  function activityStation(site, stop) {
    const layout = GAME_DAY_ACTIVITY_LAYOUTS[stop.id];
    const stand = { x: stop.x + layout.stand[0], z: stop.z + layout.stand[1] };
    const target = { x: stop.x + layout.target[0], z: stop.z + layout.target[1] };
    const x = target.x, z = target.z, y = groundHeight(x, z);
    const mark = mesh(standRing, standGreen, stand.x, groundHeight(stand.x, stand.z) + .07, stand.z, site);
    mark.name = `GameDayStandHere:${stop.id}`;
    mark.rotation.x = Math.PI / 2;
    groundLabel(site, 'STAND HERE · E', stand.x, stand.z - 1.05);
    const addProjectile = (projectile) => {
      const trail = new THREE.InstancedMesh(geometry(new THREE.SphereGeometry(.075, 5, 3)), material(0xffffff), 12);
      projectile.name = `GameDayProjectile:${stop.id}`;
      trail.name = `GameDayTrail:${stop.id}`;
      trail.setColorAt(0, new THREE.Color(0x49c878));
      trail.instanceColor.needsUpdate = true;
      trail.instanceMatrix.setUsage?.(THREE.DynamicDrawUsage);
      trail.count = 0;
      trail.visible = false;
      trail.frustumCulled = false;
      site.add(trail);
      projectiles.set(stop.id, { mesh: projectile, trail, stand, target, lastThrowAt: -Infinity });
    };
    if (stop.id === 'pioneer') {
      const board = mesh(geometry(new THREE.BoxGeometry(1.45, .14, 2.3)), maize, x, y + .26, z, site);
      board.rotation.x = -.12;
      const hole = mesh(geometry(new THREE.TorusGeometry(.22, .05, 6, 16)), material(0x171d27), x, y + .42, z + .52, site);
      hole.rotation.x = Math.PI / 2;
      const bag = mesh(geometry(new THREE.BoxGeometry(.26, .1, .26)), material(BLUE), x, y + 1.3, z - 4, site);
      bag.visible = false; addProjectile(bag);
    } else if (stop.id === 'golf') {
      mesh(geometry(new THREE.CylinderGeometry(.075, .075, 2.4, 6)), white, x, y + 1.2, z + .25, site);
      mesh(geometry(new THREE.BoxGeometry(2.2, 2.2, .14)), blue, x, y + 2.1, z, site);
      mesh(geometry(new THREE.TorusGeometry(.76, .1, 6, 20)), maize, x, y + 2.1, z - .12, site);
      const ball = mesh(geometry(new THREE.SphereGeometry(.22, 8, 5)), material(0x774421), x, y + 1.3, z - 4, site);
      ball.scale.set(.75, .75, 1.3);
      ball.visible = false; addProjectile(ball);
    } else {
      mesh(geometry(new THREE.BoxGeometry(2.3, .7, 1.2)), material(0x343b42), x, y + .65, z, site);
      mesh(geometry(new THREE.BoxGeometry(2.45, .09, 1.35)), material(0x161c21), x, y + 1.05, z, site);
      for (const dx of [-.6, 0, .6]) {
        const patty = mesh(geometry(new THREE.SphereGeometry(.24, 6, 4)), material(0x89512e), x + dx, y + 1.16, z, site);
        patty.scale.set(1, .3, 1);
        grillPatties.push({ mesh: patty, baseY: y + 1.16 });
      }
    }
  }
  for (const [index, stop] of STOPS.entries()) {
    const site = new THREE.Group();
    site.name = `Tailgate ${stop.name}`;
    group.add(site);
    worldLabel(site, `${stop.name.toUpperCase()} TAILGATE`, stop.x, groundHeight(stop.x, stop.z) + 7.2, stop.z);
    activityStation(site, stop);
    for (const [i, [dx, dz]] of stop.tents.entries()) tent(site, stop.x + dx, stop.z + dz, i === 1);
    const y = groundHeight(stop.x, stop.z);
    const checkpoint = mesh(ring, maize, stop.x, y + 0.16, stop.z, site);
    checkpoint.rotation.x = Math.PI / 2;
    for (const side of [-1, 1]) {
      const x = stop.x + side * 6.2, py = groundHeight(x, stop.z);
      mesh(beacon, blue, x, py + 1.1, stop.z, site);
      mesh(cap, maize, x, py + 2.3, stop.z, site);
    }
    for (const [tentIndex, [tx, tz]] of stop.tents.entries())
      for (const [fanIndex, [fx, fz]] of [[-3, -2], [-3, 2], [3, 2], [0, 3], [3, -.5]].entries())
        fanSpecs.push({ x: stop.x + tx + fx, z: stop.z + tz + fz,
          seed: 100 + index * 20 + tentIndex * 6 + fanIndex, yaw: (fanIndex * 2.3) % (Math.PI * 2) });
    fanSpecs.push({ x: stop.x + 2, z: stop.z + 2, seed: 170 + index, yaw: Math.PI }); // checkpoint greeter
  }

  function batchProps(items, g) {
    const props = new THREE.InstancedMesh(geometry(g), material(0xffffff), items.length);
    for (const [i, item] of items.entries()) {
      dummy.position.set(item.x, item.y, item.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(item.sx, item.sy, item.sz);
      dummy.updateMatrix();
      props.setMatrixAt(i, dummy.matrix);
      props.setColorAt(i, new THREE.Color(item.color));
    }
    props.instanceMatrix.needsUpdate = true;
    props.instanceColor.needsUpdate = true;
    props.castShadow = false;
    group.add(props);
  }
  batchProps(furnitureBoxes, new THREE.BoxGeometry(1, 1, 1));
  batchProps(furnitureCups, new THREE.CylinderGeometry(1, 1, 1, 6));
  batchProps(furnitureFood, new THREE.SphereGeometry(1, 6, 4));
  const tailgatePeople = new PersonCrowd(fanSpecs.length, { detail: 1, castShadow: false });
  tailgatePeople.begin();
  for (const spec of fanSpecs) tailgatePeople.add(gameDayRig(spec.seed, spec.x, spec.z, spec.yaw,
    groundHeight, PERSON_STYLE.MAIZE_BLUE + PERSON_STYLE.CASUAL));
  tailgatePeople.end();
  tailgatePeople.meshes.forEach((m) => group.add(m));

  // Ani uses the same character builder as the town's pedestrians and stays after tailgates close.
  const ani = new THREE.Group();
  ani.name = 'Ani';
  scene.add(ani);
  const aniPerson = new PersonCrowd(1, { detail: 1, castShadow: false });
  aniPerson.begin();
  aniPerson.add(gameDayRig(77, ANI.x, ANI.z, Math.PI / 2, groundHeight, PERSON_STYLE.MAIZE_BLUE + PERSON_STYLE.CASUAL));
  aniPerson.end();
  aniPerson.meshes.forEach((m) => ani.add(m));
  worldLabel(ani, 'ANI · GAME DAY', ANI.x, groundHeight(ANI.x, ANI.z) + 4.2, ANI.z, 10);
  const stadium = createMichiganGameDayStadium(scene);

  const saved = load(SAVE_KEY);
  const valid = new Set(STOPS.map((s) => s.id));
  const visited = new Set((saved?.version === 1 || saved?.version === 2) && Array.isArray(saved.visited)
    ? saved.visited.filter((id) => valid.has(id)) : []);
  let unlocked = saved?.version === 2 && saved.unlocked === true;
  const saveQuest = () => save(SAVE_KEY, { version: 2, visited: [...visited], unlocked });
  const panel = document.getElementById('game-day-hud');
  const phaseText = document.getElementById('game-day-phase');
  const scorePanel = document.getElementById('game-day-scoreboard');
  const scoreStatus = document.getElementById('game-day-score-status');
  const scoreText = document.getElementById('game-day-score');
  const playText = document.getElementById('game-day-play');
  const countText = document.getElementById('game-day-count');
  const nextText = document.getElementById('game-day-next');
  const activityPanel = document.getElementById('game-day-activity');
  const activityTitle = document.getElementById('game-day-activity-title');
  const activityHelp = document.getElementById('game-day-activity-help');
  const activityStatus = document.getElementById('game-day-activity-status');
  const activityMeter = document.getElementById('game-day-activity-meter-fill');
  const preview = document.getElementById('game-day-preview');
  const resetButton = document.getElementById('game-day-reset');
  const resetConfirm = document.getElementById('game-day-reset-confirm');
  const resetYes = document.getElementById('game-day-reset-yes');
  const resetCancel = document.getElementById('game-day-reset-cancel');
  const rows = STOPS.map((stop) => document.querySelector(`[data-game-day-stop="${stop.id}"]`));
  let override = preview?.value || 'auto';
  let phase = null, eventHour = 0, clockHour = 0, realMinuteKey = -1;
  let shownScore = -1, shownMinute = -1, shownPlay = -1, shownAction = '', nearAni = false, confirmingReset = false, previewDirty = false;
  let previewStartedAt = performance.now();
  let activity = null, activityPaintAt = -Infinity, shownActivityStop = null;
  const resetBlocked = new Set();
  function setConfirmingReset(on) {
    confirmingReset = on;
    if (resetConfirm) resetConfirm.hidden = !on;
    resetButton?.setAttribute('aria-expanded', String(on));
  }
  const onPreview = () => { override = preview.value; previewStartedAt = performance.now(); previewDirty = true; setConfirmingReset(false); };
  const onReset = () => {
    if (override !== 'all') return;
    setConfirmingReset(true);
    resetYes?.focus();
  };
  const onCancelReset = () => { setConfirmingReset(false); resetButton?.focus(); };
  const onConfirmReset = () => {
    if (override !== 'all' || !confirmingReset) return;
    visited.clear();
    unlocked = false;
    resetBlocked.clear();
    const at = getPlayer()?.position;
    if (at) for (const stop of STOPS) {
      if (Math.hypot(at.x - stop.x, at.z - stop.z) <= 4.8) resetBlocked.add(stop.id);
    }
    saveQuest();
    const paintRestored = onResetReward?.();
    setConfirmingReset(false);
    render();
    onNotice?.(paintRestored ? 'Game Day reset · default car paint restored'
      : 'Game Day visits and car unlock cleared', 3);
    resetButton?.focus();
  };
  preview?.addEventListener('change', onPreview);
  resetButton?.addEventListener('click', onReset);
  resetYes?.addEventListener('click', onConfirmReset);
  resetCancel?.addEventListener('click', onCancelReset);
  setConfirmingReset(false);

  function render() {
    const words = { upcoming: 'Starts at 9:00 AM', pregame: 'Pregame · 9:00 AM–noon', live: 'Michigan vs Ohio State · live', final: 'FINAL · Michigan vs Ohio State' };
    const hour = Math.floor(eventHour), minute = Math.floor((eventHour - hour) * 60);
    if (phaseText) phaseText.textContent = override === 'all'
      ? `ALL · ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} · ${words[phase]}` : words[phase];
    if (scorePanel) scorePanel.hidden = phase !== 'live' && phase !== 'final';
    if (scoreStatus) scoreStatus.textContent = phase === 'live' ? 'LIVE' : 'FINAL';
    if (scoreText) scoreText.textContent = `MICHIGAN ${shownScore} · OHIO STATE 0`;
    if (playText) {
      playText.hidden = phase !== 'live';
      if (shownPlay >= 0) playText.textContent = shownAction === 'celebrate'
        ? `Touchdown ${shownPlay + 1}/10 · ${GAME_DAY_PLAYS[shownPlay].name}`
        : shownAction === 'punt' ? 'Ohio State punts · three-and-out'
        : shownAction.startsWith('osu') ? `Ohio State · ${shownAction.slice(3)} down · three-and-out`
          : `Michigan ${shownPlay + 1}/10 · ${GAME_DAY_PLAYS[shownPlay].name}`;
    }
    if (countText) countText.textContent = `${visited.size}/3`;
    rows.forEach((row, i) => {
      if (!row) return;
      const done = visited.has(STOPS[i].id);
      row.classList.toggle('visited', done);
      row.querySelector('.game-day-check').textContent = done ? '✓' : `${i + 1}`;
    });
    if (nextText) {
      let message;
      if (nearAni) message = visited.size < 3 ? 'Ani: visit all three tailgates first'
        : unlocked ? 'Ani: press E to use your Michigan car' : 'Ani: press E to unlock your Michigan car';
      else if (unlocked) message = 'Michigan car unlocked · Ani can restore it near the Big House';
      else if (visited.size === 3) message = 'All stops visited · find Ani near the Big House';
      else if (phase === 'pregame') message = 'Visit each glowing checkpoint on foot or in a vehicle';
      else if (phase === 'upcoming') message = 'Tailgates open at 9:00 AM Ann Arbor time';
      else message = 'Tailgate visits resume at the next pregame';
      nextText.textContent = message;
    }
    if (panel) panel.dataset.phase = phase;
    if (resetButton) resetButton.hidden = override !== 'all';
    if (override !== 'all' && confirmingReset) setConfirmingReset(false);
  }

  function nearbyActivityStop() {
    if (phase !== 'pregame') return null;
    const p = getPerson?.()?.position;
    return p && STOPS.find((stop) => {
      const stand = GAME_DAY_ACTIVITY_LAYOUTS[stop.id].stand;
      return Math.hypot(p.x - stop.x - stand[0], p.z - stop.z - stand[1]) < 2.4
        && Math.abs(p.y - groundHeight(p.x, p.z)) < 2.5;
    }) || null;
  }
  function renderActivity(now, stop = nearbyActivityStop()) {
    if (!activityPanel) return;
    activityPanel.hidden = !stop;
    if (!stop) return;
    const spec = GAME_DAY_ACTIVITIES[stop.id];
    const current = activity?.id === stop.id ? activity : null;
    if (activityTitle) activityTitle.textContent = spec.title;
    if (activityHelp) activityHelp.textContent = spec.help;
    if (activityStatus) activityStatus.textContent = current
      ? `${current.attempts}/3 · ${current.score}/9 points · ${current.feedback}${current.done ? ' · Press E to replay' : ' · Press E'}`
      : 'Press E to start';
    if (activityStatus) activityStatus.style.color = current?.attempts
      ? `#${gameDayResultColor(current.lastPoints).toString(16).padStart(6, '0')}` : '';
    if (activityMeter) activityMeter.style.left = `${Math.round((current && !current.done ? gameDayActivityMeter(current, now) : .5) * 100)}%`;
  }
  function updateProjectile(now) {
    for (const [id, item] of projectiles) {
      const age = now - (activity?.lastThrowAt ?? -Infinity);
      const show = phase === 'pregame' && activity?.id === id && age >= 0 && age < GAME_DAY_PROJECTILE_MS;
      item.mesh.visible = item.trail.visible = !!show;
      if (!show) { item.trail.count = 0; continue; }
      const points = activity.lastPoints;
      if (item.lastThrowAt !== activity.lastThrowAt) {
        item.lastThrowAt = activity.lastThrowAt;
        const color = gameDayResultColor(points);
        item.mesh.material.color.setHex(color);
        const tint = new THREE.Color(color);
        for (let i = 0; i < 12; i++) item.trail.setColorAt(i, tint);
        item.trail.instanceColor.needsUpdate = true;
      }
      const startY = groundHeight(item.stand.x, item.stand.z) + 1.25;
      const targetGround = groundHeight(item.target.x, item.target.z);
      const flight = Math.min(1, age / 900);
      const pose = gameDayProjectilePose(id, item.stand, item.target, points, flight, startY, targetGround);
      if (age > 900) {
        const settle = Math.min(1, (age - 900) / 500);
        if (id === 'pioneer' && points === 3) pose.y -= settle * .8;
        else if (id === 'golf' && points === 3) pose.z += settle * 1.8;
        else pose.y += Math.sin(settle * Math.PI * 2) * .12 * (1 - settle);
      }
      item.mesh.position.set(pose.x, pose.y, pose.z);
      const n = Math.max(1, Math.ceil(flight * 12));
      item.trail.count = n;
      for (let i = 0; i < n; i++) {
        const p = gameDayProjectilePose(id, item.stand, item.target, points,
          n === 1 ? 0 : flight * i / (n - 1), startY, targetGround);
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
        dummy.updateMatrix(); item.trail.setMatrixAt(i, dummy.matrix);
      }
      item.trail.instanceMatrix.needsUpdate = true;
    }
  }
  function updateGrill(now) {
    const cooking = phase === 'pregame' && activity?.id === 'burns' ? activity : null;
    for (let i = 0; i < grillPatties.length; i++) {
      const finished = cooking && i < cooking.attempts ? cooking.results[i] : null;
      const heat = cooking && i === cooking.attempts ? gameDayActivityMeter(cooking, now) : 0;
      const color = finished != null ? gameDayResultColor(finished)
        : heat < .3 ? 0x89512e : heat < .47 ? gameDayResultColor(1)
          : heat < .62 ? gameDayResultColor(3) : heat < .8 ? gameDayResultColor(1) : gameDayResultColor(0);
      const patty = grillPatties[i];
      if (color !== grillColors[i]) { patty.mesh.material.color.setHex(color); grillColors[i] = color; }
      const bounce = cooking && i === cooking.attempts - 1 && now - cooking.lastResultAt < 600
        ? Math.sin(Math.max(0, (now - cooking.lastResultAt) / 600) * Math.PI) : 0;
      patty.mesh.position.y = patty.baseY + bounce * .18;
      patty.mesh.scale.y = .3 + bounce * .12;
    }
  }

  function update() {
    const now = Date.now();
    const perfNow = performance.now();
    let changed = previewDirty;
    previewDirty = false;
    const minuteKey = Math.floor(now / 60000);
    if (minuteKey !== realMinuteKey) {
      realMinuteKey = minuteKey;
      clockHour = townTime('now', now).hour;
    }
    const autoHour = clockHour + (now % 60000) / 3600000;
    eventHour = gameDayPreviewHour(override, (perfNow - previewStartedAt) / 1000, autoHour);
    const next = gameDayPhase(eventHour);
    if (next !== phase) { phase = next; group.visible = phase === 'pregame'; changed = true; }
    const score = scoreAtHour(eventHour);
    if (score !== shownScore) { shownScore = score; changed = true; }
    const minute = Math.floor(eventHour * 60);
    if (override === 'all' && minute !== shownMinute) { shownMinute = minute; changed = true; }
    const play = playAtHour(eventHour);
    const action = play?.phase === 'osu' ? `osu${play.down}` : play?.phase ?? '';
    if ((play?.index ?? -1) !== shownPlay || action !== shownAction) {
      shownPlay = play?.index ?? -1; shownAction = action; changed = true;
    }
    const at = getPlayer();
    stadium.update(eventHour, perfNow / 1000, override === 'final', at?.position);
    if (changed) render();
    const close = personNearAni();
    if (close !== nearAni) { nearAni = close; render(); }
    if (phase !== 'pregame' && activity) activity = null;
    if (activity) activity = tickGameDayActivity(activity, perfNow);
    const activityStop = nearbyActivityStop();
    if (activityStop?.id !== shownActivityStop || perfNow - activityPaintAt >= 100) {
      shownActivityStop = activityStop?.id ?? null;
      activityPaintAt = perfNow;
      renderActivity(perfNow, activityStop);
    }
    updateProjectile(perfNow);
    updateGrill(perfNow);
    if (phase !== 'pregame') return;
    if (!at?.position) return;
    const { x, y, z } = at.position;
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(y)) return;
    for (const stop of STOPS) {
      if (resetBlocked.has(stop.id)) {
        if (Math.hypot(x - stop.x, z - stop.z) > 4.8) resetBlocked.delete(stop.id);
        continue;
      }
      if (visited.has(stop.id) || Math.hypot(x - stop.x, z - stop.z) > 4.8) continue;
      if (Math.abs(y - groundHeight(stop.x, stop.z)) > 3.5) continue;
      visited.add(stop.id);
      saveQuest();
      render();
    }
  }
  function personNearAni() {
    const p = getPerson?.()?.position;
    return !!p && Math.hypot(p.x - ANI.x, p.z - ANI.z) < 3.2
      && Math.abs(p.y - groundHeight(ANI.x, ANI.z)) < 2.5;
  }
  function tryInteract(e) {
    if (personNearAni()) {
      if (e?.repeat) return true;
      if (visited.size < STOPS.length) { onNotice?.('Visit all three tailgates first', 2.5); return true; }
      if (!unlocked) { unlocked = true; saveQuest(); }
      const applied = onReward?.();
      onNotice?.(applied ? 'Michigan car unlocked · maize and blue!' : 'Your Michigan car is already ready', 3);
      render();
      return true;
    }
    const stop = nearbyActivityStop();
    if (!stop) return false;
    if (e?.repeat) return true;
    const now = performance.now();
    activity = !activity || activity.id !== stop.id || activity.done
      ? startGameDayActivity(stop.id, now) : pressGameDayActivity(activity, now);
    renderActivity(now, stop);
    return true;
  }
  update();
  return {
    update,
    tryInteract,
    // how the tailgate quest stands, for the one Active panel (main.js activeQuestRows): visits made, and the next
    // tailgate not yet visited
    get progress() {
      const next = STOPS.find((stop) => !visited.has(stop.id));
      return { visited: visited.size, total: STOPS.length, next: next && { x: next.x, z: next.z, name: next.name } };
    },
    dispose() {
      preview?.removeEventListener('change', onPreview);
      resetButton?.removeEventListener('click', onReset);
      resetYes?.removeEventListener('click', onConfirmReset);
      resetCancel?.removeEventListener('click', onCancelReset);
      group.removeFromParent();
      ani.removeFromParent();
      stadium.dispose();
      disposeGameDayCrowd(tailgatePeople);
      disposeGameDayCrowd(aniPerson);
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    }
  };
}
