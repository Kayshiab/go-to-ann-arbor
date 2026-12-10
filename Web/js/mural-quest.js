import { ART_PLACES, PRETZEL_BELL_MURAL } from './art-places.js';

const mural = ART_PLACES.find((place) => place.short === PRETZEL_BELL_MURAL.short);
const viewingRadius = 12;
const question = 'What is painted in the middle of the pretzels?';
const messages = {
  vehicle: 'Switch to Walk and approach the mural.',
  distant: 'Get closer to the mural to unlock the question.',
  ready: question,
  complete: 'Mural found!'
};

export function createMuralQuest({ controller, map }) {
  const button = document.getElementById('btn-mural-quest');
  const notebook = document.getElementById('mural-quest');
  const progress = document.getElementById('mural-quest-progress');
  const clue = document.getElementById('mural-quest-clue');
  const status = document.getElementById('mural-quest-status');
  const answers = document.getElementById('mural-quest-answers');
  const stamp = document.getElementById('mural-quest-stamp');
  const mapButton = document.getElementById('mural-quest-map');
  let complete = false;
  let shownPhase;
  let waypoint;

  function phase() {
    if (complete) return 'complete';
    const person = controller.entities.person;
    if (controller.activeMode !== 'person' || person.riding || person.onBus || person.chute) return 'vehicle';
    const { x, z } = person.position;
    return Math.hypot(x - mural.x, z - mural.z) <= viewingRadius ? 'ready' : 'distant';
  }

  function render() {
    const next = phase();
    if (next === shownPhase) return;
    shownPhase = next;
    progress.textContent = complete ? '1 of 1 stamps' : '0 of 1 stamps';
    clue.hidden = complete;
    status.textContent = messages[next];
    answers.hidden = next !== 'ready';
    stamp.hidden = !complete;
    stamp.textContent = complete ? mural.name : '';
    mapButton.hidden = complete;
  }

  function clearQuestWaypoint() {
    if (waypoint && map.waypoint === waypoint) map.waypoint = null;
    waypoint = null;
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
    if (phase() !== 'ready') {
      render();
      return;
    }
    if (choice.dataset.answer !== 'bell') {
      status.textContent = `Try again. ${question}`;
      return;
    }
    complete = true;
    clearQuestWaypoint();
    render();
    stamp.focus();
  });

  mapButton.addEventListener('click', () => {
    waypoint = { x: mural.x, z: mural.z, name: 'Mural clue' };
    map.waypoint = waypoint;
    map.toggleFullMap(true);
    map.viewCenterX = mural.x;
    map.viewCenterZ = mural.z;
    map.viewZoom = Math.max(map.viewZoom, 1.2);
    map.renderFullMap();
  });

  return {
    update() {
      if (notebook.matches(':popover-open')) render();
    },
    reset() {
      complete = false;
      clearQuestWaypoint();
      shownPhase = undefined;
    }
  };
}
