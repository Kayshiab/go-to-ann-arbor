const BOOBER_HAIL_RANGE = 10;
const AVAILABLE = 'available';
const HAILED = 'hailed';
const BOARDED = 'boarded';
const EN_ROUTE = 'en-route';
const ARRIVING = 'arriving';

function createBooberRideState() {
  return { phase: AVAILABLE, playerId: null, requestedAt: 0 };
}

function hailBoober(state, { inRange, playerAvailable, booberAvailable, playerId, now = 0 }) {
  if (state.phase !== AVAILABLE) return { accepted: false, reason: 'already-booked', state };
  if (!inRange) return { accepted: false, reason: 'out-of-range', state };
  if (!playerAvailable || !booberAvailable) return { accepted: false, reason: 'unavailable', state };
  return {
    accepted: true,
    reason: null,
    state: { phase: HAILED, playerId, requestedAt: now }
  };
}

function cancelBooberHail(state, playerId) {
  if (state.phase !== HAILED || state.playerId !== playerId) return { cancelled: false, state };
  return { cancelled: true, state: createBooberRideState() };
}

function boardBoober(state, playerId, now = 0) {
  if (state.phase !== HAILED || state.playerId !== playerId) return { boarded: false, state };
  return { boarded: true, state: { ...state, phase: BOARDED, boardedAt: now } };
}

function setBooberDestination(state, playerId, destination, now = 0) {
  if (![BOARDED, EN_ROUTE, ARRIVING].includes(state.phase) || state.playerId !== playerId
    || !destination || !Number.isFinite(destination.x) || !Number.isFinite(destination.z)) {
    return { accepted: false, state };
  }
  return { accepted: true, state: { ...state, phase: EN_ROUTE, destination: { ...destination }, destinationSetAt: now } };
}

function arriveBoober(state, playerId, now = 0) {
  if (state.phase !== EN_ROUTE || state.playerId !== playerId) return { arrived: false, state };
  return { arrived: true, state: { ...state, phase: ARRIVING, arrivedAt: now } };
}

function finishBooberRide(state, playerId) {
  if (![BOARDED, EN_ROUTE, ARRIVING].includes(state.phase) || state.playerId !== playerId) return { finished: false, state };
  return { finished: true, state: createBooberRideState() };
}

export { BOOBER_HAIL_RANGE, createBooberRideState, hailBoober, cancelBooberHail, boardBoober, setBooberDestination, arriveBoober, finishBooberRide };
