import { random, sound } from '../lamp-game.js';

const openers = [
  ['I know the DJ', '“So do I. She’s my roommate. Come say hi after the set.”'],
  ['Is this the line for office hours?', '“Only if you have a question about the bass drop.”']
];

function element(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

function button(text, action) {
  const el = element('button', text);
  el.type = 'button';
  el.addEventListener('click', action);
  return el;
}

function admit(ctx) {
  const hour = ctx.hour();
  if (hour >= 21 || hour < 3) return true;
  ctx.body.replaceChildren(element('p', 'Closed. Open 21:00–03:00. Choose Night (23:00) on the toolbar to visit.'));
  return false;
}

function openRicks(ctx) {
  if (!admit(ctx)) return;
  const { body, progress } = ctx;
  body.append(element('p', 'The line outside Rick’s shuffles forward. Someone turns to you. What do you say?'));
  for (const [opener, reply] of openers) {
    body.append(button(opener, () => {
      if (!admit(ctx)) return;
      const earned = progress.complete('ricks-chat');
      body.replaceChildren(element('blockquote', reply), element('p', earned
        ? 'Earned 1 Social point. Spend it on Connections in Skills to get your guest-list wristband.'
        : 'You’ve already earned the Social point for this conversation.'));
    }));
  }
}

const padNames = ['Kick', 'Clap', 'Hat'];
const padSounds = [];
function playSound(ctx, pad) {
  if (!ctx.soundOn?.()) return;
  padSounds[pad] ??= sound.tone([
    { wave: 'sine', from: 145, to: 42, hold: 0.03, release: 0.15 },
    { wave: 'noise', hold: 0.035, release: 0.07 },
    { wave: 'triangle', from: 1230, to: 950, hold: 0.01, release: 0.045 }
  ][pad - 1]);
  sound.play(padSounds[pad], { volume: 0.52 });
}

// Each completed round adds one note to the riff the player already knows.
export function openParty(ctx, nextPad = () => 1 + Math.floor(random() * 3)) {
  const { body, progress, signal } = ctx;
  if (!progress.has('connections')) {
    body.replaceChildren(element('p', 'Guest-list wristband required.'));
    return;
  }
  if (!admit(ctx)) return;

  const status = element('p', 'The host checks your wristband and waves you up to the DJ booth.');
  status.setAttribute('aria-live', 'polite');
  const score = element('p', `Personal best · ${progress.best}/6 rounds`);
  const padRow = element('div', '');
  const pads = padNames.map((name, i) => {
    const pad = button(`${i + 1} · ${name}`, () => press(i + 1));
    pad.dataset.pad = String(i + 1);
    pad.disabled = true;
    padRow.append(pad);
    return pad;
  });
  const start = button('Start set', startRun);
  body.append(status, score, padRow, start);
  start.focus();

  let sequence = [], streak = 0, index = 0, listening = false, timer;
  signal.addEventListener('abort', () => clearTimeout(timer), { once: true });

  function startRun() {
    if (!admit(ctx)) return;
    sequence = [nextPad(), nextPad(), nextPad()];
    streak = 0;
    start.hidden = true;
    playRound();
  }

  function playRound() {
    listening = false;
    index = 0;
    for (const pad of pads) pad.disabled = true;
    const round = `Round ${streak + 1} · ${sequence.length} notes`;
    status.textContent = `${round} · Watch the pads.`;
    let beat = 0;
    function showBeat() {
      if (beat === sequence.length) {
        listening = true;
        status.textContent = `${round} · Your turn.`;
        for (const pad of pads) pad.disabled = false;
        pads[0].focus();
        return;
      }
      const note = sequence[beat++];
      const pad = pads[note - 1];
      pad.style.outline = '3px solid #ffcb05';
      status.textContent = `Beat ${beat} of ${sequence.length} · ${note} · ${padNames[note - 1]}`;
      playSound(ctx, note);
      timer = setTimeout(() => {
        pad.style.outline = '';
        status.textContent = `${round} · Watch the pads.`;
        timer = setTimeout(showBeat, 180);
      }, 500);
    }
    timer = setTimeout(showBeat, 650);
  }

  function press(note) {
    if (!listening || signal.aborted) return;
    if (!admit(ctx)) { listening = false; return; }
    playSound(ctx, note);
    if (sequence[index] !== note) {
      finish(`Missed beat ${index + 1}.`);
      return;
    }
    index++;
    status.textContent = `${padNames[note - 1]} · ${index}/${sequence.length} correct`;
    if (index < sequence.length) return;
    progress.recordBest(++streak);
    score.textContent = `Personal best · ${progress.best}/6 rounds`;
    if (streak === 6) finish('Full set complete!');
    else {
      sequence.push(nextPad());
      playRound();
    }
  }

  function finish(message) {
    listening = false;
    for (const pad of pads) pad.disabled = true;
    status.textContent = `${message} Streak · ${streak}/6 rounds.`;
    start.textContent = 'Retry';
    start.hidden = false;
    start.focus();
  }
}

export const activities = [
  { id: 'ricks', branch: 'social', name: 'Rick’s', x: 1146, z: 572, open: openRicks },
  { id: 'hill-party', branch: 'social', name: 'Hill Street house party', x: 1169, z: 847, requires: 'connections', open: openParty }
];
