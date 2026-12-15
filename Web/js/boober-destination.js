function isBooberDestinationInsideDowntown(point, districtAt) {
  return Number.isFinite(point?.x) && Number.isFinite(point?.z)
    && typeof districtAt === 'function' && districtAt(point.x, point.z) === 'downtown';
}

export { isBooberDestinationInsideDowntown };
