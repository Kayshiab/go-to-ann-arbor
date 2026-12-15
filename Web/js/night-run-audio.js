// Kerrytown Night Run's race music and crowd, all made in code: a dark synth / drum-and-bass-leaning street-race track
// at 132 BPM in D minor, as five 8-bar layers that loop together (drums, bass, pad, arp, top), a count-in riser that
// lands on the race's first downbeat, finish and new-best stingers, and the crowd (a murmur loop and cheer bursts).
//
// The synthesis is pure (no Web Audio, nothing from the browser), so it runs and is tested in Node:
// node --test Assets/Tests/night-run-audio.test.mjs. RaceAudio plays it through the game's `sound` (lamp-game.js).
//
// Timing, in samples at 48 kHz (the game plays everything at 48 kHz; a 24 kHz part is drawn up to it, exactly 2x):
//   a 16th = 5454, a beat = 21816 (132.013 BPM), a bar = 87264, the loop = 8 bars = 698112 (14.544 s).
//   The riser's downbeat is sample 144000 = exactly 3.000 s after it starts: three count bars of 1.000 s, one per
//   start light (3, 2, 1), then the impact on GO, where the loop's own first kick lands.
//
// Seamless loops: every note and hit is written into its layer circularly (a tail past the end comes round to the
// start), anything with a filter running across the whole loop is run once over its last part first, so it comes
// into sample 0 as it leaves sample N-1, and every modulation goes a whole number of times round the loop.

export const RATE = 48000;          // the game's rate; the drums, riser and stingers are made at it
export const LOW = 24000;           // bass, pad, arp, top, crowd, cheer: half the time; drawn up to 48 kHz by RaceAudio
export const STEP = 5454;           // a 16th, samples @48 kHz (2727 @24 kHz)
export const BEAT = STEP * 4;       // 21816
export const BAR = BEAT * 4;        // 87264
export const BARS = 8;
export const LOOP = BAR * BARS;     // 698112 samples @48 kHz = 14.544 s
export const BPM = 60 * RATE / BEAT; // 132.0132
export const RISER_LEAD = 3;        // s from the riser's start to its downbeat (the countdown's 3, 2, 1)
export const RISER_DOWNBEAT = RISER_LEAD * RATE; // 144000
export const CROWD_LEN = 6 * LOW;   // the crowd loop: 6.000 s @24 kHz
export const SEED = 0x4b54;
export const MAX_VOICES = 8;
export const MASTER = 0.35;         // the music's volume: its full mix peaks near -12 dBFS under the game's effects
export const LAYERS = ['drums', 'bass', 'pad', 'arp', 'top'];
export const PARTS = [...LAYERS, 'riser', 'finish', 'best', 'crowd', 'cheer'];
// each layer's level in the mix (its buffer peaks at 0.9 of full scale), set so the full mix peaks at 0.70: at
// MASTER 0.35 that's -12.2 dBFS (-14.5 at intensity 0.3, -13.2 at 0.6)
export const MIX = { drums: 0.5, bass: 0.22, pad: 0.32, arp: 0.32, top: 0.36 };
const RISER_VOL = 0.3, STING_VOL = 0.34, CROWD_VOL = 0.3, CHEER_VOL = 0.32, CHEER_GAP = 0.6, CHEERS_AT_ONCE = 2;

const TAU = Math.PI * 2;
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => { const u = clamp01((x - a) / (b - a)); return u * u * (3 - 2 * u); };
// a soft clip, near tanh and cheaper: a rational fit, flat past ±3
function soft(x) { if (x <= -3) return -1; if (x >= 3) return 1; const x2 = x * x; return x * (27 + x2) / (27 + 9 * x2); }
// a sine from a table: sin(2π·ph), ph in cycles (Math.sin is slow enough here to matter, sample by sample)
const TAB = 4096, SINE = new Float32Array(TAB + 1);
for (let i = 0; i <= TAB; i++) SINE[i] = Math.sin(TAU * i / TAB);
function sinc(ph) { const x = (ph - Math.floor(ph)) * TAB, i = x | 0; return SINE[i] + (SINE[i + 1] - SINE[i]) * (x - i); }

// MARK: Building blocks

