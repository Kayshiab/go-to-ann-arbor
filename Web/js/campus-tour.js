// Ordered quest logic: no DOM, rendering, storage or city dependencies.
export const ARRIVAL_RADIUS = 18; // metres, horizontal
export const GROUND_TOLERANCE = 1.5; // person positions are at their feet

// Descriptions adapted from campus-landmarks.js and diag-m.js.
export const TOUR_STOPS = Object.freeze([
  Object.freeze({ id: 'union', name: 'Michigan Union',
    description: 'Pond & Pond’s 1919 Michigan Union has Collegiate Gothic red brick, limestone trim and a turreted entrance on State Street.' }),
  Object.freeze({ id: 'diag', name: 'The Diag',
    description: 'The bronze block M sits where the Diag’s campus walks meet. Students say stepping on it before your first blue book exam means you’ll fail it.' }),
  Object.freeze({ id: 'burton', name: 'Burton Memorial Tower',
    description: 'Albert Kahn’s 1936 limestone tower rises 192 feet, with clock faces and a high carillon bell chamber.' })
]);

const initial = () => ({ version: 1, status: 'unstarted', stopIndex: 0 });
export function restoreTour(value) {
  if (value?.version !== 1 || !Number.isInteger(value.stopIndex)) return initial();
  const { status, stopIndex } = value;
  if ((status === 'unstarted' && stopIndex === 0) ||
      (status === 'active' && stopIndex >= 0 && stopIndex < TOUR_STOPS.length) ||
      (status === 'completed' && stopIndex === TOUR_STOPS.length)) {
    return { version: 1, status, stopIndex };
  }
  return initial();
}

export function arrivalAt(state, player, stops) {
  const stop = state.status === 'active' ? stops[state.stopIndex] : null;
  if (!stop || !player || ![player.x, player.y, player.z, player.groundY, stop.x, stop.z].every(Number.isFinite)) {
    return { distance: null, direction: '', eligible: false, reason: 'Travel to the current stop.' };
  }
  const dx = stop.x - player.x, dz = stop.z - player.z;
  const distance = Math.hypot(dx, dz);
  // North is -z; clockwise from north.
  const bearing = (Math.atan2(dx, -dz) + Math.PI * 2) % (Math.PI * 2);
  const direction = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(bearing / (Math.PI / 4)) % 8];
  let reason = '';
  if (distance > ARRIVAL_RADIUS) reason = `Get within ${ARRIVAL_RADIUS} m of the stop.`;
  else if (player.mode !== 'person' || player.riding) reason = 'Get out and check in on foot.';
  else if (Math.abs(player.y - player.groundY) > GROUND_TOLERANCE) reason = 'Return to ground level to check in.';
  return { distance, direction, eligible: !reason, reason };
}

export function transitionTour(value, action, player, stops) {
  const state = restoreTour(value);
  if (action === 'cancel') return initial();
  if (action === 'start' || action === 'restart') return { version: 1, status: 'active', stopIndex: 0 };
  if (action !== 'check-in' || !arrivalAt(state, player, stops).eligible) return state;
  const stopIndex = state.stopIndex + 1;
  return { version: 1, status: stopIndex === TOUR_STOPS.length ? 'completed' : 'active', stopIndex };
}
