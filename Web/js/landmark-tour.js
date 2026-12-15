export const TOUR_STOPS = [
  { id: 'kerrytown', name: 'Kerrytown' },
  { id: 'burton', name: 'Burton Memorial Tower' },
  { id: 'stadium', name: 'Michigan Stadium' },
];

export function createLandmarkTour({ saved, save, destinations, groundHeight, map, notify, panel, tracker }) {
  const valid = saved?.version === 1 && Number.isInteger(saved.completed)
    && saved.completed >= 0 && saved.completed <= TOUR_STOPS.length;
  let completed = valid ? saved.completed : null;
  if (!valid && saved != null) save(null);
  let route = null;
  let routeReleased = false;
  let lastStatus = '';
  const status = panel.querySelector('[data-tour-status]');
  const start = panel.querySelector('[data-tour-start]');
  const cancel = panel.querySelector('[data-tour-cancel]');
  const showRouteButton = panel.querySelector('[data-tour-route]');
  const active = () => completed !== null && completed < TOUR_STOPS.length;

  function saveProgress() {
    save(completed === null ? null : { version: 1, completed });
  }

  function clearOwnedRoute() {
    if (map.waypoint === route) map.waypoint = null;
    route = null;
  }

  function takeRouteOwnership() {
    // A player can replace the tour route from the map. Do not later clear or
    // overwrite that waypoint just because the tour still has an active stop.
    if (route && map.waypoint !== route) {
      route = null;
      // Teleporting and the map's arrival detection clear routes automatically.
      // Only a replacement waypoint should suppress routing to later stops.
      routeReleased = map.waypoint !== null;
    }
  }

  function showRoute() {
    if (!active()) return;
    takeRouteOwnership();
    if (route || routeReleased) return;
    const stop = TOUR_STOPS[completed];
    route = { ...destinations[stop.id], name: stop.name };
    map.waypoint = route;
  }

  function render(position) {
    let distance = '';
    let message = 'Visit Kerrytown, Burton Memorial Tower, and Michigan Stadium. Reach each stop at ground level. Follow the map route.';
    if (active()) {
      const stop = TOUR_STOPS[completed];
      const point = destinations[stop.id];
      distance = position ? ` · ${Math.round(Math.hypot(position.x - point.x, position.z - point.z))} m away` : '';
      message = `${completed} of 3 visited · Next: ${stop.name}${distance}. Arrive within 40 m and 20 m of ground level.`;
    } else if (completed === TOUR_STOPS.length) {
      message = 'Tour complete! You visited all three Ann Arbor landmarks.';
    }
    if (message === lastStatus) return;
    lastStatus = message;
    status.textContent = message;
    tracker.hidden = !active();
    if (active()) tracker.textContent = `Tour · ${completed}/3 · ${TOUR_STOPS[completed].name}${distance}`;
    start.hidden = active();
    start.textContent = completed === TOUR_STOPS.length ? 'Replay tour' : 'Start tour';
    cancel.hidden = !active();
    showRouteButton.hidden = !active();
  }

  function clear() {
    clearOwnedRoute();
    routeReleased = false;
    completed = null;
    saveProgress();
    lastStatus = '';
    render();
  }

  start.onclick = () => {
    completed = 0;
    routeReleased = false;
    saveProgress();
    showRoute();
    lastStatus = '';
    render();
    notify('Tour started · First stop: Kerrytown', 3);
  };
  cancel.onclick = () => {
    clear();
    notify('Tour cancelled', 2);
  };
  showRouteButton.onclick = () => {
    clearOwnedRoute();
    routeReleased = false;
    showRoute();
  };
  showRoute();
  render();

  return {
    reset: clear,
    update(position) {
      if (!active()) return;
      takeRouteOwnership();
      const stop = TOUR_STOPS[completed];
      const point = destinations[stop.id];
      const atStop = Math.hypot(position.x - point.x, position.z - point.z) <= 40;
      const nearGround = Math.abs(position.y - groundHeight(point.x, point.z)) <= 20;
      if (atStop && nearGround) {
        clearOwnedRoute();
        completed++;
        saveProgress();
        showRoute();
        lastStatus = '';
        notify(completed === TOUR_STOPS.length
          ? 'Tour complete · All 3 landmarks visited!'
          : `${stop.name} visited · Next: ${TOUR_STOPS[completed].name}`, 4);
      }
      render(position);
    },
  };
}