// a seeded generator, 0 to 1 (mulberry32)
function rng(seed) {
  // the state in a typed array: a 32-bit integer in a plain variable would be boxed afresh on every call
  const st = new Int32Array([seed | 0]);
  return () => {
    const a = (st[0] + 0x6D2B79F5) | 0;
    st[0] = a;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// noise as a function of its index (-1..1): the same at i whenever it's asked, so a loop's warm-up hears what its end does
function hashNoise(i, seed) {
  let h = Math.imul(i ^ seed, 0x9E3779B1);
  h ^= h >>> 16; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16;
  return h / 2147483648;
}
// a state-variable filter (the trapezoidal kind, steady at any cutoff): run(x) gives the low pass, .bp and .hp the rest
class SVF {
  constructor() { this.ic1 = 0.5; this.ic2 = 0.5; this.a1 = 0.5; this.a2 = 0.5; this.a3 = 0.5; this.k = 0.5; this.bp = 0.5; this.hp = 0.5; this.ic1 = this.ic2 = this.bp = this.hp = 0; }
  set(fc, q, sr) {
    const g = Math.tan(Math.PI * Math.min(Math.max(fc, 10), sr * 0.45) / sr), k = 1 / q, a1 = 1 / (1 + g * (g + k));
    this.k = k; this.a1 = a1; this.a2 = g * a1; this.a3 = g * g * a1;
  }
  run(x) {
    const ic1 = this.ic1, ic2 = this.ic2, v3 = x - ic2, v1 = this.a1 * ic1 + this.a2 * v3, v2 = ic2 + this.a2 * ic1 + this.a3 * v3;
    this.ic1 = 2 * v1 - ic1; this.ic2 = 2 * v2 - ic2;
    this.bp = v1; this.hp = x - this.k * v1 - v2;
    return v2;
  }
}
const svf = () => new SVF();
// src added into out from `at`, round the end to the start (a loop)
function stamp(out, src, at, gain = 1) {
  // one loop for both pieces (before and after the wrap): a second loop that rarely runs would have no type
  // feedback when the optimizer gets to it, and throw the optimized code away each time it does
  const N = out.length, L = src.length;
  let j = ((at % N) + N) % N, i = 0;
  while (i < L) {
    const n = Math.min(L - i, N - j);
    for (let k = 0; k < n; k++) out[j + k] += src[i + k] * gain;
    i += n; j = 0;
  }
}
// src added into out from `at`, what runs past the end dropped (a one-shot)
function put(out, src, at, gain = 1) {
  for (let i = 0, j = at; i < src.length && j < out.length; i++, j++) if (j >= 0) out[j] += src[i] * gain;
}
// src multiplied into out from `at`, round the end to the start, as (1 - src): a duck
function duckInto(out, src, at) {
  const N = out.length;
  let j = ((at % N) + N) % N;
  for (let i = 0; i < src.length; i++) { out[j] *= 1 - src[i]; if (++j === N) j = 0; }
}
// a naive saw added into out, n samples from phase ph
function sawInto(out, n, inc, ph, w) {
  for (let i = 0; i < n; i++) { out[i] += (2 * ph - 1) * w; ph += inc; if (ph >= 1) ph -= 1; }
}
// a loop at half the rate drawn up into one at the rate: straight lines between, round the end to the start
function upInto(out, lo) {
  const M = lo.length;
  for (let i = 0; i < M; i++) { const a = lo[i], b = lo[i + 1 === M ? 0 : i + 1]; out[2 * i] += a; out[2 * i + 1] += (a + b) * 0.5; }
}
// a buffer to work in, zeroed, kept between uses (fresh memory is slow to touch the first time)
let spare = new Float32Array(0);
function scratch(n) { if (spare.length < n) spare = new Float32Array(n); else spare.fill(0, 0, n); return spare.subarray(0, n); }
// a feedback echo on a loop, settled: the echoes of the end come round into the start (the first pass's error at
// the start has died by fb^(N/d) by its end, so the second is exact)
function echo(buf, d, fb, mix) {
  const wet = scratch(buf.length);
  echoPass(buf, wet, d, fb);
  echoPass(buf, wet, d, fb);
  for (let i = 0; i < buf.length; i++) buf[i] += mix * wet[i];
}
function echoPass(buf, wet, d, fb) {
  const N = buf.length;
  for (let i = 0; i < N; i++) { const j = i >= d ? i - d : i - d + N; wet[i] = buf[j] + fb * wet[j]; }
}
function peakOf(b) { let p = 0; for (let i = 0; i < b.length; i++) { const a = Math.abs(b[i]); if (a > p) p = a; } return p; }
function scaleTo(b, peak) { const p = peakOf(b); if (p > 0) { const k = peak / p; for (let i = 0; i < b.length; i++) b[i] *= k; } return b; }
// a loop's DC taken out and its peak set, in two passes
function level(b, peak) {
  let s = 0, lo = 0, hi = 0;
  for (let i = 0; i < b.length; i++) { const v = b[i]; s += v; if (v < lo) lo = v; else if (v > hi) hi = v; }
  const m = s / b.length, k = peak / Math.max(hi - m, m - lo, 1e-9);
  for (let i = 0; i < b.length; i++) b[i] = (b[i] - m) * k;
  return b;
}
// a hit made once and shared (they're only read)
const hits = new Map();
function memo(key, make) { if (!hits.has(key)) hits.set(key, make()); return hits.get(key); }
function fadeIn(b, sr, s) { const n = Math.min(b.length, Math.round(sr * s)); for (let i = 0; i < n; i++) b[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / n); return b; }
function fadeOut(b, sr, s) { const n = Math.min(b.length, Math.round(sr * s)); for (let i = 0; i < n; i++) b[b.length - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / n); return b; }

// MARK: Drums

// a punchy kick: a sine falling fast from ~400 Hz to 43, a breath of noise on the front, driven a little
function kickHit(sr) {
  const n = Math.round(sr * 0.26), out = new Float32Array(n), r = rng(101);
  let ph = 0, lo = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    ph += (43 + 115 * Math.exp(-t * 32) + 240 * Math.exp(-t * 260)) / sr;
    lo += (r() * 2 - 1 - lo) * 0.5;
    const body = sinc(ph) * (t < 0.05 ? 1 : Math.exp(-(t - 0.05) * 13));
    out[i] = soft(body * 1.8 + lo * Math.exp(-t * 700) * 0.5);
  }
  return fadeOut(out, sr, 0.01);
}
// a snare with a clap in it: three quick slaps of band-passed noise, a tonal body, a little sizzle
function snareHit(sr, seed) {
  const n = Math.round(sr * 0.24), out = new Float32Array(n), r = rng(seed), f = svf(), h = svf();
  const d350 = Math.exp(-350 / sr), d17 = Math.exp(-17 / sr), d30 = Math.exp(-30 / sr), d35 = Math.exp(-35 / sr), at2 = Math.round(sr * 0.008), at3 = Math.round(sr * 0.017);
  f.set(1500, 0.8, sr); h.set(6500, 0.7, sr);
  let c1 = 1, c2 = 1, c3 = 1.1, e30 = 1, e35 = 1;
  for (let i = 0; i < n; i++) {
    const t = i / sr, w = r() * 2 - 1;
    f.run(w); h.run(w);
    const clap = c1 + (i >= at2 ? c2 : 0) + (i >= at3 ? c3 : 0);
    c1 *= d350; if (i >= at2) c2 *= d350; if (i >= at3) c3 *= d17;
    const body = (sinc(188 * t) * 0.6 + sinc(333 * t) * 0.25) * e30;
    out[i] = soft(body + f.bp * clap * 1.6 + h.hp * e35 * 0.25);
    e30 *= d30; e35 *= d35;
  }
  return fadeOut(fadeIn(out, sr, 0.0005), sr, 0.01);
}
// metal: six square waves at clashing pitches with noise, high-passed (hats, ride and crash, by their decay)
function metalHit(sr, dur, decay, seed, cut = 7500, tone = 0.7) {
  const n = Math.round(sr * dur), out = new Float32Array(n), r = rng(seed), f = svf(), a = Math.round(sr * 0.0004), dk = Math.exp(-decay / sr);
  f.set(cut, 0.9, sr);
  const k = 2.2 / sr, i0 = 205.3 * k, i1 = 304.4 * k, i2 = 369.6 * k, i3 = 522.7 * k, i4 = 540 * k, i5 = 800 * k, w = tone / 6;
  let p0 = 0, p1 = 0, p2 = 0, p3 = 0, p4 = 0, p5 = 0, env = 1;
  for (let i = 0; i < n; i++) {
    p0 += i0; if (p0 >= 1) p0 -= 1; p1 += i1; if (p1 >= 1) p1 -= 1; p2 += i2; if (p2 >= 1) p2 -= 1;
    p3 += i3; if (p3 >= 1) p3 -= 1; p4 += i4; if (p4 >= 1) p4 -= 1; p5 += i5; if (p5 >= 1) p5 -= 1;
    const m = (p0 < 0.5 ? 1 : -1) + (p1 < 0.5 ? 1 : -1) + (p2 < 0.5 ? 1 : -1) + (p3 < 0.5 ? 1 : -1) + (p4 < 0.5 ? 1 : -1) + (p5 < 0.5 ? 1 : -1);
    f.run(m * w + (r() * 2 - 1) * 0.5);
    out[i] = f.hp * (i < a ? i / a : 1) * env;
    env *= dk;
  }
  return fadeOut(out, sr, Math.min(0.02, dur / 4));
}
function shakerHit(sr, seed) {
  const n = Math.round(sr * 0.09), out = new Float32Array(n), r = rng(seed), f = svf(), dk = Math.exp(-45 / sr), a = sr * 0.004;
  f.set(5200, 0.8, sr);
  let env = 1;
  for (let i = 0; i < n; i++) { f.run(r() * 2 - 1); out[i] = f.hp * Math.min(1, i / a) * env; env *= dk; }
  return fadeOut(out, sr, 0.01);
}
// a low tom: the count's thump
function tomHit(sr, from, to) {
  const n = Math.round(sr * 0.45), out = new Float32Array(n);
  let ph = 0;
  const fo = sr * 0.03;
  for (let i = 0; i < n; i++) { const t = i / sr; ph += (to + (from - to) * Math.exp(-t * 18)) / sr; out[i] = sinc(ph) * Math.exp(-t * 7) * Math.min(1, (n - i) / fo); }
  return out;
}

// 16 steps a bar, 8 bars: a broken, driving beat (kick 1 and the "and"s, backbeat snare, ghosts, a fill into the top)
const KICKS = ['x.....x.x.......', 'x.....x...x.....', 'x.....x.x.......', 'x.....x...x..x..',
  'x.....x.x.......', 'x.....x...x.....', 'x.....x.x.......', 'x.....x...x.x...'];
const SNARES = ['....x.......x...', '....x..g....x..g', '....x.......x...', '....x..g....x.g.',
  '....x.......x...', '....x..g....x..g', '....x.......x...', '....x...g...xgxx'];
// the 16ths (0..127) the kick is on: the bass ducks under them
export function kickSteps() {
  const out = [];
  for (let b = 0; b < BARS; b++) for (let s = 0; s < 16; s++) if (KICKS[b][s] === 'x') out.push(b * 16 + s);
  return out;
}

function drumsLayer() {
  const sr = RATE, out = new Float32Array(LOOP);
  const K = memo('kick', () => kickHit(sr)), S = memo('snare', () => snareHit(sr, 202)), H = metalHit(sr, 0.08, 55, 404), O = metalHit(sr, 0.32, 9, 505);
  for (let b = 0; b < BARS; b++) for (let s = 0; s < 16; s++) {
    const at = b * BAR + s * STEP;
    if (KICKS[b][s] === 'x') stamp(out, K, at, 1);
    const sn = SNARES[b][s];
    if (sn === 'x') stamp(out, S, at, 0.8); else if (sn === 'g') stamp(out, S, at, 0.25);
    if (s % 2 === 0) {
      if (s === 14 && b % 2 === 0 && b < 6) stamp(out, O, at, 0.4);
      else stamp(out, H, at, s % 4 === 2 ? 0.55 : 0.26);
    }
  }
  return level(out, 0.9);
}

// MARK: Harmony: D minor. Dm Dm | Bb Bb | Gm Gm | Eb (the flat second, dark) | A (the dominant, pulling home)

const CHORDS = [[62, 65, 69], [62, 65, 69], [58, 62, 65], [58, 62, 65], [55, 58, 62], [55, 58, 62], [58, 63, 67], [57, 61, 64]];
const ROOTS = [38, 38, 34, 34, 31, 31, 39, 33];
// the bass's roll a bar: [16th, interval over the root, 16ths long]
const BASS = [[0, 0, 2], [2, 0, 1], [3, 12, 1], [4, 0, 2], [6, 0, 2], [8, 0, 1], [9, 12, 1], [10, 0, 2], [12, 7, 1], [13, 0, 1], [14, 12, 2]];
// the arp's motif a bar, as indexes into the chord over two octaves (-1 a rest)
const ARP = [0, -1, 2, 4, 3, -1, 5, 2, 0, -1, 2, 4, 5, 4, 3, 1];
// the lead's line: [bar, 16th, note, 16ths long]
const LEAD = [
  [0, 0, 69, 3], [0, 3, 72, 3], [0, 6, 74, 4], [0, 10, 77, 2], [0, 12, 76, 4],
  [1, 0, 74, 6], [1, 6, 69, 2], [1, 8, 72, 8],
  [2, 0, 74, 3], [2, 3, 77, 3], [2, 6, 81, 4], [2, 10, 79, 2], [2, 12, 77, 4],
  [3, 0, 74, 10], [3, 10, 72, 2], [3, 12, 70, 4],
  [4, 0, 67, 3], [4, 3, 70, 3], [4, 6, 74, 4], [4, 10, 77, 2], [4, 12, 74, 4],
  [5, 0, 79, 6], [5, 6, 77, 2], [5, 8, 74, 8],
  [6, 0, 75, 6], [6, 6, 79, 4], [6, 10, 82, 6],
  [7, 0, 81, 6], [7, 6, 79, 2], [7, 8, 76, 4], [7, 12, 73, 4]
];

// one bass note: two saws a hair apart under a closing filter, and a sine sub; at rest at both ends
function bassNote(sr, f, n, accent) {
  const out = new Float32Array(n), flt = svf(), a = Math.round(sr * 0.002), rel = Math.round(sr * 0.004);
  let p1 = 0, p2 = 0.37, p3 = 0;
  const i1 = f * 0.996 / sr, i2 = f * 1.004 / sr, i3 = f / sr;
  for (let i = 0; i < n; i++) {
    if ((i & 15) === 0) flt.set(150 + (700 + 600 * accent) * Math.exp(-i / sr * 16), 1.4, sr);
    p1 += i1; if (p1 >= 1) p1 -= 1; p2 += i2; if (p2 >= 1) p2 -= 1; p3 += i3; if (p3 >= 1) p3 -= 1;
    const y = flt.run((p1 + p2 - 1) * 0.9) + sinc(p3) * 0.75;
    out[i] = y * Math.min(1, i / a) * Math.min(1, (n - i) / rel);
  }
  return out;
}
function bassLayer() {
  const sr = LOW, st = STEP / 2, N = LOOP / 2, out = new Float32Array(N), made = new Map();
  for (let b = 0; b < BARS; b++) for (const [s, iv, len] of BASS) {
    const m = ROOTS[b] + iv, accent = s % 4 === 0 ? 1 : 0.4, key = `${m}:${len}:${accent}`;
    if (!made.has(key)) made.set(key, bassNote(sr, hz(m), len * st, accent));
    stamp(out, made.get(key), b * BAR / 2 + s * st, s % 4 === 0 ? 1 : 0.85);
  }
  // ducked under every kick: down in 3 ms, back up over ~0.2 s
  const dn = Math.round(sr * 0.22), shape = new Float32Array(dn);
  for (let j = 0; j < dn; j++) shape[j] = 0.72 * Math.min(1, j / (sr * 0.003)) * Math.exp(-j / (sr * 0.075)) * (1 - j / dn);
  for (const k of kickSteps()) duckInto(out, shape, k * st);
  for (let i = 0; i < N; i++) out[i] = soft(out[i] * 1.3);
  return level(out, 0.9);
}

// a pluck: saw and square through a filter that snaps shut, dying away
function pluck(sr, f, dur, cut, env, decay) {
  const n = Math.round(sr * dur), out = new Float32Array(n), flt = svf(), dk = Math.exp(-decay / sr), a = sr * 0.002, fo = sr * 0.01;
  let p1 = 0, p2 = 0.25, amp = 1;
  const i1 = f / sr, i2 = f * 1.005 / sr;
  for (let i = 0; i < n; i++) {
    if ((i & 15) === 0) flt.set(cut + env * Math.exp(-i / sr * 22), 1.6, sr);
    p1 += i1; if (p1 >= 1) p1 -= 1; p2 += i2; if (p2 >= 1) p2 -= 1;
    out[i] = flt.run((2 * p1 - 1) * 0.6 + (p2 < 0.5 ? 0.4 : -0.4)) * Math.min(1, i / a, (n - i) / fo) * amp;
    amp *= dk;
  }
  return out;
}
function arpNotes(transpose) {
  const out = [];
  for (let b = 0; b < BARS; b++) {
    const c = CHORDS[b], tones = [c[0], c[1], c[2], c[0] + 12, c[1] + 12, c[2] + 12];
    for (let s = 0; s < 16; s++) if (ARP[s] >= 0) out.push({ step: b * 16 + s, m: tones[ARP[s]] + transpose, vel: s % 4 === 0 ? 1 : 0.7 });
  }
  return out;
}
// the arp in the dark: closed filter, an octave down, a dotted-8th echo
function arpLayer() {
  const sr = LOW, st = STEP / 2, out = new Float32Array(LOOP / 2), made = new Map();
  for (const { step, m, vel } of arpNotes(-12)) {
    if (!made.has(m)) made.set(m, pluck(sr, hz(m), 0.27, 320, 1500, 10));
    stamp(out, made.get(m), step * st, vel);
  }
  echo(out, 3 * st, 0.33, 0.5);
  return level(out, 0.9);
}
// one lead note: two saws with a late vibrato through a fixed filter, held for the gate and let go
function leadNote(sr, f, gate) {
  const rel = Math.round(sr * 0.09), n = gate + rel, out = new Float32Array(n), flt = svf();
  flt.set(2800, 0.9, sr);
  let p1 = 0, p2 = 0.5, vib = 1;
  const sus = 1 - 0.3 * Math.min(1, gate / sr / 0.3);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    if ((i & 15) === 0) vib = 1 + 0.005 * smooth(0.12, 0.3, t) * sinc(5.5 * t);
    p1 += f * vib * 0.997 / sr; if (p1 >= 1) p1 -= 1;
    p2 += f * vib * 1.003 / sr; if (p2 >= 1) p2 -= 1;
    const env = i < gate ? Math.min(1, t / 0.008) * (1 - 0.3 * Math.min(1, t / 0.3)) : sus * (1 - (i - gate) / rel);
    out[i] = flt.run(p1 + p2 - 1) * env;
  }
  return out;
}
// the top: the arp an octave up with its filter open, the lead line, and the extra metal (16th shaker with a little
// swing, a ride on the beats, a crash on the 1)
function topLayer() {
  const sr = LOW, st = STEP / 2, out = new Float32Array(LOOP / 2), made = new Map();
  for (const { step, m, vel } of arpNotes(0)) {
    if (!made.has(m)) made.set(m, pluck(sr, hz(m), 0.24, 1400, 5200, 13));
    stamp(out, made.get(m), step * st, vel * 0.5);
  }
  for (const [b, s, m, len] of LEAD) stamp(out, leadNote(sr, hz(m), len * st), b * BAR / 2 + s * st, 0.55);
  echo(out, 3 * st, 0.36, 0.42);
  const sh = shakerHit(sr, 606), ride = metalHit(sr, 0.25, 12, 707, 5000, 0.9), crash = metalHit(sr, 1.6, 2.4, 808, 3500, 0.6);
  const swing = Math.round(st * 0.1);
  for (let s = 0; s < BARS * 16; s++) {
    if (s % 2 === 1) stamp(out, sh, s * st + swing, s % 4 === 3 ? 0.5 : 0.32);
    if (s % 4 === 0) stamp(out, ride, s * st, 0.22);
  }
  stamp(out, crash, 0, 0.45);
  return level(out, 0.9);
}

