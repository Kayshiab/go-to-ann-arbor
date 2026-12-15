// Quests: goals that send the player across town and know when they are done (QUESTS.md). A quest is a list of
// stops, each a landmark's id from city-config.js with the radius within which it counts. A stop is reached on the
// ground: flying over it doesn't count. While one is on, a panel under the street signs says which stop and how far,
// and the stop is the GPS route. The quest on and the ones finished are saved (`quests`), so a reload keeps them.
// Picked from the toolbar's Quests list (key J). No teleporting: a player who is suddenly far from where they just
// were has the quest cancelled. Nor does teleporting there first and then starting pay: a stop counts only once
// the player has been outside its radius since it was set, so one they are already at asks them to go and come back.
import { log, save, load } from '../lamp-game.js';
import { LANDMARKS } from './city-config.js';
import { groundHeight } from './terrain.js';

const QUESTS = {
  campus: { name: 'Campus Welcome', stops: [
    { id: 'diag', radius: 40 },
    { id: 'burton', radius: 40 },
    { id: 'union', radius: 50 } // (a big building: its point is in the middle of it)
  ] },
  gameDay: { name: 'Game Day', stops: [
    { id: 'union', radius: 50 },
    { id: 'yost', radius: 60 },
    { id: 'stadium', radius: 150 } // (the bowl's outer wall is about 130 m from its middle)
  ] },
  river: { name: 'Down the River', stops: [
    { id: 'kerrytown', radius: 50 },
    { id: 'cascades', radius: 50 },
    { id: 'gallup', radius: 50 }
  ] }
};
const MAX_HEIGHT = 5; // metres over the ground
// metres moved between two frames that can only be a jump (Teleport, the travel keys, Reset): the fastest thing
// driven covers a few metres a frame, and taking a vehicle that's near moves the player 40 m at most
const JUMP = 50;

const away = (m) => {
  const feet = m * 3.281;
  return feet < 1000 ? `${Math.round(feet / 10) * 10} ft` : `${(m / 1609.34).toFixed(1)} mi`;
};

export class QuestSystem {
  // `setRoute(to)` sets the GPS route to { x, z, name }; `clearRoute(to)` removes it if it is still the one to `to`.
  // `panel` is the HUD's quest card and `list` the popover the quests are picked from (index.html).
  constructor({ notice, setRoute, clearRoute, panel, list }) {
    this.notice = notice;
    this.setRoute = setRoute;
    this.clearRoute = clearRoute;
    this.panel = panel;
    this.list = list;
    this.title = panel.querySelector('.quest-title');
    this.step = panel.querySelector('.quest-step');
    const quit = panel.querySelector('.quest-quit');
    // (the click mustn't leave the button focused: Space, the handbrake, would press it again)
    quit.onmousedown = (e) => e.preventDefault();
    quit.onclick = () => this.quit();
    this.active = null; // { id, stop }
    this.done = load('quests')?.done ?? []; // ids of the quests finished
    this.route = null; // the GPS route's end, as set for the stop
    this.shown = '';
    this.last = null; // where the player was last frame, while a quest is on
    this.left = false; // whether the player has been outside the stop's radius since it was set
    panel.classList.add('hidden');
    this.fill();
  }

  // The list's rows: each quest's name, its stops or how it stands, and a check mark once finished
  fill() {
    const heading = document.createElement('div');
    heading.className = 'pop-title';
    heading.textContent = 'Quests';
    const rows = Object.entries(QUESTS).map(([id, quest]) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'pop-item';
      row.dataset.quest = id;
      const name = document.createElement('span');
      name.className = 'pop-name';
      name.textContent = this.done.includes(id) ? `✓ ${quest.name}` : quest.name;
      const sub = document.createElement('span');
      sub.className = 'pop-sub';
      sub.textContent = this.active?.id === id ? 'In progress' : `${quest.stops.length} stops`;
      row.append(name, sub);
      row.onclick = () => {
        this.list.hidePopover();
        if (this.active?.id !== id) this.start(id); // (the one on carries on rather than starting over)
      };
      return row;
    });
    this.list.replaceChildren(heading, ...rows);
  }

  // The stop being headed for, with its landmark's name and place
  target() {
    if (!this.active) return null;
    const stop = QUESTS[this.active.id].stops[this.active.stop];
    const place = LANDMARKS.find((l) => l.id === stop.id);
    return place ? { ...stop, name: place.short, x: place.x, z: place.z } : null;
  }

  start(id) {
    if (!QUESTS[id]) return false;
    this.drop();
    this.active = { id, stop: 0 };
    const to = this.head();
    this.keep();
    log(`[quest] started ${id}: ${to?.name} at ${to?.x.toFixed(0)}, ${to?.z.toFixed(0)}`);
    this.notice(`${QUESTS[id].name}: go to ${to?.name}`, 4);
    return true;
  }

  // `position`: the player's, or their vehicle's
  update(position) {
    const to = this.target();
    if (!to) return;
    const jumped = this.last && Math.hypot(position.x - this.last.x, position.z - this.last.z) > JUMP;
    if (jumped) return this.cancel();
    this.last = { x: position.x, z: position.z };
    const distance = Math.hypot(position.x - to.x, position.z - to.z);
    if (distance > to.radius) this.left = true;
    this.show(to, distance);
    if (distance > to.radius || !this.left) return;
    if (position.y - groundHeight(position.x, position.z) > MAX_HEIGHT) return;
    const quest = QUESTS[this.active.id];
    log(`[quest] reached ${to.name}`);
    if (++this.active.stop < quest.stops.length) {
      this.notice(`Reached ${to.name}. Next: ${this.head().name}`, 4);
      this.keep();
    } else {
      if (!this.done.includes(this.active.id)) this.done.push(this.active.id);
      this.drop();
      this.keep();
      this.notice(`Quest complete: ${quest.name}`, 5);
    }
  }

  quit() {
    if (!this.active) return;
    log(`[quest] quit ${this.active.id}`);
    this.notice(`Quit: ${QUESTS[this.active.id].name}`, 3);
    this.drop();
    this.keep();
  }

  cancel() {
    log(`[quest] cancelled ${this.active.id}: the player jumped`);
    this.notice(`Quest cancelled: no teleporting during ${QUESTS[this.active.id].name}`, 5);
    this.drop();
    this.keep();
  }

  // The GPS route to the stop being headed for
  head() {
    const to = this.target();
    this.left = false;
    if (to) this.setRoute(this.route = { x: to.x, z: to.z, name: to.name });
    return to;
  }

  // No quest on any more: its route and card go
  drop() {
    if (this.route) this.clearRoute(this.route);
    this.route = this.active = this.last = null;
    this.shown = '';
    this.panel.classList.add('hidden');
  }

  show(to, distance) {
    const quest = QUESTS[this.active.id];
    const how = !this.left && distance <= to.radius ? 'move away and come back' : away(distance);
    const step = `Stop ${this.active.stop + 1} of ${quest.stops.length} · ${to.name} · ${how}`;
    if (step === this.shown) return;
    this.shown = step;
    this.title.textContent = quest.name;
    this.step.textContent = step;
    this.panel.classList.remove('hidden');
  }

  keep() {
    save('quests', { active: this.active, done: this.done });
    this.fill();
  }

  // The quest that was on at the last close (or before a change of the code), taken up again at its stop: called
  // once the map is there to take its route
  resume() {
    const s = load('quests')?.active;
    if (s && QUESTS[s.id]?.stops[s.stop]) { this.active = { ...s }; this.head(); this.fill(); }
  }
}
