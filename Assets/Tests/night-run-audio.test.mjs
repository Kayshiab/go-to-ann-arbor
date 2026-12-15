// Kerrytown Night Run's race music and crowd (Web/js/night-run-audio.js), checked without a browser: node --test
// Assets/Tests/night-run-audio.test.mjs. The buffers (lengths on the beat, seams, levels, the riser's downbeat, the
// same every time, how long they take to make) and RaceAudio against a stand-in for the game's `sound`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  RATE, LOW, STEP, BEAT, BAR, BARS, LOOP, BPM, RISER_LEAD, RISER_DOWNBEAT, CROWD_LEN, MAX_VOICES, MASTER, MIX,
  LAYERS, PARTS, makePart, generateAll, layerGains, up2, kickSteps, RaceAudio
} from '../../Web/js/night-run-audio.js';

const MODULE = fileURLToPath(new URL('../../Web/js/night-run-audio.js', import.meta.url));
// every part, made the first time a test asks
let made = null;
const parts = new Proxy({}, { get: (_, n) => (made ??= generateAll())[n] });
const at48 = p => (p.rate === LOW ? up2(p.data, p.loop) : p.data);
const peak = d => { let p = 0; for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i])); return p; };
const rms = d => { let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; return Math.sqrt(s / d.length); };
const mean = d => { let s = 0; for (let i = 0; i < d.length; i++) s += d[i]; return s / d.length; };
const dB = x => 20 * Math.log10(x);

// MARK: Timing

