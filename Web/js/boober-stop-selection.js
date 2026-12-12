function isBooberStopClear(stop, { curbAvailable, inspectPose, departureGap, minimumDepartureGap = 4 } = {}) {
  if (!stop?.edge || stop.edge.closed || typeof curbAvailable !== 'function'
    || typeof inspectPose !== 'function' || typeof departureGap !== 'function') return false;
  if (!curbAvailable(stop)) return false;
  const pose = inspectPose(stop);
  if (!pose) return false;
  return departureGap(stop, pose) > minimumDepartureGap;
}

function nextClearBooberStopIndex(stops, currentIndex, isClear) {
  if (!Array.isArray(stops) || !stops.length || !Number.isInteger(currentIndex) || typeof isClear !== 'function') return null;
  for (let offset = 1; offset <= stops.length; offset++) {
    const index = (currentIndex + offset) % stops.length;
    if (isClear(stops[index])) return index;
  }
  return null;
}

function bestClearBooberStop(candidates, isClear) {
  if (!Array.isArray(candidates) || typeof isClear !== 'function') return null;
  let best = null;
  for (const candidate of candidates) {
    if (!candidate || !Number.isFinite(candidate.score) || !isClear(candidate.stop)) continue;
    if (!best || candidate.score < best.score) best = candidate;
  }
  return best;
}

export { isBooberStopClear, nextClearBooberStopIndex, bestClearBooberStop };
