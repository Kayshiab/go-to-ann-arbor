import { GEO } from './city-geodata.js';

const names = [
  'Frita Batidos', 'Comet Coffee', 'Totoro Sushi', 'Northside Grill', 'Tios Mexican Cafe',
  'Real Seafood Company', 'Palio', 'Shalimar', 'Pita Kabob Grill', 'Sparrow Market'
];

// Use the final storefront bay when available. The sign faces out onto the sidewalk.
export function deliveryStores(signPlace) {
  const { list, names: signs } = GEO.signs;
  const stores = [];
  for (let i = 0; i < list.length; i += 7) {
    const name = signs[list[i + 5]];
    if (!names.includes(name)) continue;
    const place = signPlace?.(i / 7);
    const angle = list[i + 2] * Math.PI / 180;
    const offset = name === 'Sparrow Market' ? 1 : 2;
    stores.push({
      name,
      x: (place?.x ?? list[i]) + offset * Math.sin(angle),
      z: (place?.z ?? list[i + 1]) + offset * Math.cos(angle)
    });
  }
  return stores;
}

// Meet on the pavement outside the building, facing the street or approach path.
export const customers = [
  { name: 'Michigan Union', x: 608, z: 493, heading: Math.PI / 2 },
  { name: 'Bell Tower Hotel', x: 698, z: 24, heading: Math.PI },
  { name: 'Hill Auditorium', x: 770, z: 87, heading: 0 },
  { name: 'Michigan League', x: 861, z: 33, heading: -Math.PI / 2 },
  { name: 'Ann Arbor District Library', x: 190, z: 160, heading: -Math.PI / 2 },
  { name: 'Tower Plaza', x: 496, z: 194, heading: 0 },
  { name: 'Michigan Theater', x: 527, z: 21, heading: 0 },
  { name: 'Rackham Building', x: 834, z: -96, heading: 0 },
  { name: 'Yost Ice Arena', x: 637, z: 1325, heading: Math.PI / 2 },
  { name: 'Crisler Center', x: 140, z: 1692, heading: 0 }
];