// a held note's shape: a raised-cosine rise over att, held to len, a fall over rel
function swell(buf, att, len, rel) {
  for (let i = 0; i < att; i++) buf[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / att);
  for (let i = len; i < len + rel; i++) buf[i] *= 0.5 + 0.5 * Math.cos(Math.PI * (i - len) / rel);
}
// the pad's filter, breathing twice round the loop, and air (band-passed noise) swelling four times; in place, over
// the last W samples first so it comes round whole
function padFilter(out, sr, W, seed) {
  const lp = svf(), bp = svf();
  bp.set(2600, 0.9, sr);
  padRun(out, false, out.length - W, sr, lp, bp, seed);
  padRun(out, true, 0, sr, lp, bp, seed);
}
function padRun(out, write, from, sr, lp, bp, seed) {
  const N = out.length;
  let air = 0;
  for (let i = from; i < N; i++) {
    if ((i & 31) === 0) { lp.set(650 + 400 * sinc(2 * i / N), 0.8, sr); air = 0.06 * (0.6 + 0.4 * sinc(4 * i / N + 0.16)); }
    bp.run(hashNoise(i, seed));
    const v = lp.run(out[i]) + bp.bp * air;
    if (write) out[i] = v;
  }
}
// the pad: the chords held, two saws a note, crossfading, under a filter that breathes twice a loop, with air
function padLayer() {
  // at 12 kHz (under its filter there's nothing above 3 kHz), drawn up to 24
  const sr = LOW / 2, N = LOOP / 4, W = 2400, lo = new Float32Array(N), r = rng(SEED + 5);
  const att = Math.round(sr * 0.4), rel = Math.round(sr * 0.7);
  for (const [b0, bars] of [[0, 2], [2, 2], [4, 2], [6, 1], [7, 1]]) {
    const len = bars * BAR / 4, n = len + rel, buf = scratch(n), notes = CHORDS[b0], w = 1 / notes.length;
    for (const m of notes) for (const d of [-0.0035, 0.0035]) sawInto(buf, n, hz(m) * (1 + d) / sr, r(), w);
    swell(buf, att, len, rel);
    stamp(lo, buf, b0 * BAR / 4);
  }
  padFilter(lo, sr, W, SEED + 6);
  const out = new Float32Array(LOOP / 2);
  upInto(out, lo);
  return level(out, 0.9);
}

