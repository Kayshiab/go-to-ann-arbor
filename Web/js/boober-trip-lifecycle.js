import { arriveBoober, createBooberRideState } from './boober-ride-state.js';

function planBooberPickupRelease(state, { endingTrip = false, holdMs = 0, now = 0 } = {}) {
  if (endingTrip) {
    const holding = holdMs > 0;
    return {
      state: {
        ...state,
        phase: holding ? 'stopped' : 'moving',
        stopId: holding ? 'alight' : null,
        stoppedUntil: holding ? now + holdMs : 0
      },
      resumeCircuit: true
    };
  }
  if (state?.phase === 'stopped' && Number.isFinite(holdMs) && holdMs > 0) {
    return {
      state: { ...state, stoppedUntil: Math.max(state.stoppedUntil || 0, now + holdMs) },
      resumeCircuit: false
    };
  }
  return { state, resumeCircuit: false };
}

function booberPlayerSnapshotPosition(entity, { includeSpeed = false } = {}) {
  if (!entity) return null;
  const position = entity.booberRideExit || entity.position;
  if (!position || ![position.x, position.y, position.z].every(Number.isFinite)) return null;
  const heading = Number.isFinite(position.heading) ? position.heading : entity.heading;
  if (!Number.isFinite(heading)) return null;
  const snapshot = {
    x: position.x, y: position.y, z: position.z,
    heading
  };
  if (includeSpeed) snapshot.speed = entity.booberRideExit ? 0 : (entity.speed || 0);
  return snapshot;
}

function resetBooberRideForRestore({ passenger, leaveBoober, releasePickup } = {}) {
  const wasRiding = !!passenger?.booberRide;
  if (wasRiding) {
    let left = false;
    try { left = typeof leaveBoober === 'function' && leaveBoober(passenger.booberRideExit); }
    catch { left = false; }
    if (!left) {
      passenger.booberRide = null;
      passenger.booberRideExit = null;
    }
  }
  releasePickup?.();
  return { state: createBooberRideState(), wasRiding };
}

function performBooberSkip({ rideState, playerId, tripPhase, skip, now = 0 } = {}) {
  const unchanged = { accepted: false, state: rideState };
  if (tripPhase !== 'en-route' || rideState?.phase !== 'en-route' || rideState.playerId !== playerId) {
    return { ...unchanged, reason: 'The Boober has no active destination.' };
  }
  if (typeof skip !== 'function') return { ...unchanged, reason: 'The Boober cannot skip to that destination yet.' };
  const result = skip();
  if (!result?.accepted) {
    return { ...unchanged, reason: result?.reason || 'The Boober cannot skip to that destination yet.' };
  }
  const arrival = arriveBoober(rideState, playerId, now);
  return arrival.arrived
    ? { accepted: true, state: arrival.state, destination: result.destination }
    : { ...unchanged, reason: 'The Boober ride is no longer active.' };
}

function booberTripNeedsReplan(trip, { remainingRoute, currentEdge, nearStop = false, stopClear } = {}) {
  if (!trip || trip.phase !== 'en-route') return false;
  return !trip.stop?.edge || trip.stop.edge.closed || !Array.isArray(remainingRoute) || !remainingRoute.length
    || remainingRoute[0] !== currentEdge || remainingRoute.some((edge) => edge.closed)
    || (nearStop && (typeof stopClear !== 'function' || !stopClear(trip.stop)));
}

export {
  planBooberPickupRelease,
  booberPlayerSnapshotPosition,
  resetBooberRideForRestore,
  performBooberSkip,
  booberTripNeedsReplan
};
