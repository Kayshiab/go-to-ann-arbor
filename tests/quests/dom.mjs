// A small fake DOM for the quest tests: elements with classes, styles, data, text, children, events and `hidden`,
// looked up by id or by a single class or id selector. Only what quests.js, quest-fight.js and quest-race.js use.

class ClassList {
  constructor() { this.set = new Set(); }
  add(...c) { c.forEach((x) => this.set.add(x)); }
  remove(...c) { c.forEach((x) => this.set.delete(x)); }
  contains(c) { return this.set.has(c); }
  toggle(c, on) { const want = on === undefined ? !this.set.has(c) : !!on; if (want) this.set.add(c); else this.set.delete(c); return want; }
  toString() { return [...this.set].join(' '); }
}

class Style {
  constructor() { this.props = {}; }
  setProperty(k, v) { this.props[k] = String(v); }
  getPropertyValue(k) { return this.props[k] ?? ''; }
}

export class Element extends EventTarget {
  constructor(tag) {
    super();
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.classList = new ClassList();
    this.style = new Style();
    this.dataset = {};
    this.attributes = {};
    this.hidden = false;
    this.disabled = false;
    this._text = '';
    this.id = '';
  }
  get className() { return this.classList.toString(); }
  set className(v) { this.classList = new ClassList(); String(v).split(/\s+/).filter(Boolean).forEach((c) => this.classList.add(c)); }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
  set textContent(v) { this._text = String(v); this.children = []; }
  get childElementCount() { return this.children.length; }
  get firstChild() { return this.children[0] ?? null; }
  get isConnected() { let e = this; while (e.parentNode) e = e.parentNode; return e === document.documentElement; }
  get offsetWidth() { return 100; }
  get outerHTML() { return `<${this.tagName.toLowerCase()} class="${this.className}">${this.textContent}</${this.tagName.toLowerCase()}>`; }
  appendChild(c) { c.remove(); c.parentNode = this; this.children.push(c); return c; }
  append(...cs) { cs.forEach((c) => this.appendChild(c)); }
  prepend(c) { c.remove(); c.parentNode = this; this.children.unshift(c); }
  replaceChildren(...cs) { for (const c of this.children) c.parentNode = null; this.children = []; this._text = ''; cs.forEach((c) => this.appendChild(c)); }
  remove() { if (this.parentNode) { this.parentNode.children = this.parentNode.children.filter((c) => c !== this); this.parentNode = null; } }
  setAttribute(k, v) { this.attributes[k] = String(v); if (k === 'id') this.id = String(v); }
  getAttribute(k) { return this.attributes[k] ?? null; }
  focus() { document.activeElement = this; this.dispatchEvent(new Event('focus')); }
  blur() { if (document.activeElement === this) document.activeElement = null; }
  click() { if (!this.disabled) this.dispatchEvent(new Event('click')); }
  closest() { return null; }
  getBoundingClientRect() { return { top: 700, bottom: 780, left: 400, right: 880, width: 480, height: 80 }; }
  showPopover() {}
  hidePopover() {}
  // a canvas's drawing, for the smoke texture and the confetti
  getContext() {
    const grad = { addColorStop() {} };
    return { createRadialGradient: () => grad, fillRect() {}, clearRect() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, fillStyle: '', globalAlpha: 1 };
  }
  // every element under this one, depth first
  *walk() { for (const c of this.children) { yield c; yield* c.walk(); } }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
  querySelectorAll(sel) {
    // (one tag, id or class, or a run of classes: '.quest-item.active')
    const one = (e) => (sel.startsWith('#') ? e.id === sel.slice(1)
      : sel.startsWith('.') ? sel.slice(1).split('.').every((c) => e.classList.contains(c)) : e.tagName === sel.toUpperCase());
    return [...this.walk()].filter(one);
  }
}

class Document extends EventTarget {
  constructor() {
    super();
    this.documentElement = new Element('html');
    this.body = new Element('body');
    this.documentElement.appendChild(this.body);
    this.activeElement = null;
    this.hidden = false;
  }
  createElement(tag) { return new Element(tag); }
  getElementById(id) { return this.documentElement.querySelector('#' + id); }
  querySelector(sel) { return this.documentElement.querySelector(sel); }
  querySelectorAll(sel) { return this.documentElement.querySelectorAll(sel); }
}

export let document;

// a fresh page with the elements index.html gives the quests
export function resetDocument() {
  document = new Document();
  globalThis.document = document;
  for (const id of ['hud-quest', 'hud-quest-log', 'quests-popover', 'quests-list', 'quest-dialog', 'quest-prompt', 'quest-fight-pad', 'quest-fight-punch', 'quest-fight-parry']) {
    const button = id === 'quest-prompt' || id === 'quest-fight-punch' || id === 'quest-fight-parry';
    const e = document.createElement(button ? 'button' : 'div');
    e.setAttribute('id', id);
    if (['hud-quest', 'quest-dialog', 'quest-prompt', 'quest-fight-pad'].includes(id)) e.hidden = true;
    const parent = id === 'quests-list' ? 'quests-popover' : id === 'quest-fight-punch' || id === 'quest-fight-parry' ? 'quest-fight-pad' : null;
    (parent ? document.getElementById(parent) : document.body).appendChild(e);
  }
  // the bottom-centre controls the fight's health bar and the race's HUD sit over
  const controls = document.createElement('footer');
  controls.className = 'hud-bottom-center';
  document.body.appendChild(controls);
  return document;
}

// the window the modules see: a real EventTarget (so the runtime's listeners attach), the screen's size, and no motion
// preference unless a test asks for one
export function installWindow() {
  const win = new EventTarget();
  const keep = ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'];
  for (const k of keep) win[k] = globalThis[k].bind(globalThis);
  Object.assign(win, { innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, reducedMotion: false });
  win.requestAnimationFrame = (fn) => setTimeout(() => fn(performance.now()), 16);
  win.cancelAnimationFrame = (id) => clearTimeout(id);
  win.matchMedia = (q) => ({ matches: /reduce/.test(q) ? win.reducedMotion : false, addEventListener() {} });
  globalThis.window = win;
  for (const k of ['innerWidth', 'innerHeight', 'devicePixelRatio', 'requestAnimationFrame', 'cancelAnimationFrame', 'matchMedia']) {
    Object.defineProperty(globalThis, k, { get: () => win[k], configurable: true });
  }
  globalThis.self = globalThis;
  globalThis.navigator ??= { userAgent: 'node' };
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  globalThis.location = { search: '', hash: '', href: 'http://localhost/' };
  return win;
}
