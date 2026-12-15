import { load, save } from '../lamp-game.js';

const steps = [
  ['start-clue-hunt', 'Clue Hunt', 'Follow the route to unlock a clue. Find the object on foot, then choose Check clue beside it.'],
  ['start-landmark-walk', 'Landmark Walk', 'Visit three Ann Arbor landmarks in a shuffled order. Arrive on foot and the route updates to your next stop.'],
  ['open-postcard', 'Postcard Challenge', 'Visit Graffiti Alley and line up your camera with the reference photo. Take a matching shot to keep the postcard.'],
  ['play-darts', 'Parachute Darts', 'Drop over Pioneer High’s track and steer for the bullseye. Open your parachute for a safe landing and try to beat your closest distance.']
];
const seenKey = 'feature-guide-seen-v1';

export function setupFeatureGuide() {
  const panel = document.getElementById('feature-guide');
  const launcher = document.getElementById('open-feature-guide');
  const next = document.getElementById('guide-next');
  const skip = document.getElementById('guide-skip');
  const events = new AbortController();
  const options = { signal: events.signal };
  let index = 0;
  let target = null;
  let returnFocus = false;

  function position() {
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const center = rect.left + rect.width / 2;
    const left = Math.max(12, Math.min(center - panel.offsetWidth / 2, innerWidth - panel.offsetWidth - 12));
    const above = rect.bottom + 14 + panel.offsetHeight > innerHeight && rect.top >= panel.offsetHeight + 14;
    panel.classList.toggle('above', above);
    panel.style.left = left + 'px';
    panel.style.top = (above ? rect.top - panel.offsetHeight - 14 : rect.bottom + 14) + 'px';
    panel.style.setProperty('--arrow', Math.max(14, Math.min(center - left, panel.offsetWidth - 14)) + 'px');
  }

  function show(step) {
    target?.classList.remove('guide-target');
    index = step;
    const [id, title, description] = steps[index];
    target = document.getElementById(id);
    target.classList.add('guide-target');
    document.body.classList.add('guiding-features');
    document.getElementById('guide-step').textContent = (index + 1) + ' of ' + steps.length;
    document.getElementById('guide-title').textContent = title;
    document.getElementById('guide-description').textContent = description;
    next.textContent = index === steps.length - 1 ? 'Finish' : 'Next';
    panel.hidden = false;
    position();
    next.focus({ preventScroll: true });
  }

  function close(remember = true) {
    if (!target) return;
    target.classList.remove('guide-target');
    target = null;
    panel.hidden = true;
    document.body.classList.remove('guiding-features');
    if (remember) save(seenKey, true);
  }

  function finish() {
    close();
    if (returnFocus) launcher.focus({ preventScroll: true });
  }

  const layout = new ResizeObserver(position);
  layout.observe(launcher.closest('.hud'));
  layout.observe(panel);
  window.addEventListener('resize', position, options);
  launcher.addEventListener('click', e => {
    returnFocus = e.detail === 0;
    show(0);
  }, options);
  skip.addEventListener('click', finish, options);
  next.addEventListener('click', () => index + 1 < steps.length ? show(index + 1) : finish(), options);
  // Players can select an activity or start exploring directly from any step.
  document.addEventListener('pointerdown', e => {
    if (target && !panel.contains(e.target)) close();
  }, { ...options, capture: true });
  document.addEventListener('keydown', e => {
    if (!target) return;
    if (e.key === 'Escape') {
      e.stopPropagation();
      finish();
    } else if (panel.contains(e.target) && ['Enter', ' ', 'Tab'].includes(e.key)) {
      e.stopPropagation(); // let the button act without sending Jump to the player
    } else if (!['Shift', 'Tab'].includes(e.key)) {
      close();
    }
  }, { ...options, capture: true });

  return {
    /** Opens the guide on a first visit. Returns whether it opened, so the game shows one welcome popup at a time. */
    welcome() {
      if (events.signal.aborted || load(seenKey) || !launcher.getClientRects().length) return false;
      show(0);
      return true;
    },
    dispose() {
      close(false);
      events.abort();
      layout.disconnect();
    }
  };
}
