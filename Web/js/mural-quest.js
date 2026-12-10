import { ART_PLACES, MURALS } from './art-places.js';

const viewingRadius = 12;
const stops = [
  {
    paint: 'pretzels',
    clue: 'Look for an orange mural on South Fourth Avenue, just south of East Liberty.',
    question: 'What is painted in the middle of the pretzels?',
    choices: ['A clock', 'A brass bell', 'A lantern'],
    answer: 'A brass bell'
  },
  {
    paint: 'sailboat',
    clue: 'Head toward West Washington and South Ashley. Look for a painted field on a north-facing wall.',
    question: 'What is the seated figure holding?',
    choices: ['A toy sailboat', 'A bouquet', 'A folded map'],
    answer: 'A toy sailboat'
  },
  {
    paint: 'flowers',
    clue: 'Cross to the west side of Ashley near West Washington. Look for a teal mural facing the street.',
    question: 'What is growing across the teal wall?',
    choices: ['Fern fronds', 'Pine saplings', 'Pink and yellow flowers'],
    answer: 'Pink and yellow flowers'
  }
].map((stop) => {
  const mural = MURALS.find((entry) => entry.paint === stop.paint && entry.place !== false);
  const place = ART_PLACES.find((entry) => entry.short === mural.short);
  return { ...stop, mural, place };
});

export const QUEST_MURALS = stops.map(({ mural }) => mural);

const messages = {
  vehicle: 'Switch to Walk and approach the mural.',
  distant: 'Get closer to the mural to unlock the question.',
  complete: 'Postcard complete!'
};

export function createMuralQuest({ controller, map, previews }) {
  const button = document.getElementById('btn-mural-quest');
  const notebook = document.getElementById('mural-quest');
  const progress = document.getElementById('mural-quest-progress');
  const clue = document.getElementById('mural-quest-clue');
  const status = document.getElementById('mural-quest-status');
  const answers = document.getElementById('mural-quest-answers');
  const postcard = document.getElementById('mural-quest-postcard');
  const mapButton = document.getElementById('mural-quest-map');
  const replayButton = document.getElementById('mural-quest-replay');
  const stampList = document.getElementById('mural-quest-stamps');
  const stamps = stops.map(({ paint, mural }) => {
    const stamp = document.createElement('li');
    stamp.className = 'mural-quest-stamp';
    stamp.hidden = true;
    const picture = document.createElement('img');
    picture.src = previews.get(paint);
    picture.alt = '';
    const artist = document.createElement('span');
    artist.textContent = mural.artist;
    stamp.append(picture, mural.short, artist);
    return stamp;
  });
  stampList.replaceChildren(...stamps);

  let stopIndex = 0;
  let shownStop = -1;
  let shownPhase;
  let waypoint;

  function phase(stop) {
    if (!stop) return 'complete';
    const person = controller.entities.person;
    if (controller.activeMode !== 'person' || person.riding || person.onBus || person.chute) return 'vehicle';
    const { x, z } = person.position;
    return Math.hypot(x - stop.place.x, z - stop.place.z) <= viewingRadius ? 'ready' : 'distant';
  }

  function render() {
    const stop = stops[stopIndex];
    if (stopIndex !== shownStop) {
      shownStop = stopIndex;
      shownPhase = undefined;
      progress.textContent = `${stopIndex} of ${stops.length} stamps`;
      clue.hidden = !stop;
      clue.textContent = stop?.clue ?? '';
      postcard.hidden = stopIndex === 0;
      stamps.forEach((stamp, index) => { stamp.hidden = index >= stopIndex; });
      mapButton.hidden = !stop;
      replayButton.hidden = Boolean(stop);
      const choices = (stop?.choices ?? []).map((answer) => {
        const choice = document.createElement('button');
        choice.className = 'pop-item';
        choice.type = 'button';
        choice.dataset.answer = answer;
        choice.textContent = answer;
        return choice;
      });
      answers.replaceChildren(...choices);
    }
    const next = phase(stop);
    if (next === shownPhase) return;
    shownPhase = next;
    status.textContent = next === 'ready' ? stop.question : messages[next];
    answers.hidden = next !== 'ready';
  }

  function clearQuestWaypoint() {
    if (waypoint && map.waypoint === waypoint) map.waypoint = null;
    waypoint = null;
  }

  function reset() {
    stopIndex = 0;
    clearQuestWaypoint();
    shownPhase = undefined;
    render();
  }

  notebook.addEventListener('beforetoggle', (event) => {
    if (event.newState !== 'open') return;
    shownPhase = undefined;
    render();
  });
  // Keep keyboard activation inside the notebook from also steering the player.
  notebook.addEventListener('keydown', (event) => event.stopPropagation());
  button.addEventListener('keydown', (event) => {
    if (event.code === 'Space') event.stopPropagation();
  });

  answers.addEventListener('click', (event) => {
    const choice = event.target.closest('button[data-answer]');
    if (!choice) return;
    const stop = stops[stopIndex];
    if (phase(stop) !== 'ready') {
      render();
      return;
    }
    if (choice.dataset.answer !== stop.answer) {
      status.textContent = `Try again. ${stop.question}`;
      return;
    }
    stopIndex += 1;
    clearQuestWaypoint();
    render();
    (stopIndex === stops.length ? postcard : clue).focus();
  });

  mapButton.addEventListener('click', () => {
    const stop = stops[stopIndex];
    if (!stop) return;
    const { x, z } = stop.place;
    waypoint = { x, z, name: 'Mural clue', arrivalRadius: viewingRadius };
    map.waypoint = waypoint;
    map.toggleFullMap(true);
    map.viewCenterX = x;
    map.viewCenterZ = z;
    map.viewZoom = Math.max(map.viewZoom, 1.2);
    map.renderFullMap();
  });

  replayButton.addEventListener('click', () => {
    reset();
    clue.focus();
  });

  return {
    update() {
      if (notebook.matches(':popover-open')) render();
    },
    reset
  };
}