// first, before this process is busy making them itself
test('the whole set is made in under 400 ms, cold, in a fresh Node', (t) => {
  // the fastest of three fresh processes: the first make of each part, with the JIT cold, as the game's page has it
  const code = `import(${JSON.stringify(MODULE)}).then(A => { const t = performance.now(); A.generateAll(); console.log(performance.now() - t); })`;
  const runs = [0, 1, 2].map(() => Number(execFileSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8' }).trim()));
  t.diagnostic(`cold generation: ${runs.map(x => x.toFixed(0)).join(', ')} ms`);
  assert.ok(Math.min(...runs) < 400, `cold generation ${runs.map(x => x.toFixed(0)).join(', ')} ms`);
  // and warm, in this process
  generateAll();
  const s = performance.now(); generateAll();
  t.diagnostic(`warm generation: ${(performance.now() - s).toFixed(0)} ms`);
});


test('the grid: a 16th, a beat and a bar are whole samples at 48 and 24 kHz, at 132 BPM', () => {
  assert.equal(STEP % 2, 0);
  assert.equal(BEAT, 4 * STEP);
  assert.equal(BAR, 4 * BEAT);
  assert.equal(LOOP, BARS * BAR);
  assert.ok(Math.abs(BPM - 132) < 0.05, `BPM ${BPM}`);
  assert.equal(LOOP % BEAT, 0);
  assert.equal(LOOP / BEAT, 32);
});

test('every layer is the same length at 48 kHz, an exact 8 bars (32 beats)', () => {
  for (const n of LAYERS) {
    const p = parts[n];
    assert.ok(p.loop, n);
    assert.ok(p.rate === RATE || p.rate === LOW, `${n} at ${p.rate}`);
    assert.equal(p.data.length * (RATE / p.rate), LOOP, n);
    assert.equal(at48(p).length, LOOP, `${n} drawn up`);
  }
  assert.equal(parts.crowd.data.length, CROWD_LEN);
  assert.equal(CROWD_LEN / LOW, 6);
});

test('the kick pattern the bass ducks under starts on the 1 of every bar', () => {
  const k = kickSteps();
  for (let b = 0; b < BARS; b++) assert.ok(k.includes(b * 16), `bar ${b + 1}`);
  assert.ok(k.every(s => s >= 0 && s < BARS * 16));
});

// MARK: Seams and levels

// the step across the loop point against the steps either side of it, and the bend across it (a click is a spike in
// both) against the bends either side
function seam(d) {
  const N = d.length, at = i => d[((i % N) + N) % N];
  const step = Math.abs(at(0) - at(-1)), bend = Math.max(Math.abs(at(0) - 2 * at(-1) + at(-2)), Math.abs(at(1) - 2 * at(0) + at(-1)));
  let steps = 0, bends = 0;
  for (let k = 1; k <= 48; k++) {
    steps = Math.max(steps, Math.abs(at(k) - at(k - 1)), Math.abs(at(-k - 1) - at(-k - 2)));
    bends = Math.max(bends, Math.abs(at(k + 1) - 2 * at(k) + at(k - 1)), Math.abs(at(-k - 1) - 2 * at(-k - 2) + at(-k - 3)));
  }
  return { step, steps, bend, bends };
}

test('the loops come round without a click (native and drawn up to 48 kHz) and have no DC', () => {
  for (const n of [...LAYERS, 'crowd']) {
    for (const [label, d] of [['native', parts[n].data], ['48k', at48(parts[n])]]) {
      const s = seam(d);
      assert.ok(s.step <= 1.5 * s.steps + 1e-3, `${n} ${label}: step ${s.step.toFixed(4)} over the seam, ${s.steps.toFixed(4)} beside it`);
      assert.ok(s.bend <= 2 * s.bends + 1e-3, `${n} ${label}: bend ${s.bend.toFixed(4)} over the seam, ${s.bends.toFixed(4)} beside it`);
    }
    assert.ok(Math.abs(mean(parts[n].data)) < 1e-3, `${n} DC ${mean(parts[n].data)}`);
  }
});

test('the one-shots start and end silent, and sit on zero', () => {
  for (const n of ['riser', 'finish', 'best', 'cheer']) {
    const d = parts[n].data;
    assert.ok(!parts[n].loop);
    assert.ok(Math.abs(d[0]) < 0.01 && Math.abs(d[d.length - 1]) < 0.01, `${n} ends ${d[0]} ${d[d.length - 1]}`);
    assert.ok(Math.abs(mean(d)) < 0.005, `${n} DC ${mean(d)}`);
  }
  assert.ok(Math.abs(parts.finish.data.length / RATE - 2.4) < 1e-9);
  assert.ok(Math.abs(parts.best.data.length / RATE - 3) < 1e-9);
  assert.ok(Math.abs(parts.cheer.data.length / parts.cheer.rate - 1.5) < 1e-9);
});

test('every part peaks under 0.98, and its RMS is in its range', () => {
  const ranges = {
    drums: [0.08, 0.35], bass: [0.2, 0.6], pad: [0.08, 0.4], arp: [0.08, 0.35], top: [0.08, 0.35],
    riser: [0.05, 0.3], finish: [0.04, 0.3], best: [0.04, 0.3], crowd: [0.05, 0.3], cheer: [0.06, 0.35]
  };
  for (const n of PARTS) {
    const d = parts[n].data, p = peak(d), r = rms(d);
    assert.ok(p < 0.98 && p > 0.5, `${n} peak ${p}`);
    assert.ok(r >= ranges[n][0] && r <= ranges[n][1], `${n} RMS ${r.toFixed(3)} outside ${ranges[n]}`);
    assert.ok(d.every(Number.isFinite), `${n} finite`);
  }
});

test('the full mix at MASTER peaks near -12 dBFS, quieter at lower intensity', () => {
  const layers = Object.fromEntries(LAYERS.map(n => [n, at48(parts[n])]));
  const level = x => {
    const g = layerGains(x), mix = new Float32Array(LOOP);
    for (const n of LAYERS) { const d = layers[n], k = MIX[n] * g[n]; for (let i = 0; i < LOOP; i++) mix[i] += d[i] * k; }
    return peak(mix) * MASTER;
  };
  const full = dB(level(1)), cruise = dB(level(0.3));
  assert.ok(full > -13 && full < -11, `full mix ${full.toFixed(1)} dBFS`);
  assert.ok(cruise < full, `cruising ${cruise.toFixed(1)} dBFS`);
  assert.equal(MASTER, 0.35);
});

test('the intensity brings the layers in: ~0.3 drums, bass, pad; ~0.6 the arp; 1 the top', () => {
  const g0 = layerGains(0.3), g6 = layerGains(0.6), g1 = layerGains(1);
  assert.ok(g0.drums === 1 && g0.bass === 1 && g0.pad === 1 && g0.arp === 0 && g0.top === 0);
  assert.ok(g6.arp === 1 && g6.top === 0);
  assert.ok(g1.top === 1 && g1.arp > 0 && g1.arp < 1);
  assert.deepEqual(layerGains(-1), layerGains(0));
  assert.deepEqual(layerGains(2), layerGains(1));
});

// MARK: The riser

test('the riser lands its downbeat on sample 144000, 3.000 s after it starts, after a breath of silence', () => {
  const d = parts.riser.data;
  assert.equal(parts.riser.rate, RATE);
  assert.equal(RISER_DOWNBEAT, RISER_LEAD * RATE);
  assert.equal(RISER_DOWNBEAT, 144000);
  assert.equal(parts.riser.downbeat, RISER_DOWNBEAT);
  assert.equal(d.length, RISER_DOWNBEAT + Math.round(1.4 * RATE));
  let before = 0;
  for (let i = RISER_DOWNBEAT - 2400; i < RISER_DOWNBEAT; i++) before = Math.max(before, Math.abs(d[i]));
  assert.ok(before < 1e-6, `the 50 ms before the downbeat peaks at ${before}`);
  let onset = -1;
  for (let i = RISER_DOWNBEAT - 2400; i < d.length; i++) if (Math.abs(d[i]) > 0.02) { onset = i; break; }
  assert.ok(onset >= RISER_DOWNBEAT && onset < RISER_DOWNBEAT + 48, `onset at ${onset}`);
  assert.ok(peak(d.subarray(RISER_DOWNBEAT, RISER_DOWNBEAT + 4800)) > 0.5, 'the impact is the loudest thing in it');
  // the build: louder in the last count bar than the first
  assert.ok(rms(d.subarray(2 * RATE, 2.9 * RATE)) > 2 * rms(d.subarray(0, RATE)));
});

// MARK: Made the same, made fast

test('the parts are the same every time they are made', () => {
  const hash = d => { let h = 2166136261; const u = new Uint32Array(d.buffer, d.byteOffset, d.length); for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 16777619); return h >>> 0; };
  for (const n of PARTS) assert.equal(hash(makePart(n).data), hash(parts[n].data), n);
});


// MARK: RaceAudio, against a stand-in for the game's sound

// the game's sound as far as RaceAudio can tell: voices end on their own (a one-shot, its length after its pitch), and
// stop when stopped; it counts what's playing at most
function fakeSound() {
  const f = {
    now: 0, made: [], voices: [], plays: 0, maxLive: 0, sets: 0,
    samples(values, rate, name) { const s = { name, rate, length: values.length, dur: values.length / rate }; f.made.push(s); return s; },
    play(s, o = {}) {
      const v = { s, o: { volume: 1, pan: 0, pitch: 1, loop: false, ...o }, start: f.now, stopped: false };
      f.voices.push(v); f.plays++;
      f.maxLive = Math.max(f.maxLive, f.live());
      return v;
    },
    set(v, o) { f.sets++; for (const k of Object.keys(o)) if (o[k] != null) v.o[k] = o[k]; },
    stop(v) { if (v) v.stopped = true; },
    playing() { return f.voices.filter(v => !v.stopped && (v.o.loop || f.now < v.start + v.s.dur / v.o.pitch)); },
    live() { return f.playing().length; },
    named(name) { return f.playing().filter(v => v.s.name === `night run ${name}`); }
  };
  return f;
}
const DT = 1 / 60;
function frames(audio, fake, seconds, each, after) {
  for (let i = 0, n = Math.round(seconds / DT); i < n; i++) {
    fake.now += DT;
    if (each) each(fake.now);
    audio.update(DT);
    if (after) after(fake.now);
    assert.ok(fake.live() <= MAX_VOICES, `${fake.live()} voices at ${fake.now.toFixed(2)} s`);
    assert.ok(audio.voices <= MAX_VOICES);
  }
}
async function ready(opts = {}) {
  const fake = fakeSound(), on = { v: true };
  const audio = new RaceAudio({ soundOn: () => on.v, sound: fake, ...opts });
  assert.equal(audio.ready, false);
  assert.equal(await audio.prepare(), true);
  return { fake, on, audio };
}

test('prepare makes every part once, at 48 kHz for the game, and a part a step', async () => {
  const fake = fakeSound(), audio = new RaceAudio({ soundOn: () => true, sound: fake });
  let steps = 0;
  while (!audio.prepareStep()) steps++;
  assert.equal(steps + 1, PARTS.length);
  assert.equal(fake.made.length, PARTS.length);
  assert.ok(fake.made.every(s => s.rate === RATE));
  for (const n of LAYERS) assert.equal(fake.made.find(s => s.name === `night run ${n}`).length, LOOP);
  // a second RaceAudio on the same sound makes nothing new
  const again = new RaceAudio({ soundOn: () => true, sound: fake });
  await again.prepare();
  assert.equal(fake.made.length, PARTS.length);
});

test('a race: riser on the countdown, the loop on its downbeat, cheers, finish, stop; never over 8 voices', async () => {
  const { fake, audio } = await ready();
  audio.crowd(true, 0.4);
  assert.equal(audio.countdown(3), true);
  assert.equal(fake.named('riser').length, 1);
  const riserAt = fake.now;
  let loopAt = null;
  // the countdown, cheering every frame
  frames(audio, fake, 2.95, () => audio.cheer(1, Math.sin(fake.now)));
  assert.equal(fake.named('drums').length, 0, 'no loop before GO');
  assert.equal(audio.go(), true, 'GO a frame early: the loop waits for the riser');
  frames(audio, fake, 0.2, null, () => { if (loopAt === null && fake.named('drums').length) loopAt = fake.now; });
  assert.ok(loopAt !== null, 'the loop started');
  assert.ok(loopAt - riserAt >= RISER_LEAD - 1e-9 && loopAt - riserAt <= RISER_LEAD + DT + 1e-9, `loop at ${(loopAt - riserAt).toFixed(3)} s after the riser`);
  for (const n of LAYERS) assert.equal(fake.named(n).length, 1, n);
  assert.ok(fake.named('drums')[0].o.loop);
  // racing: the intensity swinging, a cheer tried every frame
  frames(audio, fake, 12, (t) => { audio.setIntensity(0.5 + 0.5 * Math.sin(t)); audio.cheer(0.8, -0.5); audio.crowd(true, 0.5 + 0.5 * Math.cos(t)); });
  assert.ok(fake.named('cheer').length <= 2);
  assert.equal(audio.finish(true), true);
  assert.equal(fake.named('best').length, 1);
  frames(audio, fake, 0.5, () => audio.cheer(1));
  for (const n of LAYERS) assert.equal(fake.named(n).length, 0, `${n} faded out after the finish`);
  frames(audio, fake, 3);
  audio.stop(0.5);
  frames(audio, fake, 0.6);
  assert.equal(fake.live(), 0, 'nothing left playing after stop');
  assert.equal(audio.voices, 0);
  assert.ok(fake.maxLive <= MAX_VOICES, `at most ${fake.maxLive}`);
});

test('the voice cap holds with everything asked at once, the cheers giving way', async () => {
  const { fake, audio } = await ready();
  audio.crowd(true, 1);
  audio.countdown(3);
  frames(audio, fake, 3.05);
  audio.go();
  // riser tail + 5 layers + crowd = 7: a cheer fits, a second doesn't
  assert.equal(audio.cheer(1), true);
  frames(audio, fake, 0.7);
  audio.cheer(1);
  assert.ok(fake.live() <= MAX_VOICES);
  audio.finish(false);
  assert.equal(fake.named('finish').length, 1, 'the stinger always gets a voice');
  assert.ok(fake.live() <= MAX_VOICES);
  frames(audio, fake, 1, () => audio.cheer(1));
  assert.ok(fake.maxLive <= MAX_VOICES, `at most ${fake.maxLive}`);
});

test('cheers: one per 0.6 s, two at once at most, none at no intensity', async () => {
  const { fake, audio } = await ready();
  assert.equal(audio.cheer(1, 0.3), true);
  assert.equal(audio.cheer(1), false, 'too soon');
  frames(audio, fake, 0.62);
  assert.equal(audio.cheer(0.5, -2), true);
  const v = fake.named('cheer');
  assert.equal(v.length, 2);
  assert.equal(v[1].o.pan, -1);
  frames(audio, fake, 0.62);
  assert.equal(audio.cheer(1), false, 'two already');
  assert.equal(audio.cheer(0), false);
  frames(audio, fake, 2);
  assert.equal(fake.named('cheer').length, 0, 'over by themselves');
  assert.equal(audio.voices, 0);
});

test('the intensity moves the layers over about a second, at MASTER x MIX', async () => {
  const { fake, audio } = await ready();
  audio.setIntensity(0.3);
  audio.go();
  frames(audio, fake, 0.1);
  const vol = n => fake.named(n)[0].o.volume;
  assert.ok(Math.abs(vol('drums') - MASTER * MIX.drums) < 1e-3);
  assert.ok(vol('top') < 1e-3 && vol('arp') < 1e-3);
  audio.setIntensity(1);
  frames(audio, fake, 0.25);
  assert.ok(vol('top') > 0.1 * MASTER * MIX.top && vol('top') < 0.75 * MASTER * MIX.top, `top at ${vol('top')} after 0.25 s`);
  frames(audio, fake, 1);
  assert.ok(vol('top') > 0.9 * MASTER * MIX.top, `top at ${vol('top')} after 1.25 s`);
  assert.equal(fake.named('drums').length, 1, 'the layers keep playing (in step) as they come and go');
  audio.dispose();
});

test('a countdown longer than the riser starts it later; one too short has none and GO starts the loop', async () => {
  const { fake, audio } = await ready();
  audio.countdown(4.5);
  assert.equal(fake.named('riser').length, 0);
  frames(audio, fake, 1.4);
  assert.equal(fake.named('riser').length, 0);
  frames(audio, fake, 0.2);
  assert.equal(fake.named('riser').length, 1);
  frames(audio, fake, 3);
  assert.equal(fake.named('drums').length, 1, 'the loop on the downbeat by itself');
  audio.stop(0);
  assert.equal(fake.live(), 0, 'stop(0) is at once');
  assert.equal(audio.countdown(1), false);
  assert.equal(fake.named('riser').length, 0);
  audio.go();
  assert.equal(fake.named('drums').length, 1);
  audio.dispose();
  assert.equal(fake.live(), 0);
});

test('dispose stops everything, and nothing plays after it', async () => {
  const { fake, audio } = await ready();
  audio.crowd(true, 1);
  audio.go();
  audio.cheer(1);
  assert.ok(fake.live() >= 7);
  audio.dispose();
  assert.equal(fake.live(), 0);
  const plays = fake.plays;
  audio.go(); audio.countdown(3); audio.cheer(1); audio.crowd(true); audio.finish(true);
  frames(audio, fake, 4);
  assert.equal(fake.plays, plays);
});

test('with the sound off nothing plays; turned off mid-race all stops; back on, the loop comes back', async () => {
  const { fake, on, audio } = await ready();
  on.v = false;
  audio.crowd(true, 1); audio.countdown(3); audio.cheer(1);
  frames(audio, fake, 3.2, () => audio.cheer(1));
  audio.go(); audio.setIntensity(1); audio.finish(true);
  frames(audio, fake, 2);
  assert.equal(fake.plays, 0);
  on.v = true;
  audio.go();
  audio.crowd(true, 1);
  assert.ok(fake.live() >= 6);
  on.v = false;
  frames(audio, fake, DT);
  assert.equal(fake.live(), 0, 'all stopped the frame the sound went off');
  on.v = true;
  frames(audio, fake, 1.1);
  assert.equal(fake.named('drums').length, 1, 'the loop back, from the top');
  audio.dispose();
});

test('a voice the game couldn\'t start (no audio yet) is retried once a second while racing', async () => {
  const { fake, audio } = await ready();
  const play = fake.play;
  fake.play = () => null;
  audio.go();
  assert.equal(fake.live(), 0);
  frames(audio, fake, 0.5);
  fake.play = play;
  frames(audio, fake, 0.6);
  assert.equal(fake.named('drums').length, 1);
  audio.dispose();
});
