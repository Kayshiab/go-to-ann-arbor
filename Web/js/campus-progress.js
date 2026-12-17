const key = 'annArborCampusSkills.v1';
const rewards = new Map([
  ['fitness-1', 'fitness'], ['fitness-2', 'fitness'],
  ['reading-city', 'academics'], ['ricks-chat', 'social']
]);
export const perks = [
  { id: 'speed', branch: 'fitness', name: 'Speed', effect: 'Run 10% faster on land.' },
  { id: 'strength', branch: 'fitness', name: 'Strength', effect: 'Push parked cars with 25% more force.' },
  { id: 'scanner', branch: 'academics', name: 'City Scanner', effect: 'Read remaining street distance and track offscreen markers.' },
  { id: 'connections', branch: 'social', name: 'Connections', effect: 'Get a guest-list wristband for the Hill Street party.' }
];

export function createProgress(storage) {
  let saved;
  try { saved = JSON.parse(storage?.getItem(key)); } catch { /* Session-only storage. */ }
  const done = new Set((Array.isArray(saved?.done) ? saved.done : []).filter(id => rewards.has(id)));
  const bought = new Set();
  let best = Number.isInteger(saved?.best) ? Math.max(0, Math.min(6, saved.best)) : 0;
  const points = branch => [...done].filter(id => rewards.get(id) === branch).length -
    perks.filter(perk => perk.branch === branch && bought.has(perk.id)).length;
  for (const perk of perks) {
    if (Array.isArray(saved?.bought) && saved.bought.includes(perk.id) && points(perk.branch) > 0) bought.add(perk.id);
  }
  function save() {
    try { storage?.setItem(key, JSON.stringify({ done: [...done], bought: [...bought], best })); } catch { /* Keep playing in memory. */ }
  }
  return {
    points, completed: id => done.has(id), has: id => bought.has(id),
    complete(id) {
      if (!rewards.has(id) || done.has(id)) return false;
      done.add(id);
      save();
      return true;
    },
    buy(id) {
      const perk = perks.find(item => item.id === id);
      if (!perk || bought.has(id) || points(perk.branch) < 1) return false;
      bought.add(id);
      save();
      return true;
    },
    recordBest(streak) {
      if (!Number.isInteger(streak) || streak > 6 || streak <= best) return;
      best = streak;
      save();
    },
    get best() { return best; }
  };
}

let storage;
try { storage = globalThis.localStorage; } catch { /* Storage access can throw. */ }
export const campusProgress = createProgress(storage);

export function inTrainingRange(mode, person, stop, floor) {
  const p = person.position;
  return mode === 'person' && person.grounded && !person.swimming && !person.sitting &&
    !person.swing && !person.fallen && !person.chute && !person.onBus &&
    Math.hypot(p.x - stop.x, p.z - stop.z) <= 5 && Math.abs(p.y - floor) <= 2;
}
