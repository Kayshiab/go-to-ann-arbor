import { polygonContains } from './building-collision.js';
import { groundHeight } from './terrain.js';

// Lamp: a shift at work, watched (jobs.js, DESIGN.md). The player is taken into the shop's room behind its glass
// (shop-interiors.js draws it there: the same bay, FLOOR_Y over the building's ground, as deep as the building lets
// it) and held out of walking (controllers.js person.working). They work on their own: busy at one station, then
// walking over to the other, arms at it (PersonRig.hold and aim). The camera stands on the sidewalk looking in through
// the window (cameraSystem.override). A bar shows the time left and what's earned; Esc or the button leaves early.
// Where the building is too shallow for a room, they work at the shopfront instead.

const FLOOR_Y = 0.23, MIN_ROOM = 2.4, MAX_ROOM = 6;
const WALK = 1.3; // m/s between the stations
const AT_STATION = [4, 7]; // seconds at each, from-to

function createWorkShift({ cm, cameraSystem }) {
  let on = null, hud = null, keyFn = null;
  const person = () => cm.entities.person;

  // the room behind the shop's front: its depth (0 where there's none to stand in), floor, and the stations
  function roomOf(shop) {
    const nx = shop.uz, nz = -shop.ux; // into the building
    let depth = 0;
    if (shop.polygon) {
      for (let d = 0.5; d <= MAX_ROOM; d += 0.25) {
        if (!polygonContains(shop.polygon, shop.x + nx * d, shop.z + nz * d)) break;
        depth = d;
      }
    }
    const inside = depth - 0.3 >= MIN_ROOM;
    const d = inside ? Math.min(3.2, Math.max(1.6, (depth - 0.3) * 0.55)) : -1.1;
    const half = Math.min(1.8, (shop.width || 7.5) * 0.25);
    const ground = shop.ground ?? groundHeight(shop.x, shop.z);
    const floor = inside ? ground + FLOOR_Y : null;
    const station = (a) => ({ x: shop.x + shop.ux * a + nx * d, z: shop.z + shop.uz * a + nz * d });
    return { nx, nz, d, inside, floor, ground, stations: [station(-half), station(half)] };
  }

  function showHud(job) {
    hud?.remove();
    hud = document.createElement('div');
    hud.className = 'work-hud panel';
    const title = document.createElement('div');
    title.className = 'wh-title';
    title.textContent = `${job.title} · ${job.name}`;
    const bar = document.createElement('div');
    bar.className = 'wh-bar';
    const fill = document.createElement('div');
    fill.className = 'wh-fill';
    bar.append(fill);
    const info = document.createElement('div');
    info.className = 'wh-info';
    const leave = document.createElement('button');
    leave.type = 'button';
    leave.className = 'wh-leave';
    leave.textContent = 'Leave early (Esc)';
    leave.addEventListener('click', () => stop(true));
    hud.append(title, bar, info, leave);
    document.body.appendChild(hud);
    return { fill, info };
  }

  // `job` { title, name }, `shop` (shop-types.js shopFrontAt), `secs` long; `onTick(i)` every `tick` s (returns what's
  // been earned, to show), `onEnd(early)` when it's over
  function start({ job, shop, secs, tick, onTick, onEnd }) {
    stop(null);
    const p = person(), room = roomOf(shop);
    const floor = room.floor ?? cm.personFloor(room.stations[0].x, room.stations[0].z);
    on = { job, shop, room, secs, tick, onTick, onEnd, t: 0, next: tick, earned: 0, at: 0, stay: AT_STATION[0], walking: false };
    p.working = { floor };
    p.speed = 0;
    p.position.set(room.stations[0].x, floor, room.stations[0].z);
    p.heading = Math.atan2(room.nx, room.nz);
    p.rig.placed = false;
    cm.keysSuspended = true;
    cm.resetInput?.();
    // (from the sidewalk, in through the window at them)
    const out = room.inside ? 3.6 : 6;
    const camAt = { x: shop.x - room.nx * out, y: floor + 1.9, z: shop.z - room.nz * out };
    const lookAt = { x: shop.x + room.nx * room.d, y: floor + 1.1, z: shop.z + room.nz * room.d };
    on.cam = (dt, pos, look) => { pos.set(camAt.x, camAt.y, camAt.z); look.set(lookAt.x, lookAt.y, lookAt.z); return 4; };
    cameraSystem.override = on.cam;
    on.ui = showHud(job);
    keyFn = (e) => { if (e.code === 'Escape') { e.stopPropagation(); e.preventDefault(); stop(true); } };
    window.addEventListener('keydown', keyFn, true);
  }

  // over: `early` true for leaving, false for a full shift, null to just let go (a reset, a citation)
  function stop(early) {
    if (!on) return;
    const s = on;
    on = null;
    if (keyFn) window.removeEventListener('keydown', keyFn, true);
    keyFn = null;
    hud?.remove();
    hud = null;
    const p = person();
    p.working = null;
    p.rig.hold = 0;
    p.rig.aim = 0;
    if (cameraSystem.override === s.cam) { cameraSystem.override = null; cameraSystem.followEntity = null; }
    cm.keysSuspended = false;
    cm.resetInput?.();
    // back out on the sidewalk in front of the shop, facing the street
    const x = s.shop.x - s.room.nx * 1.6, z = s.shop.z - s.room.nz * 1.6;
    p.position.set(x, cm.personFloor(x, z), z);
    p.heading = Math.atan2(-s.room.nx, -s.room.nz);
    p.speed = 0;
    p.rig.placed = false;
    if (early !== null) s.onEnd?.(early);
  }

  function update(dt) {
    if (!on) return;
    const p = person(), s = on;
    if (cm.activeMode !== 'person') { stop(null); return; }
    s.t += dt;
    if (s.t >= s.next) { s.next += s.tick; s.earned = s.onTick?.() ?? s.earned; }
    if (s.t >= s.secs) { stop(false); return; }
    s.ui.fill.style.width = `${Math.min(100, s.t / s.secs * 100)}%`;
    s.ui.info.textContent = `${Math.ceil(s.secs - s.t)} s left · $${s.earned} earned`;

    // at a station: busy with the hands; then over to the other one
    const target = s.room.stations[s.at];
    if (s.walking) {
      const dx = target.x - p.position.x, dz = target.z - p.position.z, d = Math.hypot(dx, dz);
      if (d < 0.08) { s.walking = false; s.stay = AT_STATION[0] + Math.random() * (AT_STATION[1] - AT_STATION[0]); }
      else {
        const step = Math.min(d, WALK * dt);
        p.position.x += dx / d * step;
        p.position.z += dz / d * step;
        p.heading = Math.atan2(dx, dz);
        p.speed = WALK;
      }
      p.rig.hold = 0;
      p.rig.aim = 0;
    } else {
      p.speed = 0;
      // (facing into the shop, away from the window: the camera sees them at it over their shoulder)
      const face = Math.atan2(s.room.nx, s.room.nz);
      p.heading += Math.atan2(Math.sin(face - p.heading), Math.cos(face - p.heading)) * Math.min(1, dt * 6);
      p.rig.hold = 0.55 + 0.45 * Math.sin(s.t * 5.2);
      p.rig.aim = 0.25 + 0.25 * Math.sin(s.t * 3.1 + 1.3);
      if ((s.stay -= dt) <= 0) { s.at = 1 - s.at; s.walking = true; }
    }
    p.position.y = p.working.floor;
  }

  return { start, stop, update, get active() { return !!on; } };
}

export { createWorkShift };
