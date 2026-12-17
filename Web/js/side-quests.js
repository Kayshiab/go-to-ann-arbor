// Side quests and the inventory, in the city (made in main.js, like golf and fishing). The rules are
// side-quests-core.js's; this draws them: a maize beacon where a quest is given, the things to collect floating and
// turning where they lie, a blue beam over where the tracked quest wants you next, a tracker under the toolbar
// (the quest, its step, and how far and which way), the journal (J) and the bag (I), and \\ to use an item.
// In student-features this is the game's one quest journal: the Missions (quest-missions.js) are listed in it too, and
// a quest's reward is cash in the wallet (money.js) rather than points.
// Kept with Lamp's save() as 'sideQuests'.
import * as THREE from 'three/webgpu';
import { hot, save, load } from '../lamp-game.js';
import { TELEPORT_LOCATIONS } from './city-config.js';
import { QuestBook, ITEMS } from './side-quests-core.js';

// The places the quests name: each a few metres on from its teleport arrival (city-config.js), which stands on open,
// reachable ground facing the place, so a beacon or a thing to pick up is in view on arriving, not underfoot
const PLACE_NAMES = {
  library: 'District Library', diag: 'The Diag', hill: 'Hill Auditorium', nickels: 'Nickels Arcade',
  kerrytown: 'Kerrytown', market: 'Farmers Market', union: 'Michigan Union', burton: 'Burton Tower',
  stadium: 'The Big House', amtrak: 'Amtrak Station', cascades: 'Argo Cascades', arb: 'The Arb', gallup: 'Gallup Park'
};
export function questPlaces() {
  const out = {};
  for (const [id, name] of Object.entries(PLACE_NAMES)) {
    const t = TELEPORT_LOCATIONS[id];
    if (t) out[id] = { x: t.x + Math.sin(t.heading || 0) * AHEAD, z: t.z + Math.cos(t.heading || 0) * AHEAD, name };
  }
  return out;
}

