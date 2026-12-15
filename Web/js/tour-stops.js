// The campus walking tour's stops, as plain data: walking-tour.js walks the player through them in this order, and a
// card at each tells the story behind it (docs/designs/campus-tour.md).
//
// Points are in the game's frame (metres; x east, z south). `x`, `z`: where the player stands to arrive (within 12 m).
// `drop`: where the player lands when resuming the tour toward the following stop: open ground on the way.
// Where the points came from:
// - The Cube: `CUBE_AT` in the-cube.js. Its drop is 6 m toward UMMA, clear of the Cube itself.
// - The Diag M: `AT` in diag-m.js. Its drop is 6 m toward the League, so the player isn't standing on the M.
// - The Michigan Theater: `TELEPORT_LOCATIONS.theater` in city-config.js (the marquee from across Liberty).
// - TOUR_START: `TELEPORT_LOCATIONS.union` (the Union's front on State St, from across the street).
// - The other buildings: 6 m outside their surveyed outline (`GEO.landmarks` rings in city-geodata.js), on the side
//   that makes sense for the card. If that file is regenerated, check again that no point is inside a landmark ring
//   that has a height (`h` not null). The Diag M and Burton points sit in the open plazas The Diag and Ingalls Mall.
//
// The card texts are written for UM students, traditions first, and need a person to check their facts.

/** Where the first stop's walk starts: across State St from the Union */
export const TOUR_START = { x: 648, z: 470 };

export const TOUR_STOPS = [
  {
    id: 'union', title: 'Michigan Union', x: 606.9, z: 473.1, drop: { x: 606.9, z: 473.1 },
    text: 'At 2 a.m. on October 14, 1960, John F. Kennedy stood on these steps and asked students if they would serve ' +
      'their country abroad. The Peace Corps grew out of that night. The Union building opened in 1919 for a men\'s ' +
      'club, and for decades women had to use a side door.'
  },
  {
    id: 'cube', title: 'The Cube', x: 535.3, z: 416.2, drop: { x: 541.3, z: 416.2 },
    text: 'Tony Rosenthal\'s "Endover" has stood on Regents Plaza since 1968. It balances on one corner, and if you ' +
      'push it, it turns. Go on, give it a spin; students have been doing it for generations.'
  },
  {
    id: 'umma', title: 'Museum of Art (UMMA)', x: 673.3, z: 416.3, drop: { x: 673.3, z: 416.3 },
    text: 'UMMA lives in Alumni Memorial Hall, opened in 1910, and a glass wing added in 2009. Admission is free, so ' +
      'the art is open to every student between classes. It\'s a favourite place to wander on a rainy afternoon.'
  },
  {
    id: 'diag-m', title: 'The Diag M', x: 839.5, z: 300.5, drop: { x: 840.8, z: 294.6 },
    text: 'This block M sits at the heart of the Diag, a gift of the class of 1953. Legend says a first-year who ' +
      'steps on it before their first blue book exam will fail it, so students walk around it.'
  },
  {
    id: 'league', title: 'Michigan League', x: 887.6, z: 87.2, drop: { x: 887.6, z: 87.2 },
    text: 'Remember the Union\'s side door? Women students raised the money for a building of their own, and the ' +
      'League opened in 1929. Today it is open to everyone, and the Lydia Mendelssohn Theatre is inside.'
  },
  {
    id: 'burton', title: 'Burton Memorial Tower', x: 809.9, z: 29.8, drop: { x: 809.9, z: 29.8 },
    text: 'The 1936 tower holds a carillon, one of the largest in the world, played from a keyboard by a ' +
      'carillonneur. Through the day, its chimes mark the quarter hours over campus.'
  },
  {
    id: 'hill', title: 'Hill Auditorium', x: 736.6, z: 37.9, drop: { x: 736.6, z: 37.9 },
    text: 'Albert Kahn designed Hill in 1913, and its acoustics are famous: they say you can hear a pin drop on stage ' +
      'from the back rows. Its stage has hosted the world\'s great orchestras, and it seats about 3,500.'
  },
  {
    // (the last stop: its drop is never used)
    id: 'theater', title: 'Michigan Theater', x: 541.0, z: 40.0, drop: { x: 541.0, z: 40.0 },
    text: 'A movie palace from 1928, with its pipe organ still played before some shows. In 1979 the town saved it ' +
      'from being torn down, and it has been showing films ever since.'
  }
];

export const DONE_CARD = {
  title: 'Tour complete',
  text: 'Eight stops, from the Union\'s steps to the Michigan Theater\'s marquee. You know campus a little better ' +
    'now. Go Blue!'
};