// MARK: Riser and stingers

// the riser's body, to `end`: a noise sweep 250 Hz to 8 kHz, and a supersaw rising an octave from D3 through an
// opening filter, gated 4, 8, then 16 times a second, one rate per count bar
function riserSweep(out, sr, end, seed) {
  const r = rng(seed), bp = svf(), lp = svf(), rates = [4, 8, 16];
  let p1 = 0, p2 = 0.3, p3 = 0, f = 0, na = 0, sa = 0;
  for (let i = 0; i < end; i++) {
    const t = i / sr;
    if ((i & 31) === 0) {
      const u = t / 2.94;
      bp.set(250 * Math.pow(32, u), 2.5, sr); lp.set(500 + 5500 * u * u, 0.9, sr);
      f = hz(50) * Math.pow(2, u) / sr; na = (0.1 + 0.7 * u * u) * 1.4; sa = 0.12 + 0.5 * u;
    }
    bp.run(r() * 2 - 1);
    p1 += f * 0.993; if (p1 >= 1) p1 -= 1; p2 += f; if (p2 >= 1) p2 -= 1; p3 += f * 1.007; if (p3 >= 1) p3 -= 1;
    const bar = t < 1 ? 0 : t < 2 ? 1 : 2, g = sinc(((t - bar) * rates[bar] % 1) * 0.5);
    out[i] = bp.bp * na + lp.run((p1 + p2 + p3) * 2 / 3 - 1) * g * g * sa;
  }
}
// three count bars of 1.000 s, one per start light, each with a thump; a noise sweep and a rising supersaw gated
// faster each bar (4, 8, 16 a second); a snare roll into the last 60 ms of silence; the impact on sample 144000
function riserPart() {
  const sr = RATE, D = RISER_DOWNBEAT, tail = Math.round(sr * 1.4), out = new Float32Array(D + tail);
  const end = Math.round(sr * 2.94), fadeAt = Math.round(sr * 2.9);
  // the sweep at 24 kHz (nothing in it above 8 kHz), drawn up
  const lo = new Float32Array(end / 2);
  riserSweep(lo, LOW, end / 2, SEED + 11);
  for (let i = 0; i < lo.length; i++) { out[2 * i] = lo[i]; out[2 * i + 1] = (lo[i] + (i + 1 < lo.length ? lo[i + 1] : 0)) * 0.5; }
  const tom = tomHit(sr, 120, 58);
  for (let c = 0; c < 3; c++) put(out, tom, c * sr, 0.55 + 0.15 * c);
  const S = memo('snare', () => snareHit(sr, 202));
  for (let t = 2; t < 2.88; t += t < 2.5 ? 1 / 8 : 1 / 16) put(out, S, Math.round(t * sr), 0.18 + 0.4 * (t - 2));
  for (let i = fadeAt; i < D; i++) out[i] *= i < end ? 0.5 + 0.5 * Math.cos(Math.PI * (i - fadeAt) / (end - fadeAt)) : 0;
  fadeIn(out, sr, 0.03);
  // the impact: a sub drop, a kick, a crash
  const imp = new Float32Array(tail);
  let ph = 0, amp = 0.8;
  const dk = Math.exp(-2.6 / sr);
  for (let i = 0; i < tail; i++) { ph += (34 + 40 * Math.exp(-i / sr * 6)) / sr; imp[i] = sinc(ph) * amp; amp *= dk; }
  put(imp, memo('kick', () => kickHit(sr)), 0, 0.7);
  put(imp, crashHit(), 0, 0.9);
  put(out, fadeOut(imp, sr, 0.2), D);
  return scaleTo(out, 0.9);
}
// a bell: a sine with two soft partials, dying away
function bell(sr, f) {
  const m = Math.round(sr * 0.8), b = new Float32Array(m), bk = Math.exp(-4.5 / sr), i1 = f / sr;
  let e = 1;
  const fo = sr * 0.05;
  for (let i = 0; i < m; i++) { const q = i * i1; b[i] = (sinc(q) + 0.3 * sinc(2 * q) + 0.12 * sinc(3.01 * q)) * Math.min(1, i / 96, (m - i) / fo) * e; e *= bk; }
  return b;
}
// the crash the riser's impact and the stingers share, at 48 kHz
function crashHit() { return memo('crash', () => metalHit(RATE, 1.8, 2.3, 1010, 3500, 0.6)); }
// the finish: the race's chord struck, a sub, a crash, ringing out; the new best's is D major and sparkles upward
// a struck chord: a saw a note, alternately a hair sharp and flat, under a filter closing from 6.4 kHz, dying away (at 24 kHz)
function chordHit(sr, n, chord, decay, r) {
  const out = new Float32Array(n), flt = svf(), K = chord.length, inc = new Float64Array(K), ph = new Float64Array(K);
  chord.forEach((m, j) => { inc[j] = hz(m) * (j % 2 ? 1.004 : 0.996) / sr; ph[j] = r(); });
  const dk = Math.exp(-decay / sr), a = sr * 0.003;
  let amp = 1;
  for (let i = 0; i < n; i++) {
    if ((i & 15) === 0) flt.set(400 + 6000 * Math.exp(-i / sr * 3), 1, sr);
    let s = 0;
    for (let k = 0; k < K; k++) { let p = ph[k] + inc[k]; if (p >= 1) p -= 1; ph[k] = p; s += 2 * p - 1; }
    out[i] = flt.run(s / K * 2.2) * Math.min(1, i / a) * amp;
    amp *= dk;
  }
  return out;
}
function stingerPart(best) {
  const sr = RATE, dur = best ? 3 : 2.4, n = Math.round(sr * dur), out = new Float32Array(n), r = rng(best ? 1212 : 1111);
  const chord = best ? [38, 50, 50, 57, 62, 62, 64, 66, 69, 69] : [38, 50, 50, 57, 62, 62, 64, 65, 69, 69];
  const lo = chordHit(LOW, n / 2, chord, best ? 1.3 : 1.7, r);
  for (let i = 0; i < n / 2; i++) { const a = lo[i], b = i + 1 < n / 2 ? lo[i + 1] : 0; out[2 * i] = a; out[2 * i + 1] = (a + b) * 0.5; }
  let p = 0, sub = 0.6;
  const sk = Math.exp(-3 / sr);
  for (let i = 0; i < n; i++) { p += (38 + 25 * Math.exp(-i / sr * 8)) / sr; out[i] += sinc(p) * sub; sub *= sk; }
  put(out, memo('kick', () => kickHit(sr)), 0, 0.6);
  put(out, crashHit(), 0, 0.55);
  if (best) {
    [74, 78, 81, 86, 90, 93].forEach((m, k) => put(out, bell(sr, hz(m)), Math.round(sr * 0.06) + k * STEP, 0.22 + 0.03 * k));
  }
  fadeOut(fadeIn(out, sr, 0.001), sr, 0.4);
  return scaleTo(out, 0.9);
}

