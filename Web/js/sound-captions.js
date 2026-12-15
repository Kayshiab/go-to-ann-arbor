const SOUNDS = Object.freeze({
  arc: ['Electrical sparks', 2], backup: ['Vehicle reversing alarm', 2],
  bell: ['Bicycle bell', 2], bells: ['Burton Tower bells', 2, 4200],
  buschime: ['Bus stop chime', 3], caw: ['Crow cawing', 0],
  chatter: ['Animal chatter', 0], chirp: ['Birds chirping', 0],
  clang: ['Metal clanging', 1], coo: ['Pigeon cooing', 0],
  crash: ['Crash', 3], creak: ['Creaking', 0],
  crossing: ['Rail crossing bells', 3], door: ['Vehicle door', 1],
  fence: ['Fence rattling', 1], flick: ['Impact', 1],
  footstep: ['Footsteps', 0], hawk: ['Hawk calling', 0],
  hiss: ['Animal hissing', 0], honk: ['Geese honking', 0],
  horn: ['Car horn', 3], paddle: ['Paddling', 0],
  plunge: ['Splash into water', 2], pop: ['Exhaust popping', 1],
  quack: ['Ducks quacking', 0], scrape: ['Scraping metal', 1],
  shout: ['Person shouting', 3], signal: ['Pedestrian crossing signal', 2],
  siren: ['Emergency siren', 3], skid: ['Tires squealing', 2],
  snort: ['Animal snorting', 0], splash: ['Water splashing', 1],
  talk: ['People talking', 1], thud: ['Thud', 1],
  trainhorn: ['Train horn', 3, 3600], vent: ['Hissing gas', 2],
  whup: ['Impact', 1], wingbeat: ['Wings flapping', 0]
});

const MAX_LINES = 3;
const MIN_TIME = 2400;

export class SoundCaptions {
  constructor(region, button, enabled) {
    this.region = region;
    this.button = button;
    this.listener = null;
    this.lines = new Map();
    this.setEnabled(enabled);
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    this.button?.setAttribute('aria-pressed', String(this.enabled));
    if (!this.enabled) this.clear();
  }

  clear() {
    this.lines.clear();
    this.region?.replaceChildren();
  }

  update(position, now = performance.now()) {
    if (!this.enabled) return;
    if (this.listener && Math.hypot(position.x - this.listener.x, position.y - this.listener.y, position.z - this.listener.z) > 60) this.clear();
    if (!this.listener) this.listener = { x: 0, y: 0, z: 0 };
    this.listener.x = position.x;
    this.listener.y = position.y;
    this.listener.z = position.z;
    this.expire(now);
  }

  expire(now) {
    for (const [kind, line] of this.lines) {
      if (line.until > now) continue;
      line.el.remove();
      this.lines.delete(kind);
    }
  }

  sound(kind, source, range, { text, now = performance.now() } = {}) {
    if (!this.enabled || !this.region || document.hidden || !Object.hasOwn(SOUNDS, kind)) return;
    if (source && this.listener &&
      Math.hypot(source.x - this.listener.x, (source.y ?? this.listener.y) - this.listener.y, source.z - this.listener.z) > range) return;
    const [label, priority, duration = MIN_TIME] = SOUNDS[kind];
    this.expire(now);
    const prior = this.lines.get(kind);
    if (prior) {
      prior.until = now + duration;
      return;
    }
    if (this.lines.size >= MAX_LINES) {
      let weakest = null;
      for (const line of this.lines.values()) {
        if (!weakest || line.priority < weakest.priority) weakest = line;
      }
      if (weakest.priority > priority) return;
      weakest.el.remove();
      this.lines.delete(weakest.kind);
    }
    const el = document.createElement('div');
    el.className = 'sound-caption';
    el.textContent = text ? `[${label}] ${text}` : `[${label}]`;
    this.region.appendChild(el);
    this.lines.set(kind, { el, kind, priority, until: now + duration });
  }
}