const AHEAD = 6;
const MAIZE = 0xffcb05, BLUE = 0x4aa8ff;
const ITEM_COLORS = { book: 0xb03a2e, crate: 0x9a6a3a };
const SAVE_KEY = 'sideQuests';
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const toward = new THREE.Vector3();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class SideQuests {
  // scene; cm: the controller manager (its active entity, and `walkBoost` for coffee); camera: the view, which the
  // tracker's arrow is turned to; groundHeight(x, z); notice(text, secs); chime(pos): a sound for a quest done;
  // blocked(e): the keys aren't ours (typing, the full map); pay(n, why): a reward into the wallet; missions(): the
  // Missions (quest-missions.js), once they're made, listed in the journal; route(to): the GPS route to { x, z, name }
  constructor({ scene, cm, camera = null, groundHeight, notice, chime = () => {}, blocked = () => false,
    pay = () => {}, missions = () => null, route = () => {} }) {
    this.scene = scene;
    this.cm = cm;
    this.camera = camera;
    this.groundHeight = groundHeight;
    this.notice = notice;
    this.chime = chime;
    this.blocked = blocked;
    this.pay = pay;
    this.missions = missions;
    this.route = route;
    // the other quests under way (main.js activeQuestRows), listed with these in the one Active panel and the journal
    this.externals = () => [];
    this.trackedRow = null; // the Active panel's row being followed, by id
    this.current = null; // that row, as last drawn
    this.places = questPlaces();
    // (a save that can't be read at all starts the quests over rather than stopping the city)
    try { this.book = QuestBook.fromJSON(this.places, load(SAVE_KEY)); } catch { this.book = new QuestBook(this.places); }
    this.group = new THREE.Group();
    this.group.name = 'side-quests';
    scene.add(this.group);
    this.markers = new Map(); // key → { obj, x, z, spin }
    this.drawnAt = 0;
    this.groundIn = 0;
    this.notices = []; // [text, secs]: shown one after another, so two at once aren't lost
    this.noticeIn = 0;
    this.boostLeft = 0;
    this.selected = null; // the item U uses, last picked in the bag
    this.offers = [];
    this.pos = { x: 0, z: 0 };
    this.makeLooks();
    this.makeHud();
    this.syncMarkers();
    this.listening = new AbortController();
    window.addEventListener('keydown', (e) => this.onKey(e), { signal: this.listening.signal });
  }

  // gone with this copy of the code (main.js dispose, on a live change): its things out of the scene, its panels off
  // the page, its keys let go, and the walk back to its own pace
  dispose() {
    this.listening.abort();
    this.group.removeFromParent();
    for (const g of Object.values(this.geo)) g.dispose();
    for (const m of Object.values(this.mat)) m.dispose();
    this.elHud.remove();
    this.elPanel.remove();
    this.cm.walkBoost = 1;
  }

  makeLooks() {
    const beam = (color, opacity) => new THREE.MeshBasicNodeMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false });
    const solid = (color) => new THREE.MeshBasicNodeMaterial({ color });
    this.mat = {
      giverBeam: beam(MAIZE, 0.28), giver: solid(MAIZE),
      targetBeam: beam(BLUE, 0.3), pickupBeam: beam(BLUE, 0.22),
      book: solid(ITEM_COLORS.book), crate: solid(ITEM_COLORS.crate)
    };
    this.geo = {
      beam: new THREE.CylinderGeometry(0.7, 0.7, 60, 12, 1, true).translate(0, 30, 0),
      thinBeam: new THREE.CylinderGeometry(0.25, 0.25, 14, 8, 1, true).translate(0, 7, 0),
      gem: new THREE.OctahedronGeometry(0.9),
      book: new THREE.BoxGeometry(0.55, 0.18, 0.75),
      crate: new THREE.BoxGeometry(0.9, 0.6, 0.6)
    };
  }

  // the markers drawn for the book as it stands: made for what's new, dropped for what's gone
  syncMarkers() {
    const want = new Map();
    for (const g of this.book.giversShown()) want.set(`giver:${g.id}`, { kind: 'giver', x: g.x, z: g.z });
    for (const p of this.book.pickupsShown()) want.set(`pickup:${p.id}`, { kind: 'pickup', item: p.item, x: p.x, z: p.z });
    const t = this.trackTarget();
    // (a pickup has its own beam: the target's only for a place)
    if (t && !this.book.pickupsShown().some((p) => p.x === t.x && p.z === t.z)) want.set(`target:${Math.round(t.x)},${Math.round(t.z)}`, { kind: 'target', x: t.x, z: t.z });
    for (const [key, m] of this.markers) {
      if (want.has(key)) continue;
      this.group.remove(m.obj);
      this.markers.delete(key);
    }
    for (const [key, w] of want) {
      if (this.markers.has(key)) continue;
      const obj = new THREE.Group(), y = this.groundHeight(w.x, w.z);
      let spin = null;
      if (w.kind === 'giver') {
        obj.add(new THREE.Mesh(this.geo.beam, this.mat.giverBeam));
        spin = new THREE.Mesh(this.geo.gem, this.mat.giver);
        spin.position.y = 3.2;
        obj.add(spin);
      } else if (w.kind === 'pickup') {
        obj.add(new THREE.Mesh(this.geo.thinBeam, this.mat.pickupBeam));
        spin = new THREE.Mesh(this.geo[w.item] || this.geo.crate, this.mat[w.item] || this.mat.crate);
        spin.position.y = 1.2;
        obj.add(spin);
      } else obj.add(new THREE.Mesh(this.geo.beam, this.mat.targetBeam));
      obj.position.set(w.x, y, w.z);
      this.group.add(obj);
      this.markers.set(key, { obj, x: w.x, z: w.z, spin });
    }
  }

  // each frame: the markers turn, queued notices come up, and the rules run for where the player is
  update(dt, now) {
    const ent = this.cm.getActiveEntity();
    if (!ent) return;
    const p = ent.position, t = now / 1000;
    for (const m of this.markers.values()) if (m.spin) { m.spin.rotation.y = t * 1.6; m.spin.position.y = (m.spin.geometry === this.geo.gem ? 3.2 : 1.2) + Math.sin(t * 2.2) * 0.18; }
    if (this.boostLeft > 0 && (this.boostLeft -= dt) <= 0) { this.cm.walkBoost = 1; this.say('The coffee wore off', 1.6); }
    // the ground streams in after the markers are made: set them on it again now and then
    if ((this.groundIn -= dt) <= 0) {
      this.groundIn = 2;
      for (const m of this.markers.values()) m.obj.position.y = this.groundHeight(m.x, m.z);
    }
    if (this.noticeIn > 0) this.noticeIn -= dt;
    if (this.notices.length && this.noticeIn <= 0) {
      const [text, secs] = this.notices.shift();
      this.notice(text, secs);
      this.noticeIn = secs;
    }
    // the rules each frame (a car at speed can't pass over a pickup between looks), with no change most frames
    this.pos.x = p.x; this.pos.z = p.z;
    // (flying over something isn't reaching it)
    const canPick = p.y - this.groundHeight(p.x, p.z) < 6;
    this.handle(this.book.update(this.pos, canPick));
    // the offers and the tracker four times a second, by the clock
    const clock = performance.now();
    if (clock - this.drawnAt < 250) return;
    this.drawnAt = clock;
    this.offers = this.book.offersAt(this.pos);
    // (the arrow turns with the view, whichever camera it is; with none, with the player)
    if (this.camera) { this.camera.getWorldDirection(toward); this.heading = Math.atan2(toward.x, toward.z); } else this.heading = ent.heading;
    // (the HUD hidden for a clean view: the journal and bag go with it, as the toolbar's popovers do)
    if (!this.elPanel.hidden && document.body.classList.contains('hud-minimized')) this.closePanels();
    // (the beam goes to whichever place is nearest now, as the tracker's arrow does)
    this.syncMarkers();
    this.drawTracker();
    if (this.journalOpen) this.drawJournal();
  }

  // what happened, told: a notice each, saved, and the markers and panels drawn again
  handle(events) {
    if (!events.length) return;
    const say = (text, secs) => this.say(text, secs);
    for (const e of events) {
      const it = ITEMS[e.item];
      if (e.type === 'accepted') say(`Quest accepted: ${e.quest.title}`, 2.4);
      else if (e.type === 'locked') say(e.why, 2);
      else if (e.type === 'picked') say(`${it.icon} Picked up ${it.name}${e.left ? ` · ${e.left} to go` : ''}`, 2);
      else if (e.type === 'delivered') say(`Delivered to ${e.place}`, 2);
      else if (e.type === 'marked') say(`${e.place} visited${e.left ? ` · ${e.left} to go` : ''}`, 2);
      else if (e.type === 'photo') say(e.place ? `📷 Photo of ${e.place}${e.left ? ` · ${e.left} to go` : ''}` : 'Nothing here for the Photo Tour', 2);
      else if (e.type === 'step') say(e.text, 2.6);
      else if (e.type === 'boost') {
        // (a second cup adds its time to what's left of the first)
        this.cm.walkBoost = 1.5;
        this.boostLeft = Math.max(0, this.boostLeft) + e.secs;
        say(`☕ Quicker feet for ${Math.round(this.boostLeft)} s`, 2);
      }
      else if (e.type === 'completed') {
        const got = Object.entries(e.reward.items || {}).map(([k, n]) => `${ITEMS[k].icon} ${ITEMS[k].name}${n > 1 ? ` ×${n}` : ''}`);
        if (e.reward.cash) this.pay(e.reward.cash, `quest: ${e.quest.title}`);
        say(`Quest complete: ${e.quest.title}${e.reward.cash ? ` · +$${e.reward.cash}` : ''}${got.length ? ` · ${got.join(', ')}` : ''}`, 4);
        this.chime(this.cm.getActiveEntity()?.position);
      }
    }
    save(SAVE_KEY, this.book);
    // (a quest just taken is no longer on offer here)
    this.offers = this.book.offersAt(this.here());
    this.syncMarkers();
    this.drawTracker();
    if (this.journalOpen) this.drawJournal();
    if (this.bagOpen) this.drawBag();
  }

  // a notice now, or after the ones before it have had their time
  say(text, secs) {
    if (this.noticeIn > 0 || this.notices.length) this.notices.push([text, secs]);
    else { this.notice(text, secs); this.noticeIn = secs; }
  }

  // where the player is right now (a key can come before the next frame's look)
  here() {
    const p = this.cm.getActiveEntity()?.position;
    if (p) { this.pos.x = p.x; this.pos.z = p.z; }
    return this.pos;
  }

  accept(id) { this.handle(this.book.accept(id, this.here())); }

  // something found outside the quests (the Diag postcard), into the bag: once
  give(item) {
    if (!ITEMS[item] || this.book.has(item)) return;
    this.book.add(item, 1);
    save(SAVE_KEY, this.book);
    if (this.bagOpen) this.drawBag();
  }

  // U: the item picked in the bag, or else the camera while a Photo Tour wants photos, or else a coffee
  useItem(item = this.usable()) {
    if (!item) { this.say('Nothing in your bag to use', 1.6); return; }
    // (coffee quickens the walk: not drunk at the wheel, where it would do nothing)
    if (ITEMS[item].use === 'drink' && this.cm.activeMode !== 'person') { this.say('Get out to drink your coffee', 1.8); return; }
    this.handle(this.book.use(item, this.here()));
  }
  usable() {
    const has = (k) => this.book.has(k) && ITEMS[k].use;
    if (this.selected && has(this.selected)) return this.selected;
    const photo = this.book.active.some((a) => this.book.quest(a.id).steps[a.step].kind === 'photo');
    if (photo && has('camera')) return 'camera';
    return ['coffee', 'camera'].find(has) || null;
  }

  onKey(e) {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || this.blocked(e)) return;
    if (e.code === 'KeyJ') {
      // at a giver, J takes the first quest it can give; elsewhere it opens and closes the journal
      this.offers = this.book.offersAt(this.here());
      const offer = this.offers.find((o) => !o.locked);
      if (offer && !this.journalOpen) { this.accept(offer.quest.id); this.openJournal(); } else this.toggleJournal();
    } else if (e.code === 'KeyI') this.toggleBag();
    else if (e.code === 'Backslash') this.useItem();
    // (Escape that closes a panel does only that: not a flyover's end or a popover's close as well)
    else if (e.code === 'Escape' && !this.elPanel.hidden) { this.closePanels(); e.stopImmediatePropagation(); }
  }

  // The page: the tracker under the toolbar, and the journal and bag panels
  makeHud() {
    this.elHud = document.createElement('div');
    this.elHud.className = 'hud sq-hud';
    this.elTracker = document.createElement('div');
    this.elTracker.className = 'panel sq-tracker';
    this.elHud.appendChild(this.elTracker);
    // (under the top-right toolbar, so the toolbar can wrap without covering it: student-features)
    (document.querySelector('.hud-top-right') || document.body).appendChild(this.elHud);
    this.elTracker.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.dataset.act === 'journal') this.toggleJournal();
      else if (b.dataset.act === 'bag') this.toggleBag();
      else if (b.dataset.act === 'accept') { this.accept(b.dataset.id); this.openJournal(); }
      else if (b.dataset.act === 'trackrow') this.trackRow(b.dataset.id);
    });
    this.elPanel = document.createElement('div');
    this.elPanel.className = 'panel sq-panel';
    this.elPanel.hidden = true;
    document.body.appendChild(this.elPanel);
    this.elPanel.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const { act, id } = b.dataset;
      if (act === 'close') this.closePanels();
      else if (act === 'accept') this.accept(id);
      else if (act === 'track') { this.book.tracked = id; this.trackedRow = `sq:${id}`; save(SAVE_KEY, this.book); this.syncMarkers(); this.drawTracker(); this.drawJournal(); }
      else if (act === 'trackrow') { this.trackRow(id); this.drawJournal(); }
      else if (act === 'use') { this.selected = id; this.useItem(id); }
      else if (act === 'select') { this.selected = id; this.drawBag(); }
      else if (act === 'bag') this.openBag();
      else if (act === 'journal') this.openJournal();
      else if (act === 'mission') { this.closePanels(); this.missions()?.start(id); }
      else if (act === 'mission-stop') { this.closePanels(); this.missions()?.stop(); }
      else if (act === 'route' && this.places[id]) { this.route(this.places[id]); this.say(`Route set to the ${this.places[id].name}`, 2); }
    });
    // (clicks and the wheel on the panels stay on them, not the camera under them)
    for (const ev of ['pointerdown', 'wheel']) this.elPanel.addEventListener(ev, (e) => e.stopPropagation());
    this.elTracker.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.drawTracker();
  }

  // Every quest under way: this book's, then the rest (main.js activeQuestRows: missions, Game Day, the Curse of the
  // Block M, Mural Detective, the Clue Hunt, the walking tour, the lost backpack, an A2 Eats shift, a race). Each a row
  // { id, kicker, title, step, where: { x, z, label } or null }
  activeRows() {
    const b = this.book, rows = [];
    for (const a of b.active) {
      const q = b.quest(a.id), s = q.steps[a.step];
      rows.push({ id: `sq:${a.id}`, sq: a.id, kicker: `Quest · ${b.progress(a)}`, title: q.title, step: s.text });
    }
    try { rows.push(...(this.externals() || [])); } catch { /* (a feature not made yet, early in the start) */ }
    return rows;
  }
  // the row followed: the one picked, else the book's tracked quest, else the first
  trackedOf(rows) {
    return rows.find((r) => r.id === this.trackedRow) || rows.find((r) => r.sq && r.sq === this.book.tracked) || rows[0] || null;
  }
  // where the followed row wants the player: a side quest's nearest spot (QuestBook target), or the row's own place
  trackTarget() {
    const r = this.current;
    if (r && !r.sq) return r.where ? { x: r.where.x, z: r.where.z, label: r.where.label || r.title, dist: Math.hypot(r.where.x - this.pos.x, r.where.z - this.pos.z) } : null;
    return this.book.target(this.pos);
  }
  // a row picked to follow: its GPS route set, a side quest's beam moved to it
  trackRow(id) {
    const r = this.activeRows().find((o) => o.id === id);
    if (!r) return;
    this.trackedRow = id;
    if (r.sq) { this.book.tracked = r.sq; save(SAVE_KEY, this.book); }
    this.current = r;
    const t = this.trackTarget();
    if (t) this.route({ x: t.x, z: t.z, name: t.label });
    this.syncMarkers();
    this.drawTracker();
  }

  drawTracker() {
    const offer = this.offers[0];
    const rows = this.activeRows();
    const tracked = this.current = this.trackedOf(rows);
    const t = this.trackTarget();
    let body = '', where = null;
    if (offer) {
      body = `<div class="sq-kicker">New quest here</div><div class="sq-title">${esc(offer.quest.title)}</div>` +
        (offer.locked ? `<div class="sq-step sq-locked">${esc(offer.locked)}</div>`
          : `<button class="sq-btn sq-primary" data-act="accept" data-id="${offer.quest.id}"><kbd>J</kbd> Accept</button>`);
    }
    // (one row each: the followed one open, with what to do now and which way; the others a line, a click to follow)
    if (rows.length) {
      body += `<div class="sq-active-head">Active${rows.length > 1 ? ` · ${rows.length}` : ''}</div>`;
      for (const r of rows) {
        const on = r === tracked;
        body += `<button type="button" class="sq-arow${on ? ' on' : ''}" data-act="trackrow" data-id="${esc(r.id)}">` +
          `<span class="sq-kicker">${esc(r.kicker)}</span><span class="sq-title">${esc(r.title)}</span>` +
          (on && r.step ? `<span class="sq-step">${esc(r.step)}</span>` : '') +
          (on && t ? '<span class="sq-where"><span class="sq-arrow">↑</span><span class="sq-where-text"></span></span>' : '') + '</button>';
      }
      if (t) where = t;
    }
    const item = this.usable();
    // (the journal and bag have their own toolbar buttons, Quests and Inventory: the tracker shows only while there's
    // something to track or take, and then says how to use what's usable)
    const foot = item && body ? `<div class="sq-buttons"><span class="sq-use"><kbd>\\</kbd> ${ITEMS[item].icon} ${esc(ITEMS[item].name)}</span></div>` : '';
    this.elHud.hidden = !body;
    // (built again only when what it says changes, not as the player moves: a button pressed as it's redrawn would be
    // lost. The distance and the arrow are set in place, so the arrow turns smoothly)
    const html = body + foot;
    if (html !== this.trackerHtml) {
      this.trackerHtml = html;
      this.elTracker.innerHTML = html;
      this.elArrow = this.elTracker.querySelector('.sq-arrow');
      this.elWhere = this.elTracker.querySelector('.sq-where-text');
      this.whereText = this.arrowTurn = null;
    }
    if (!where || !this.elWhere) return;
    const text = `${where.label} · ${this.distText(where.dist)} ${this.compass(where)}`;
    if (text !== this.whereText) { this.whereText = text; this.elWhere.textContent = text; }
    // (the shortest way round from the last turn, so the arrow doesn't spin the long way past 180°)
    const deg = this.arrowDeg(where), last = this.arrowTurn ?? deg;
    const turn = last + ((((deg - last) % 360) + 540) % 360 - 180);
    if (turn !== this.arrowTurn) { this.arrowTurn = turn; this.elArrow.style.transform = `rotate(${turn}deg)`; }
  }
  // which way the target is from the way the player faces (heading 0 faces +z; the left key turns it up), for the arrow
  arrowDeg(t) {
    if (!Number.isFinite(this.heading)) return Math.round(Math.atan2(t.x - this.pos.x, -(t.z - this.pos.z)) * 180 / Math.PI);
    const rel = Math.atan2(t.x - this.pos.x, t.z - this.pos.z) - this.heading;
    return Math.round(-Math.atan2(Math.sin(rel), Math.cos(rel)) * 180 / Math.PI);
  }
  compass(t) {
    // (north is -z, east +x)
    const a = Math.atan2(t.x - this.pos.x, -(t.z - this.pos.z));
    return COMPASS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
  }
  distText(m) { return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`; }

  get journalOpen() { return !this.elPanel.hidden && this.panel === 'journal'; }
  get bagOpen() { return !this.elPanel.hidden && this.panel === 'bag'; }
  openJournal() { this.panel = 'journal'; this.elPanel.hidden = false; this.drawJournal(); }
  openBag() { this.panel = 'bag'; this.elPanel.hidden = false; this.drawBag(); }
  toggleJournal() { if (this.journalOpen) this.closePanels(); else this.openJournal(); }
  toggleBag() { if (this.bagOpen) this.closePanels(); else this.openBag(); }
  closePanels() { this.elPanel.hidden = true; this.panel = null; }

  head(title, other) {
    return `<div class="sq-head"><div class="sq-tabs"><button class="sq-tab${title === 'journal' ? ' on' : ''}" data-act="journal"><kbd>J</kbd> Quests</button>` +
      `<button class="sq-tab${title === 'bag' ? ' on' : ''}" data-act="bag"><kbd>I</kbd> Inventory</button></div>` +
      `<button class="sq-close" data-act="close" aria-label="Close">×</button></div>${other}`;
  }

  drawJournal() {
    const b = this.book;
    let html = '';
    if (this.offers.length) {
      html += '<div class="sq-section">Here</div>';
      for (const { quest: q, locked } of this.offers) {
        html += `<div class="sq-row"><div><div class="sq-title">${esc(q.title)}</div><div class="sq-step">${esc(q.intro)}</div>` +
          `<div class="sq-reward">Reward: ${this.rewardText(q.reward)}</div></div>` +
          (locked ? `<span class="sq-locked">${esc(locked)}</span>` : `<button class="sq-btn sq-primary" data-act="accept" data-id="${q.id}">Accept</button>`) + '</div>';
      }
    }
    html += '<div class="sq-section">Active</div>';
    let others = [];
    try { others = this.externals() || []; } catch { /* (not made yet) */ }
    if (!b.active.length && !others.length) html += '<div class="sq-empty">No quests yet. Take one from a maize beacon (listed below), or start a mission or an activity.</div>';
    for (const r of others) {
      const on = this.current?.id === r.id;
      html += `<div class="sq-row${on ? ' on' : ''}"><div><div class="sq-title">${esc(r.title)} <span class="sq-count">${esc(r.kicker)}</span></div>` +
        `${r.step ? `<div class="sq-step">${esc(r.step)}</div>` : ''}</div>` +
        (on ? '<span class="sq-tracking">Tracking</span>' : `<button class="sq-btn" data-act="trackrow" data-id="${esc(r.id)}">Track</button>`) + '</div>';
    }
    for (const a of b.active) {
      const q = b.quest(a.id), s = q.steps[a.step], on = this.current ? this.current.sq === a.id : a.id === (b.tracked || b.active[0]?.id);
      html += `<div class="sq-row${on ? ' on' : ''}"><div><div class="sq-title">${esc(q.title)} <span class="sq-count">${esc(b.progress(a))}</span></div>` +
        `<div class="sq-step">${esc(s.text)}</div><div class="sq-reward">Reward: ${this.rewardText(q.reward)}</div></div>` +
        (on ? '<span class="sq-tracking">Tracking</span>' : `<button class="sq-btn" data-act="track" data-id="${a.id}">Track</button>`) + '</div>';
    }
    // the Missions (quest-missions.js): each its own play, started and stopped from here
    const m = this.missions();
    if (m) {
      html += '<div class="sq-section">Missions</div>';
      for (const q of m.quests) {
        const d = m.describe(q), active = d.status === 'active';
        html += `<div class="sq-row${active ? ' on' : ''}"><div><div class="sq-title">${esc(q.name)} <span class="sq-type" style="color:${d.type.color}">${esc(d.type.label)}</span></div>` +
          `<div class="sq-step">${esc(d.text)}</div></div>` +
          (active ? `<button class="sq-btn" data-act="mission-stop">Stop</button>`
            : d.startable ? `<button class="sq-btn sq-primary" data-act="mission" data-id="${q.id}">Start</button>` : '') + '</div>';
      }
    }
    // the quests still to take, and where: a route there from here
    const here = new Set(this.offers.map((o) => o.quest.id));
    const elsewhere = [...b.quests.values()].filter((q) => !b.isActive(q.id) && !b.isDone(q.id) && !here.has(q.id) && this.places[q.giver]);
    if (elsewhere.length) {
      html += '<div class="sq-section">To take</div>';
      for (const q of elsewhere) {
        html += `<div class="sq-row"><div><div class="sq-title">${esc(q.title)}</div><div class="sq-step">At the ${esc(this.places[q.giver].name)}'s maize beacon</div>` +
          `<div class="sq-reward">Reward: ${this.rewardText(q.reward)}</div></div><button class="sq-btn" data-act="route" data-id="${q.giver}">Route</button></div>`;
      }
    }
    if (b.completed.length) {
      html += '<div class="sq-section">Completed</div>';
      for (const id of b.completed) html += `<div class="sq-row done"><div class="sq-title">✓ ${esc(b.quest(id).title)}</div></div>`;
    }
    this.setPanel(this.head('journal', `<div class="sq-list">${html}</div>`));
  }

  drawBag() {
    const entries = Object.entries(this.book.inventory);
    const pick = this.usable();
    let html = '';
    if (!entries.length) html = '<div class="sq-empty">Your bag is empty. Quests give you things to collect, and rewards to keep.</div>';
    for (const [k, n] of entries) {
      const it = ITEMS[k];
      html += `<div class="sq-row${it.use ? ' usable' : ''}${k === pick ? ' on' : ''}"${it.use ? ` data-act="select" data-id="${k}"` : ''}>` +
        `<span class="sq-icon">${it.icon}</span><div><div class="sq-title">${esc(it.name)} <span class="sq-count">×${n}</span></div>` +
        `<div class="sq-step">${esc(it.about)}</div></div>` +
        (it.use ? `<button class="sq-btn sq-primary" data-act="use" data-id="${k}">${k === pick ? '<kbd>\\</kbd> ' : ''}${it.use === 'drink' ? 'Drink' : 'Use'}</button>` : '') + '</div>';
    }
    this.setPanel(this.head('bag', `<div class="sq-list">${html}</div>`));
  }

  setPanel(html) { if (html !== this.panelHtml || this.elPanel.dataset.panel !== this.panel) { this.panelHtml = html; this.elPanel.dataset.panel = this.panel; this.elPanel.innerHTML = html; } }

  rewardText(r) {
    const items = Object.entries(r.items || {}).map(([k, n]) => `${ITEMS[k].icon} ${esc(ITEMS[k].name)}${n > 1 ? ` ×${n}` : ''}`);
    return [...(r.cash ? [`$${r.cash}`] : []), ...items].join(' · ');
  }
}

hot(import.meta).accept();