// MARK: Crowd

const VOWELS = [[800, 1200], [500, 900], [400, 2000], [650, 1700], [350, 1900]];
// one voice in a cheer, its buzz whooping up a little and down, added into its vowel's bus (the bus is filtered once
// for all the voices on that vowel)
function cheerVoice(bus, env, sr, dur, f0, start, lvl, vr, ph) {
  const n = bus.length;
  let f = f0 / sr;
  for (let i = Math.round(start * sr); i < n; i++) {
    const t = i / sr - start;
    if ((i & 15) === 0) f = f0 * (1 + 0.15 * smooth(0, 0.3, t) - 0.1 * smooth(0.6, dur, t) + 0.015 * sinc(vr * t)) / sr;
    ph += f; if (ph >= 1) ph -= 1;
    bus[i] += (2 * ph - 1) * lvl * (t < 0.15 ? smooth(0, 0.15, t) : 1) * env[i];
  }
}
// a vowel bus through its two formants, into out
function vowelInto(out, bus, sr, fa, fb) {
  const vf1 = svf(), vf2 = svf();
  vf1.set(fa, 5, sr); vf2.set(fb, 6, sr);
  for (let i = 0; i < bus.length; i++) { const x = bus[i]; vf1.run(x); vf2.run(x); out[i] += vf1.bp + 0.6 * vf2.bp; }
}
// a cheer: a roar of shaped noise swelling over 0.3 s and falling away, a few voices whooping up through vowels,
// and claps; dur long, silent at both ends
function cheerBurst(sr, seed, dur = 1.5, voices = 7) {
  const n = Math.round(sr * dur), out = new Float32Array(n), env = new Float32Array(n), r = rng(seed);
  const f1 = svf(), f2 = svf(), f3 = svf();
  f1.set(650, 1.2, sr); f2.set(1500, 1.5, sr); f3.set(2800, 2, sr);
  for (let i = 0; i < n; i++) { const t = i / sr; env[i] = smooth(0, 0.3, t) * (t < 0.55 ? 1 : 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, (t - 0.55) / (dur - 0.55)))); }
  for (let i = 0; i < n; i++) {
    const w = r() * 2 - 1;
    f1.run(w); f2.run(w); f3.run(w);
    out[i] = (f1.bp + 0.7 * f2.bp + 0.35 * f3.bp) * env[i] * 0.9;
  }
  const buses = VOWELS.map(() => null);
  for (let v = 0; v < voices; v++) {
    const f0 = 170 + r() * 210, start = r() * 0.25, vw = Math.floor(r() * VOWELS.length), lvl = 0.25 + r() * 0.2, vr = 5 + r() * 2;
    cheerVoice(buses[vw] || (buses[vw] = new Float32Array(n)), env, sr, dur, f0, start, lvl, vr, r());
  }
  buses.forEach((bus, k) => { if (bus) vowelInto(out, bus, sr, VOWELS[k][0], VOWELS[k][1]); });
  const cf = svf();
  cf.set(1300, 1.2, sr);
  const clap = new Float32Array(Math.round(sr * 0.05));
  for (let i = 0; i < clap.length; i++) { cf.run(r() * 2 - 1); clap[i] = cf.bp * Math.exp(-i / sr * 110); }
  fadeOut(clap, sr, 0.005);
  for (let c = 0; c < 14; c++) { const t = 0.3 + r() * (dur - 0.45); put(out, clap, Math.round(t * sr), (0.3 + r() * 0.5) * env[Math.round(t * sr)]); }
  fadeOut(fadeIn(out, sr, 0.01), sr, 0.03);
  return out;
}
// a talker's buzz phase, its pitch drifting 3% phr times round the loop (exact, so it comes round whole)
function talkPhase(i, f0, sr, N, phr) { return f0 * i / sr - f0 * 0.03 * (N / sr) / (TAU * phr) * sinc(phr * i / N + 0.25); }
// a talker's level: syllables under a phrase swell
function talkLevel(i, N, syl, phr, sp, pp, lvl) { const s = Math.max(0, sinc(syl * i / N + sp)); return s * Math.sqrt(s) * (0.55 + 0.45 * sinc(phr * i / N + pp)) * lvl; }
// one talker added into a loop: a buzz and a breath through two moving formants, the phase and level worked out every
// 32 samples and drawn straight between; run over the last W samples first so it comes round whole
function talker(sum, sr, W, f0, syl, phr, off, sp, pp, fp, lvl, seed) {
  const N = sum.length, a = svf(), b = svf();
  talk(sum, false, N - W, sr, a, b, f0, syl, phr, off, sp, pp, fp, lvl, seed);
  talk(sum, true, 0, sr, a, b, f0, syl, phr, off, sp, pp, fp, lvl, seed);
}
// a talker from `from` to the loop's end, added in when `add` (a function of its own, called twice: a pass loop round
// it would leave the optimizer's on-stack code each pass)
function talk(sum, add, from, sr, a, b, f0, syl, phr, off, sp, pp, fp, lvl, seed) {
  const N = sum.length, B = 32;
  let ph = 0, inc = 0, e = 0, de = 0;
  for (let i = from; i < N; i++) {
    if ((i & (B - 1)) === 0) {
      const u = i / N;
      a.set(450 + 250 * sinc((syl + 1) * u + fp), 4, sr); b.set(1300 + 600 * sinc((syl - 3) * u + fp), 5, sr);
      const p0 = talkPhase(i, f0, sr, N, phr);
      ph = p0 - Math.floor(p0); inc = (talkPhase(i + B, f0, sr, N, phr) - p0) / B;
      e = talkLevel(i, N, syl, phr, sp, pp, lvl); de = (talkLevel(i + B, N, syl, phr, sp, pp, lvl) - e) / B;
    }
    const x = (2 * ph - 1) * 0.6 + hashNoise(i + off, seed) * 0.5;
    ph += inc; if (ph >= 1) ph -= 1;
    a.run(x); b.run(x);
    if (add) sum[i] += (a.bp + 0.5 * b.bp) * e;
    e += de;
  }
}
// the crowd along the barriers: four talkers (a buzz and breath through two moving formants, in syllables), a low
// room rumble, two distant cheers; every modulation a whole number of times round 6.000 s
function crowdLoop() {
  // the talkers and the room at 12 kHz (a distant murmur has nothing above 5 kHz), drawn up to 24 kHz
  const sr = LOW / 2, N = CROWD_LEN / 2, T = N / sr, W = 1280, r = rng(SEED + 21), sum = new Float32Array(N);
  for (let k = 0; k < 4; k++) {
    const f0 = Math.round((110 + r() * 120) * T) / T, syl = 15 + Math.floor(r() * 12), phr = 1 + Math.floor(r() * 3), off = Math.floor(r() * N);
    const sp = r(), pp = r(), fp = r(), lvl = 0.6 + r() * 0.4;
    talker(sum, sr, W, f0, syl, phr, off, sp, pp, fp, lvl, SEED + 22 + k);
  }
  // the room: low rumble
  const rl = svf(), rs = SEED + 29;
  rl.set(220, 0.7, sr);
  for (let i = N - W; i < N; i++) rl.run(hashNoise(i, rs));
  for (let i = 0; i < N; i++) sum[i] += rl.run(hashNoise(i, rs)) * 0.9;
  const out = new Float32Array(CROWD_LEN);
  upInto(out, sum);
  // distant cheers, darkened
  for (const [at, c, g] of [[1.2, cheerPart(), 0.4], [4.3, cheerBurst(LOW, SEED + 32, 1.5, 3), 0.5]]) {
    const d = svf(), dim = new Float32Array(c.length);
    d.set(1800, 0.7, LOW);
    for (let i = 0; i < c.length; i++) dim[i] = d.run(c[i]);
    stamp(out, dim, Math.round(at * LOW), g);
  }
  return level(out, 0.8);
}

