// Outdoor meeting points in the city's metre-based x/z frame. Each zone reaches the adjacent lane or lot.
export const DELIVERY_PICKUP = Object.freeze({
  id: 'joes-pizza', name: "Joe's Pizza", x: 1049, z: 510, radius: 12,
  directions: 'Look for the curbside sign on South University at East University.'
});

export const DELIVERY_DESTINATIONS = Object.freeze([
  Object.freeze({
    id: 'downtown-library', name: 'Downtown Library', x: 219, z: 194, radius: 12,
    order: 'A book club ordered a large cheese pizza.',
    directions: 'Take State to East William Street. Meet the readers just east of Fifth Avenue.'
  }),
  Object.freeze({
    id: 'michigan-union', name: 'Michigan Union', x: 626, z: 462, radius: 12,
    order: 'Two pepperoni pizzas for a campus club meeting.',
    directions: 'Stop on South State Street outside the Union, north of South University.'
  }),
  Object.freeze({
    id: 'rackham', name: 'Rackham Building', x: 839, z: -86, radius: 12,
    // Stay on Washington until alongside the handoff, clear of the parking lane.
    approach: [{ x: 845, z: -79 }],
    order: 'A study group is sharing a veggie pizza.',
    directions: 'Meet the group on East Washington Street by Rackham’s south entrance.'
  }),
  Object.freeze({
    id: 'michigan-stadium', name: 'Michigan Stadium', x: -149, z: 1450, radius: 12,
    order: 'The tailgate crew ordered three game-day pizzas.',
    directions: 'Use the South Main Street side of the stadium, across from Potter Avenue.'
  }),
  Object.freeze({
    id: 'gallup-park', name: 'Gallup Park', x: 3868, z: 281, radius: 12,
    // The street graph ends on Fuller. Follow the clearing between the trees into the lot.
    approach: [
      { x: 3897, z: 177 }, { x: 3889, z: 211 }, { x: 3880, z: 229 },
      { x: 3888, z: 243 }, { x: 3870, z: 257 }
    ],
    order: 'A picnic group is waiting for a margherita pizza.',
    directions: 'Take Geddes east and cross the river at Huron Parkway. Meet at the entrance to the lot west of the canoe livery, off Fuller Road.'
  })
]);

// Route through Church and Observatory to avoid the South University roadworks
// on the way to Geddes and Huron Parkway in either direction.
const gallupVia = [
  { x: 1136, z: 245 }, { x: 1433, z: 238 },
  { x: 1838, z: 422 }, { x: 4090, z: 229 }
];

export function deliveryStops(from, target) {
  if (target.id === DELIVERY_PICKUP.id) {
    if (Math.hypot(from.x + 23, from.z - 228) < 120) {
      return [{ x: 627.8, z: 200.8 }, target]; // William at State avoids the Packard closure
    }
    const origin = DELIVERY_DESTINATIONS.find(d => d.approach && Math.hypot(from.x - d.x, from.z - d.z) <= d.radius);
    if (origin) {
      const stops = origin.id === 'gallup-park' ? [...gallupVia].reverse().concat(target) : [target];
      stops[0] = { ...stops[0], departure: [...origin.approach].reverse() };
      return stops;
    }
  }
  if (target.id === 'gallup-park' && Math.hypot(from.x - DELIVERY_PICKUP.x, from.z - DELIVERY_PICKUP.z) < 100) {
    return [...gallupVia, target];
  }
  return [target];
}
