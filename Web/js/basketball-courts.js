// Shared by the painted courts and shootaround. Coordinates are metres, +a along the court.
export const COURT_LIFT = 0.22;
export const RIM_RADIUS = 0.2286;
export function basketballLayout(length, width) {
  const full = length >= 20;
  const scale = Math.min(1, (length - 1) / (full ? 28 : 14), (width - 1) / 15);
  return { full, scale, halfLength: (full ? 14 : 7) * scale, ends: full ? [-1, 1] : [1] };
}
export function hoopLayout(base, end) {
  const face = base - end * 1.22;
  return { face, rim: face - end * (0.15 + RIM_RADIUS) };
}
export function courtPoint(c, a, b, height = 0, ground = () => 0) {
  const x = c.cx + c.ux * a - c.uz * b, z = c.cz + c.uz * a + c.ux * b;
  return { x, y: ground(x, z) + COURT_LIFT + height, z };
}
export function containsCourt(c, x, z, margin = 0) {
  const dx = x - c.cx, dz = z - c.cz;
  return Math.abs(dx * c.ux + dz * c.uz) <= c.length / 2 + margin &&
    Math.abs(-dx * c.uz + dz * c.ux) <= c.width / 2 + margin;
}
export function basketballCourts(furniture, ground = () => 0) {
  const out = [], data = furniture?.courts || [];
  for (let i = 0; i + 5 < data.length; i += 6) {
    const [sport, cx, cz, angle, length, width] = data.slice(i, i + 6);
    if (sport !== 1 || ![cx, cz, angle, length, width].every(Number.isFinite) || length <= 2 || width <= 2) continue;
    const c = { id: `basketball-${i / 6}`, cx, cz, length, width, ux: Math.cos(angle), uz: Math.sin(angle) };
    const layout = basketballLayout(length, width);
    c.hoops = layout.ends.map(end => {
      const h = hoopLayout(end * layout.halfLength, end);
      return { ...courtPoint(c, h.rim, 0, 3.05, ground),
        board: courtPoint(c, h.face, 0, 3.435, ground), nx: c.ux, nz: c.uz };
    });
    out.push(c);
  }
  return out;
}
