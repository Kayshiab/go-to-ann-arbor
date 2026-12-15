// Campus Courier in the city (docs/campus-courier-design.md): the round's rules are courier-core.js; this is where it
// meets the player. On foot within 9 m of where the Teleport menu's Michigan Union lands (DISPATCH), with nothing
// else to get into, sit on or board in reach, get-in says Start deliveries; once a round runs, on foot with nothing else in reach, it says Stop
// deliveries. Getting in a car, onto a bike, a tee or a fishing spot always comes first (main.js getInNow,
// getInOrOut). The round keeps running in any mode, its clock fed only by the frame's dt.
// On screen while a round runs: a tag over the stop the parcel is for (its name and how far, like golf's pin tag),
// a line under the view (the parcel, where to, how far, the round's time: golf's line, .courier-line in style.css)
// and, for a few seconds after each delivery, a card with the leg's time and a fact about the building.
import * as THREE from 'three/webgpu';
import { log } from '../lamp-game.js';
import { groundHeight } from './terrain.js';
import { CourierRound, DISPATCH, STOPS, groundDistance, nearDispatch } from './courier-core.js';

const TAG_LIFT = 6; // metres over the ground at the stop where its tag hangs
const CARD_SECS = 7; // seconds a delivery's card stays up (the round's result: twice that)
const _v = new THREE.Vector3();

// 83 s → 1:23
export function clock(secs) {
  const s = Math.max(0, Math.floor(secs));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class CourierPlay {
  constructor({ cm, cameraSystem, notice, onChange }) {
    this.cm = cm;
    this.cameraSystem = cameraSystem;
    this.notice = notice;
    this.onChange = onChange;
    this.round = new CourierRound();
    this.cardTime = 0;
    this.build();
  }

  build() {
    // the tag over the target: its name and distance, an arrow pointing down at it
    const tag = this.tag = document.createElement('div');
    tag.className = 'courier-tag';
    tag.innerHTML = '<span></span><svg width="18" height="12" viewBox="0 0 18 12"><path d="M1 1h16L9 11z" fill="#ffcb05"/></svg>';
    this.tagWords = tag.firstChild;
    // the line under the view, with the delivery card over it
    const line = this.line = document.createElement('div');
    line.className = 'golf-line courier-line';
    line.innerHTML = '<div class="courier-card"><b></b><span></span></div><div class="courier-words"></div>';
    this.card = line.firstChild;
    this.cardHead = this.card.firstChild;
    this.cardFact = this.card.lastChild;
    // (not `this.words`: that would hide the words() method below on every instance)
    this.wordsEl = line.lastChild;
    document.body.append(tag, line);
  }

  get active() { return this.round.running; }

  // What get-in would do for the courier where the person stands: 'start', 'stop' or null. The caller has already
  // found nothing else in reach.
  actionAt(x, z) {
    if (this.round.running) return 'stop';
    return nearDispatch(x, z) ? 'start' : null;
  }

  words(action) {
    return action === 'start' ? 'Start deliveries' : action === 'stop' ? 'Stop deliveries' : '';
  }

  start() {
    const stop = this.round.start();
    log(`[courier] round started at ${DISPATCH.name}: parcel for ${stop.name}`);
    this.hideCard();
    this.notice?.(`Deliveries started · Parcel for ${stop.name}`, 3);
    this.onChange?.();
  }

  quit(words = 'Deliveries stopped') {
    if (!this.round.running) return;
    log(`[courier] round stopped on leg ${this.round.leg + 1} of ${STOPS.length} after ${this.round.elapsed.toFixed(1)} s`);
    this.round.quit();
    this.hideCard();
    this.show();
    if (words) this.notice?.(words, 2.5);
    this.onChange?.();
  }

  showCard(head, fact, secs) {
    this.cardHead.textContent = head;
    this.cardFact.textContent = fact;
    this.card.classList.add('show');
    this.cardTime = secs;
  }

  hideCard() {
    this.cardTime = 0;
    this.card.classList.remove('show');
  }

  update(dt) {
    if (this.cardTime > 0 && (this.cardTime -= dt) <= 0) this.hideCard();
    if (this.round.running) {
      const e = this.round.update(dt, this.cm.getActiveEntity()?.position);
      if (e?.type === 'delivered') {
        log(`[courier] delivered to ${e.stop.name} in ${e.legTime.toFixed(1)} s; next ${e.next.name}`);
        this.showCard(`Delivered to ${e.stop.name} · ${clock(e.legTime)}`, e.stop.fact, CARD_SECS);
      } else if (e?.type === 'finished') {
        log(`[courier] round finished at ${e.stop.name}: ${e.total.toFixed(1)} s against par ${e.par.toFixed(0)} s, ${e.stars} star${e.stars === 1 ? '' : 's'}`);
        this.showCard(`Round complete · ${clock(e.total)} · ${'★'.repeat(e.stars)}${'☆'.repeat(3 - e.stars)}`,
          `Par ${clock(e.par)}. Last stop, ${e.stop.name}: ${e.stop.fact}`, CARD_SECS * 2);
        this.onChange?.();
      }
    }
    this.show();
  }

  // the tag and the line as the round stands this frame
  show() {
    const target = this.round.target, pos = this.cm.getActiveEntity()?.position;
    const on = !!target && !!pos;
    const d = on ? groundDistance(pos, target) : 0;
    if (on) {
      const words = `Parcel ${this.round.leg + 1} of ${STOPS.length} · ${target.name} · ${Math.round(d)} m · ${clock(this.round.elapsed)}`;
      if (this.wordsEl.textContent !== words) this.wordsEl.textContent = words;
    }
    this.wordsEl.style.display = on ? '' : 'none';
    this.line.classList.toggle('show', on || this.cardTime > 0);
    // (player one's half in split screen, as golf's line)
    const mid = document.body.classList.contains('split') ? '25%' : '';
    if (this.line.style.left !== mid) this.line.style.left = mid;
    this.placeTag(on ? target : null, d);
  }

  // the target's tag where the stop is on screen; hidden when it's behind the camera or off the view
  placeTag(target, d) {
    const cam = this.cameraSystem?.camera, el = this.cameraSystem?.domElement;
    if (!target || !cam || !el) { this.tag.style.display = 'none'; return; }
    _v.set(target.x, groundHeight(target.x, target.z) + TAG_LIFT, target.z).project(cam);
    if (!(_v.z < 1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05)) { this.tag.style.display = 'none'; return; }
    const r = this.view();
    this.tag.style.display = 'flex';
    this.tag.style.left = `${r.left + (_v.x + 1) / 2 * r.width}px`;
    this.tag.style.top = `${r.top + (1 - _v.y) / 2 * r.height}px`;
    const words = `${target.name} · ${Math.round(d)} m`;
    if (this.tagWords.textContent !== words) this.tagWords.textContent = words;
  }

  // player one's view on the screen: the whole canvas, or its left half in split screen (as golf-play.js)
  view() {
    const r = this.cameraSystem.domElement.getBoundingClientRect();
    return document.body.classList.contains('split') ? { left: r.left, top: r.top, width: r.width / 2, height: r.height } : r;
  }

  snapshot() { return this.round.snapshot(); }

  restore(s) {
    if (this.round.restore(s)) log(`[courier] round taken up on leg ${this.round.leg + 1} of ${STOPS.length}`);
    this.show();
    this.onChange?.();
  }

  dispose() {
    this.round.quit();
    this.tag.remove();
    this.line.remove();
  }
}
