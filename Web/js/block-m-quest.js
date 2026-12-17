import { DIAG_M_CENTER, DIAG_M_RADIUS } from './diag-m.js';
import { groundHeight } from './terrain.js';

const OBJECTIVE_RADIUS = 8;
const GROUND_TOLERANCE = 0.45; // Allows the game's 0.22 m sidewalks and ordinary ground transitions.
const OBJECTIVES = [
  {
    x: 820, z: 20, // Ingalls Mall, east of Burton Tower and clear of the League.
    riddle: 'I have four faces and no eyes. My bronze voices tell the hour. Stand where you can look up at me.'
  },
  {
    x: 769, z: 93, // In front of Hill’s south-facing lobby, beyond its steps.
    riddle: 'I wear a row of columns. Inside, a whisper can reach the back row. Find the doors where the audience gathers.'
  },
  {
    x: 614, z: 492.5, // The approach to the Union portal on the west side of State Street.
    riddle: 'I wear a crown of stone above my red-brick walls. Students come from across campus to gather under my roof. Find my front steps on State Street.'
  }
];
const ENDING = 'Your exam ticket is whole again. The curse is lifted. Good luck on your final!';

function insideZone(position, center, radius) {
  const dx = position.x - center.x, dz = position.z - center.z;
  return dx * dx + dz * dz <= radius * radius;
}

export function createBlockMQuest(panel) {
  const intro = panel.querySelector('[data-quest-intro]');
  const clue = panel.querySelector('[data-quest-clue]');
  const progress = panel.querySelector('[data-quest-progress]');
  const words = panel.querySelector('[data-quest-words]');
  let state = 'idle';
  let solved = 0;

  function render() {
    const idle = state === 'idle';
    panel.hidden = idle;
    intro.hidden = state === 'complete';
    clue.textContent = idle ? '' : state === 'complete' ? ENDING : OBJECTIVES[solved].riddle;
    progress.textContent = idle ? '' : `${solved}/${OBJECTIVES.length}`;
    words.hidden = solved === 0;
    for (const [index, word] of Array.from(words.children).entries()) {
      word.hidden = index >= solved;
    }
  }

  render();

  return {
    // how the curse stands, for the one Active panel (main.js activeQuestRows): the riddle to solve and where it leads
    get progress() {
      const at = state === 'active' ? OBJECTIVES[solved] : null;
      return { state, solved, total: OBJECTIVES.length, riddle: at?.riddle ?? null, where: at && { x: at.x, z: at.z } };
    },
    update(controllerManager) {
      if (state === 'complete' || controllerManager.activeMode !== 'person') return;
      const person = controllerManager.entities.person;
      if (!person.grounded || person.fallen || person.riding || person.onBus || person.swing || person.sitting || person.chute || person.swimming) return;

      const { position } = person;
      if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y) || !Number.isFinite(position.z)) return;

      const center = state === 'idle' ? DIAG_M_CENTER : OBJECTIVES[solved];
      const radius = state === 'idle' ? DIAG_M_RADIUS : OBJECTIVE_RADIUS;
      if (!insideZone(position, center, radius)) return;
      const ground = groundHeight(position.x, position.z);
      if (!Number.isFinite(ground) || Math.abs(position.y - ground) > GROUND_TOLERANCE) return;

      if (state === 'idle') {
        state = 'active';
      } else {
        solved++;
        if (solved === OBJECTIVES.length) state = 'complete';
      }
      render();
    },
    reset() {
      state = 'idle';
      solved = 0;
      render();
    }
  };
}
