// Resolve a small street-name loop against the live traffic graph. The route is expressed in stable map coordinates and
// names rather than generated node or edge indices.
function resolveStreetLoop(nodes, corners, legs) {
  if (!Array.isArray(nodes) || !Array.isArray(corners) || !Array.isArray(legs) || corners.length !== legs.length || !legs.length) return null;
  const cornerNodes = corners.map((p) => {
    let best = null, bestD = 28;
    for (const n of nodes) {
      const incident = [...(n.in || []), ...(n.out || [])];
      if (!p.streets.every((name) => incident.some((e) => e.street === name))) continue;
      const d = Math.hypot(n.x - p.x, n.z - p.z);
      if (d < bestD) { best = n; bestD = d; }
    }
    return best;
  });
  if (cornerNodes.some((n) => !n) || new Set(cornerNodes).size !== cornerNodes.length) return null;

  const streetLeg = (start, end, street) => {
    const queue = [];
    const previous = new Map();
    for (const e of start.out || []) {
      if (e.street !== street || e.closed) continue;
      previous.set(e, null);
      queue.push(e);
    }
    let found = null;
    for (let k = 0; k < queue.length && !found; k++) {
      const e = queue[k];
      if (e.to === end) { found = e; break; }
      for (const m of e.moves) {
        if (m.to.street !== street || m.to.closed || !m.out.some((lane) => lane >= 0) || previous.has(m.to)) continue;
        previous.set(m.to, e);
        queue.push(m.to);
      }
    }
    if (!found) return null;
    const path = [];
    for (let e = found; e; e = previous.get(e)) path.push(e);
    return path.reverse();
  };

  const route = [];
  for (let i = 0; i < legs.length; i++) {
    const leg = streetLeg(cornerNodes[i], cornerNodes[(i + 1) % cornerNodes.length], legs[i]);
    if (!leg || (route.length && !route[route.length - 1].moves.some((m) => m.to === leg[0] && m.out.some((lane) => lane >= 0)))) return null;
    route.push(...leg);
  }
  const last = route[route.length - 1];
  if (!last?.moves.some((m) => m.to === route[0] && m.out.some((lane) => lane >= 0))) return null;
  return route;
}

function nextRouteEdge(route, ri, loop = false) {
  return route?.edges?.[ri + 1] || (loop ? route?.edges?.[0] : null) || null;
}

function advanceRouteIndex(route, ri, edge, loop = false) {
  if (route?.edges?.[ri + 1] === edge) return ri + 1;
  if (loop && route?.edges?.[0] === edge) return 0;
  return null;
}

export { resolveStreetLoop, nextRouteEdge, advanceRouteIndex };
