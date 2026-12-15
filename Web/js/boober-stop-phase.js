// Pure stop/move phase transitions for the ambient Boober. Traffic integration supplies
// the chosen curb stop and availability, keeping timing policy independent of the road graph.
function beginBooberStop(state, { stopId, now, dwellMs, available }) {
  if (!state || state.phase !== 'moving' || !available || !Number.isFinite(now) ||
    !Number.isFinite(dwellMs) || dwellMs <= 0) return state;
  return { ...state, phase: 'stopped', stopId, stoppedUntil: now + dwellMs };
}

function advanceBooberStop(state, now, { routeLaneClear = true } = {}) {
  if (state?.phase !== 'stopped' || !routeLaneClear || !Number.isFinite(now) || !Number.isFinite(state.stoppedUntil) || now < state.stoppedUntil) return state;
  return { ...state, phase: 'moving', stopId: null, stoppedUntil: 0 };
}

export { beginBooberStop, advanceBooberStop };