// a part at 24 kHz drawn up to 48 kHz, straight lines between samples (round the end to the start for a loop): what
// sound.samples would otherwise hold each sample twice for, a step the ear hears as a faint metallic haze up top
export function up2(data, loop) {
  const M = data.length, out = new Float32Array(M * 2);
  for (let i = 0; i < M; i++) { const a = data[i], b = i + 1 < M ? data[i + 1] : loop ? data[0] : 0; out[2 * i] = a; out[2 * i + 1] = (a + b) * 0.5; }
  return out;
}
// the cheer burst, made once (the crowd's loop hears it far off too)
function cheerPart() { return memo('cheer', () => scaleTo(cheerBurst(LOW, SEED + 41, 1.5, 7), 0.9)); }

// MARK: Making the parts

const MAKERS = {
  drums: () => ({ data: drumsLayer(), rate: RATE, loop: true }),
  bass: () => ({ data: bassLayer(), rate: LOW, loop: true }),
  pad: () => ({ data: padLayer(), rate: LOW, loop: true }),
  arp: () => ({ data: arpLayer(), rate: LOW, loop: true }),
  top: () => ({ data: topLayer(), rate: LOW, loop: true }),
  riser: () => ({ data: riserPart(), rate: RATE, loop: false, downbeat: RISER_DOWNBEAT }),
  finish: () => ({ data: stingerPart(false), rate: RATE, loop: false }),
  best: () => ({ data: stingerPart(true), rate: RATE, loop: false }),
  crowd: () => ({ data: crowdLoop(), rate: LOW, loop: true }),
  cheer: () => ({ data: cheerPart().slice(), rate: LOW, loop: false })
};
// one part, made fresh: { data: Float32Array (mono, -1..1), rate, loop, name }. The seed is fixed: the same every time.
export function makePart(name) {
  const make = MAKERS[name];
  if (!make) throw new Error(`night-run-audio: no part "${name}"`);
  return { name, ...make() };
}
const parts = new Map();
// one part, made once a page (RaceAudio doesn't keep them: the game's sounds hold their copy)
export function part(name) {
  if (!parts.has(name)) parts.set(name, makePart(name));
  return parts.get(name);
}
// every part, made fresh: { drums, bass, ... }
export function generateAll() {
  const out = {};
  for (const name of PARTS) out[name] = makePart(name);
  return out;
}
// each layer's share of the mix at an intensity: ~0.3 drums, bass and pad; ~0.6 the arp too; 1 the top's open filter,
// lead and extra metal coming in over the arp
export function layerGains(x) {
  x = clamp01(x);
  const low = smooth(0, 0.3, x), full = smooth(0.7, 1, x);
  return { drums: 0.35 + 0.65 * low, bass: 0.25 + 0.75 * low, pad: 1 - 0.25 * full, arp: smooth(0.3, 0.6, x) * (1 - 0.4 * full), top: full };
}

