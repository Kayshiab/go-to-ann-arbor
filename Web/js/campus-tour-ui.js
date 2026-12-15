import { TOUR_STOPS, restoreTour, arrivalAt, transitionTour } from './campus-tour.js';

// Inject the primary player's live position, existing authored arrivals and Lamp save/load.
export function createCampusTour({ host, stops, readPlayer, save, load }) {
  let state;
  try { state = restoreTour(load('campusTour')); } catch { state = restoreTour(null); }
  let message = '', storageWarning = '', lastView = '';
  const fields = new Map(), buttons = new Map();
  const panel = document.createElement('section');
  panel.id = 'campus-tour';
  panel.className = 'campus-tour';
  panel.setAttribute('aria-label', 'Campus Tour');
  panel.innerHTML = `
    <details>
      <summary>Campus Tour <span data-tour="progress"></span></summary>
      <div class="campus-tour-content">
        <p data-tour="destination"></p>
        <p data-tour="intro">Visit Michigan Union → The Diag → Burton Memorial Tower. Use the game’s movement, map and teleport controls. Check in on foot near ground level at each stop, in order.</p>
        <p data-tour="navigation"></p>
        <p class="campus-tour-hint" data-tour="hint"></p>
        <p class="campus-tour-message" data-tour="message" role="status" aria-live="polite"></p>
        <p class="campus-tour-hint" data-tour="storage" role="status"></p>
        <div class="campus-tour-actions">
          <button type="button" data-action="start">Start tour</button>
          <button type="button" data-action="check-in" disabled>Check in</button>
          <button type="button" data-action="restart">Restart tour</button>
          <button type="button" data-action="cancel">Cancel tour</button>
        </div>
      </div>
    </details>`;
  const field = (name) => {
    if (!fields.has(name)) fields.set(name, panel.querySelector(`[data-tour="${name}"]`));
    return fields.get(name);
  };
  const button = (name) => {
    if (!buttons.has(name)) buttons.set(name, panel.querySelector(`[data-action="${name}"]`));
    return buttons.get(name);
  };
  const details = panel.querySelector('details');
  details.open = state.status !== 'unstarted';
  host.appendChild(panel);

  function persist() {
    try {
      storageWarning = save('campusTour', state) === false ? 'Progress cannot be saved in this browser.' : '';
    } catch { storageWarning = 'Progress cannot be saved in this browser.'; }
  }
  function update() {
    const active = state.status === 'active', completed = state.status === 'completed';
    const at = arrivalAt(state, readPlayer(), stops);
    // Called by the frame loop, but only touch the DOM when the displayed values change.
    const view = JSON.stringify([state.status, state.stopIndex, at.distance === null ? null : Math.round(at.distance), at.direction, at.reason, message, storageWarning]);
    if (view === lastView) return;
    lastView = view;
    field('progress').textContent = `${state.stopIndex}/3`;
    field('destination').textContent = active ? `Next: ${stops[state.stopIndex].name}` : completed ? 'Tour complete! You visited all three landmarks.' : 'Explore the University of Michigan campus';
    field('intro').hidden = state.status !== 'unstarted';
    field('navigation').textContent = active && at.distance !== null ? `${Math.round(at.distance)} m ${at.direction} · straight-line distance` : '';
    field('hint').textContent = active ? `${at.reason || 'You’ve arrived. Check in to continue.'} Direction points to the outdoor arrival area; choose your own route around buildings and roads.` : '';
    field('message').textContent = message;
    field('storage').textContent = storageWarning;
    button('start').hidden = active;
    button('start').textContent = completed ? 'Replay tour' : 'Start tour';
    button('check-in').hidden = !active;
    button('check-in').disabled = !at.eligible;
    button('restart').hidden = !active;
    button('cancel').hidden = state.status === 'unstarted';
  }
  function onClick(event) {
    const action = event.target.closest('button[data-action]')?.dataset.action;
    if (!action) return;
    const before = state;
    // Re-read the player on click: a previously enabled button cannot check in after moving away.
    state = transitionTour(state, action, readPlayer(), stops);
    if (action === 'check-in' && state.stopIndex === before.stopIndex) { update(); return; }
    message = action === 'check-in' ? `Visited ${stops[before.stopIndex].name}. ${stops[before.stopIndex].description}` : action === 'cancel' ? 'Tour cancelled. Start again whenever you like.' : '';
    persist();
    update();
    // A removed/disabled check-in must not trap keyboard focus. Clicks after an advance are also
    // revalidated against the next stop, so repeated input cannot skip a destination.
    if (action === 'check-in') (state.status === 'completed' ? button('start') : button('restart')).focus();
  }
  const abort = new AbortController();
  panel.addEventListener('click', onClick, { signal: abort.signal });
  // Space/Enter operate native controls without also jumping; movement keys still reach the game.
  panel.addEventListener('keydown', (event) => {
    if (['Space', 'Enter'].includes(event.code)) event.stopPropagation();
  }, { signal: abort.signal });
  update();
  return {
    update,
    snapshot: () => ({ ...state }),
    restore(value) { state = restoreTour(value); message = ''; details.open = state.status !== 'unstarted'; update(); },
    dispose() { abort.abort(); panel.remove(); }
  };
}
