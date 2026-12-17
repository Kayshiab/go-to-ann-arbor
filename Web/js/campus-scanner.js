// Shared with the shuttle lesson so an offscreen cruiser uses the same directional cue.
export function edgeMarker(x, y, halfWidth, halfHeight) {
  const scale = Math.max(Math.abs(x) / halfWidth, Math.abs(y) / halfHeight, 1);
  return { x: x / scale, y: y / scale, offscreen: scale > 1, angle: Math.atan2(y, x) };
}

export function drawEdgeArrow(ctx, x, y, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-5, -5);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-5, 5);
  ctx.closePath();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#17212d';
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

export function scannerLabel(chasing, remaining, route) {
  if (chasing) return remaining == null ? '' : `Escape in ${Math.ceil(remaining)} s`;
  if (!route || route.length < 2) return '';
  let metres = 0;
  for (let i = 1; i < route.length; i++) {
    metres += Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z);
  }
  return `Waypoint · ${Math.round(metres / 10) * 10} m`;
}