// MARK: Playing it

// the game's sounds made from the parts, once a page for each `sound`
const madeFor = new WeakMap();

// The race's music and crowd. Give it the game's `sound` (lamp-game.js) and the game's sound switch:
//   const audio = new RaceAudio({ soundOn: () => this.soundOn(), sound });
//   await audio.prepare()            // or audio.prepareStep() once a frame until it says true
//   audio.crowd(true, near)          // whenever; near 0..1
//   audio.countdown(run.cd)          // as the countdown starts (3 s to GO): the riser's impact lands on GO
//   audio.go()                       // on GO: the loop starts on the riser's downbeat (or now, without one)
//   audio.setIntensity(x)            // each frame while racing, e.g. from speed: 0.3 cruising .. 1 flat out
//   audio.cheer(x, pan)              // passing a crowd, a gate; at most one each 0.6 s, two at once
//   audio.finish(isBest)             // over the line: the loop fades, the stinger plays
//   audio.update(dt)                 // every frame: the fades, the riser's timing, the voices' ends
//   audio.stop(0.5) / audio.dispose()
export class RaceAudio {
  constructor({ soundOn = () => true, sound = null, master = MASTER } = {}) {
    this.soundOn = soundOn;
    this.sound = sound;
    this.master = master;
    this.pending = PARTS.slice();
    this.made = {};
    this.durs = {};
    this.t = 0;
    this.live = new Set();
    this.music = null;
    this.crowdVoice = null;
    this.intensity = 0.3;
    this.gains = layerGains(0.3);
    this.riserAt = null;
    this.downbeatAt = null;
    this.riser = null;
    this.racing = false;
    this.retryAt = 0;
    this.lastCheer = -Infinity;
    this.rand = rng(SEED + 51);
    this.disposed = false;
  }
  get ready() { return !!this.sound && this.pending.length === 0; }
  get voices() { return this.live.size; }

  // Makes one part, and the game's sound from it: true once all are made. A part takes 20-80 ms the first time on
  // a slow machine (the crowd the most), nothing after: they're made once a page.
  prepareStep() {
    if (this.disposed || !this.sound) return this.ready;
    const name = this.pending.shift();
    if (name) {
      if (!madeFor.has(this.sound)) madeFor.set(this.sound, new Map());
      const mine = madeFor.get(this.sound);
      if (!mine.has(name)) {
        // made fresh and let go once the game has its copy: the page keeps one copy of each, the game's
        const p = makePart(name), at48 = p.rate === LOW ? up2(p.data, p.loop) : p.data;
        mine.set(name, { s: this.sound.samples(at48, RATE, `night run ${name}`), dur: at48.length / RATE });
      }
      this.made[name] = mine.get(name).s;
      this.durs[name] = mine.get(name).dur;
    }
    return this.pending.length === 0;
  }
  // Makes every part, a part a frame.
  async prepare() {
    if (!this.sound) { try { this.sound = (await import('../lamp-game.js')).sound; } catch (e) { return false; } }
    while (!this.disposed && !this.prepareStep()) await new Promise(r => setTimeout(r, 0));
    return this.ready;
  }

