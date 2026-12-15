const BOOBER_FLEET_SIZE = 2;

function planBooberFleet(vehicles, routeLength, fleetSize = BOOBER_FLEET_SIZE) {
  if (!Array.isArray(vehicles) || !Number.isFinite(routeLength) || routeLength <= 0
    || !Number.isInteger(fleetSize) || fleetSize < 1) return [];
  const seen = new Set();
  const eligible = vehicles.filter((vehicle) => {
    if (!vehicle || seen.has(vehicle) || vehicle.boober || vehicle.freewayCar || vehicle.reserve || vehicle.onTrail
      || vehicle.trap || vehicle.bus || vehicle.cruiser || vehicle.ambulance) return false;
    seen.add(vehicle);
    return true;
  });
  const existingBikes = eligible.filter((vehicle) => vehicle.bodyType === 'bicycle' && vehicle.curb);
  const fallbackTraffic = eligible.filter((vehicle) => vehicle.bodyType !== 'bicycle' && !vehicle.curb
    && !vehicle.moto && !vehicle.trailer && !vehicle.big);
  const candidates = [...existingBikes, ...fallbackTraffic].slice(0, fleetSize);
  return candidates.map((vehicle, index) => ({
    id: `boober-${index + 1}`,
    index,
    vehicle,
    routeOffset: routeLength * index / fleetSize,
    playerBookable: true
  }));
}

function assignBooberFleet(vehicles, routeLength, fleetSize = BOOBER_FLEET_SIZE, configureVehicle = null) {
  const existing = Array.isArray(vehicles)
    ? vehicles.filter((vehicle) => vehicle?.boober && typeof vehicle.booberId === 'string')
      .sort((a, b) => a.booberIndex - b.booberIndex)
    : [];
  if (existing.length) return existing;
  return planBooberFleet(vehicles, routeLength, fleetSize).map(({ id, index, vehicle, routeOffset, playerBookable }) => {
    configureVehicle?.(vehicle, index);
    Object.assign(vehicle, { boober: true, booberId: id, booberIndex: index, booberRouteOffset: routeOffset, booberBookable: playerBookable });
    return vehicle;
  });
}

function booberMarkerPositions(fleet) {
  if (!Array.isArray(fleet)) return [];
  return fleet.filter((vehicle) => vehicle?.boober && vehicle.edge
    && Number.isFinite(vehicle.x) && Number.isFinite(vehicle.z))
    .sort((a, b) => (a.booberIndex ?? 0) - (b.booberIndex ?? 0))
    .map(({ booberId, booberIndex, x, z }) => ({ booberId, booberIndex, x, z }));
}

function booberBoardingDistance(vehicle, player) {
  const pose = vehicle?.booberSeatPose;
  const x = Number.isFinite(pose?.cartX) ? pose.cartX : vehicle?.x;
  const z = Number.isFinite(pose?.cartZ) ? pose.cartZ : vehicle?.z;
  const playerX = player?.position?.x, playerZ = player?.position?.z;
  return [x, z, playerX, playerZ].every(Number.isFinite) ? Math.hypot(x - playerX, z - playerZ) : Infinity;
}

function nearestAvailableBoober(vehicles, player, maxDistance) {
  if (!Array.isArray(vehicles) || !Number.isFinite(maxDistance) || maxDistance < 0
    || !Number.isFinite(player?.position?.x) || !Number.isFinite(player?.position?.z)) return null;
  let nearest = null, nearestDistance = maxDistance;
  for (const vehicle of vehicles) {
    if (!vehicle?.boober || !vehicle.edge || vehicle.riderOff || vehicle.held || vehicle.booberPickupRequested
      || vehicle.booberNpcTrip || vehicle.booberTrip?.phase === 'en-route' || vehicle.booberTrip?.phase === 'arrived') continue;
    const distance = booberBoardingDistance(vehicle, player);
    if (distance > maxDistance || (nearest && distance >= nearestDistance)) continue;
    nearest = vehicle;
    nearestDistance = distance;
  }
  return nearest;
}

export { BOOBER_FLEET_SIZE, planBooberFleet, assignBooberFleet, booberMarkerPositions,
  booberBoardingDistance, nearestAvailableBoober };
