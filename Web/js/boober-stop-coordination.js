const STOP_RESERVATION_MS = 90000;

function booberStopKey(stop) {
  if (Number.isFinite(stop?.x) && Number.isFinite(stop?.z)) return `${stop.x.toFixed(1)}:${stop.z.toFixed(1)}`;
  return stop?.id == null ? null : `id:${stop.id}`;
}

function createBooberStopCoordinator() {
  const reservations = new Map();

  function available(stop, vehicle, now = 0) {
    const key = booberStopKey(stop);
    if (!key || !vehicle || !Number.isFinite(now)) return false;
    const reservation = reservations.get(key);
    if (reservation && reservation.vehicle !== vehicle && reservation.until <= now) {
      reservations.delete(key);
      return true;
    }
    return !reservation || reservation.vehicle === vehicle;
  }

  function reserve(stop, vehicle, until = Infinity, now = 0) {
    const key = booberStopKey(stop);
    if (!key || !vehicle || !(Number.isFinite(until) || until === Infinity) || !available(stop, vehicle, now)) return false;
    reservations.set(key, { vehicle, until });
    return true;
  }

  function release(stop, vehicle = null) {
    const key = booberStopKey(stop);
    if (!key) return false;
    const reservation = reservations.get(key);
    if (!reservation || (vehicle && reservation.vehicle !== vehicle)) return false;
    return reservations.delete(key);
  }

  function releaseVehicle(vehicle) {
    let released = 0;
    for (const [key, reservation] of reservations) {
      if (reservation.vehicle !== vehicle) continue;
      reservations.delete(key);
      released++;
    }
    return released;
  }

  return { available, reserve, release, releaseVehicle, keyOf: booberStopKey };
}

function booberServiceDwellMs(booberIndex, stopIndex, variation = 0.5) {
  const vehicleStagger = Number.isInteger(booberIndex) ? Math.abs(booberIndex % 2) * 2600 : 0;
  const stopStagger = Number.isInteger(stopIndex) ? Math.abs(stopIndex % 2) * 1400 : 0;
  const varied = Number.isFinite(variation) ? Math.max(0, Math.min(1, variation)) * 3500 : 1750;
  return 18000 + vehicleStagger + stopStagger + varied;
}

export { STOP_RESERVATION_MS, booberServiceDwellMs, booberStopKey, createBooberStopCoordinator };