  // Starts the riser so its downbeat lands secondsToGo from now (later, from update(), if that's more than 3 s).
  // Called too late (under 2.9 s), there's no riser and go() starts the loop.
  countdown(secondsToGo = RISER_LEAD) {
    if (!this.can()) return false;
    this.endMusic(0);
    if (this.riser) this.kill(this.riser);
    this.racing = false; this.riserAt = null; this.downbeatAt = null;
    const wait = secondsToGo - RISER_LEAD;
    if (wait < -0.1) return false;
    if (wait > 1 / 240) { this.riserAt = this.t + wait; this.downbeatAt = this.t + secondsToGo; return true; }
    this.startRiser();
    return true;
  }
  // GO: the loop, from its first beat. With the riser due to land within 0.1 s, update() starts it on the riser's
  // downbeat instead, so the impact and the first kick are one.
  go() {
    if (!this.can()) return false;
    this.racing = true;
    if (this.music) return true;
    const riserLive = this.riser && this.live.has(this.riser);
    if (riserLive && this.downbeatAt !== null && this.downbeatAt - this.t <= 0.1) return true;
    this.riserAt = null; this.downbeatAt = null;
    this.startMusic();
    return true;
  }
  // 0..1: the layers follow over about a second.
  setIntensity(x) { this.intensity = clamp01(Number(x) || 0); }
  // A cheer burst, 0..1 loud, panned -1..1: none within 0.6 s of the last, at most two at once.
  cheer(intensity = 1, pan = 0) {
    if (!this.can() || this.t - this.lastCheer < CHEER_GAP) return false;
    const x = clamp01(intensity);
    if (x < 0.02) return false;
    let n = 0;
    for (const h of this.live) if (h.kind === 'cheer') n++;
    if (n >= CHEERS_AT_ONCE) return false;
    const h = this.start('cheer', 'cheer', { volume: CHEER_VOL * x, pan: Math.max(-1, Math.min(1, pan)), pitch: 0.92 + 0.16 * this.rand(), prio: 1 });
    if (h) this.lastCheer = this.t;
    return !!h;
  }
  // The crowd's murmur, on or off; level 0..1 (how near the crowd is), followed over half a second.
  crowd(on, level = 1) {
    const h = this.crowdVoice && this.live.has(this.crowdVoice) ? this.crowdVoice : null;
    const v = CROWD_VOL * clamp01(level);
    if (!on || v <= 0) { if (h) this.fade(h, 0, 0.8, true); return; }
    if (h) { this.fade(h, v, 0.5, false); return; }
    if (!this.can()) return;
    this.crowdVoice = this.start('crowd', 'crowd', { volume: 0, loop: true, prio: 2 });
    if (this.crowdVoice) this.fade(this.crowdVoice, v, 0.8, false);
  }
  // Over the line: the loop fades in 0.35 s under the stinger (the new best's when isBest).
  finish(isBest = false) {
    if (this.disposed) return false;
    this.racing = false; this.riserAt = null; this.downbeatAt = null;
    this.endMusic(0.35);
    if (!this.can()) return false;
    for (const h of [...this.live]) if (h.kind === 'sting') this.kill(h);
    return !!this.start('sting', isBest ? 'best' : 'finish', { volume: this.master * STING_VOL / MASTER, prio: 3 });
  }
  // Everything fades out over fadeSeconds (0: at once) and stops; update() must run for a fade to finish.
  stop(fadeSeconds = 0.5) {
    this.racing = false; this.riserAt = null; this.downbeatAt = null; this.music = null;
    for (const h of [...this.live]) this.fade(h, 0, fadeSeconds, true);
  }
  update(dt) {
    if (this.disposed) return;
    dt = Math.max(0, Math.min(Number(dt) || 0, 0.25));
    this.t += dt;
    if (!this.soundOn()) { this.killAll(); this.riserAt = null; this.downbeatAt = null; return; }
    if (this.riserAt !== null && this.t >= this.riserAt) { this.riserAt = null; this.startRiser(); }
    if (this.downbeatAt !== null && this.t >= this.downbeatAt) { this.downbeatAt = null; this.racing = true; if (!this.music) this.startMusic(); }
    // racing with no loop playing (the sound was off, or the page hadn't been touched yet): from the top, once a second
    if (this.racing && this.downbeatAt === null && !this.musicLive() && this.t >= this.retryAt) { this.retryAt = this.t + 1; this.startMusic(); }
    const goal = layerGains(this.intensity), k = 1 - Math.exp(-dt / 0.3);
    for (const n of LAYERS) this.gains[n] += (goal[n] - this.gains[n]) * k;
    for (const h of [...this.live]) {
      if (!h.loop && this.t >= h.end) { this.kill(h); continue; }
      let v = h.vol;
      if (h.fading) {
        const f = h.fading, step = f.rate * dt;
        v = Math.abs(f.to - v) <= step ? f.to : v + Math.sign(f.to - v) * step;
        if (v === f.to) { if (f.stop) { this.kill(h); continue; } h.fading = null; }
      } else if (h.layer) v = this.layerVolume(h.layer);
      h.vol = v;
      if (Math.abs(v - h.sent) > 1e-4) { this.sound.set(h.voice, { volume: v }); h.sent = v; }
    }
  }
  dispose() { this.killAll(); this.racing = false; this.riserAt = null; this.downbeatAt = null; this.disposed = true; }

  // MARK: inside
  can() { return !this.disposed && this.ready && !!this.soundOn(); }
  layerVolume(n) { return this.master * MIX[n] * this.gains[n]; }
  musicLive() { return !!this.music && LAYERS.some(n => this.music[n] && this.live.has(this.music[n])); }
  startRiser() {
    if (this.riser) this.kill(this.riser);
    this.riser = this.start('riser', 'riser', { volume: this.master * RISER_VOL / MASTER, prio: 3 });
    this.downbeatAt = this.t + RISER_LEAD;
  }
  startMusic() {
    if (!this.can()) return;
    this.endMusic(0);
    this.gains = layerGains(this.intensity);
    this.music = {};
    for (const n of LAYERS) {
      const h = this.start('music', n, { volume: this.layerVolume(n), loop: true, prio: 3 });
      if (h) { h.layer = n; this.music[n] = h; }
    }
  }
  endMusic(seconds) {
    if (!this.music) return;
    for (const n of LAYERS) { const h = this.music[n]; if (h) { h.layer = null; this.fade(h, 0, seconds, true); } }
    this.music = null;
  }
  // a voice, if sound is on and there's room: at 8, one of a lower priority (cheer 1 < crowd 2 < music, riser,
  // stinger 3) gives way, oldest first
  start(kind, name, { volume, pan = 0, pitch = 1, loop = false, prio = 1 }) {
    if (!this.can() || !this.made[name]) return null;
    for (const h of [...this.live]) if (!h.loop && this.t >= h.end) this.kill(h);
    if (this.live.size >= MAX_VOICES) {
      let out = null;
      for (const h of this.live) if (h.prio < prio && (!out || h.prio < out.prio || (h.prio === out.prio && h.born < out.born))) out = h;
      if (!out) return null;
      this.kill(out);
    }
    const voice = this.sound.play(this.made[name], { volume, pan, pitch, loop });
    if (!voice) return null;
    const h = { kind, name, voice, vol: volume, sent: volume, loop, prio, born: this.t, end: loop ? Infinity : this.t + this.durs[name] / pitch + 0.05, fading: null, layer: null };
    this.live.add(h);
    return h;
  }
  fade(h, to, seconds, stop) {
    if (!this.live.has(h)) return;
    if (seconds > 0) { h.fading = { to, rate: Math.max(Math.abs(h.vol - to), 1e-3) / seconds, stop }; return; }
    if (stop && to === 0) { this.kill(h); return; }
    h.fading = null; h.vol = to; h.sent = to;
    this.sound.set(h.voice, { volume: to });
  }

  kill(h) {
    if (!this.live.has(h)) return;
    this.live.delete(h);
    try { this.sound.stop(h.voice); } catch (e) {}
    if (h === this.riser) this.riser = null;
    if (h === this.crowdVoice) this.crowdVoice = null;
  }
  killAll() { for (const h of [...this.live]) this.kill(h); this.music = null; }
}
