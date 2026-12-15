export const GAME_DAY_ACTIVITIES = Object.freeze({
  pioneer: { title: 'Cornhole', help: 'Press E to toss when the aim marker is centered. Three bags; 3 points for the hole, 1 for the board.' },
  golf: { title: 'Football target toss', help: 'Press E when the aim marker is centered. Three throws; 3 points for the center, 1 for the ring.' },
  burns: { title: 'Grill challenge', help: 'Press E to serve each item when the timer reaches the green zone. Three items; avoid burning them.' }
});
export const GAME_DAY_ACTIVITY_LAYOUTS = Object.freeze({
  pioneer: { stand: [0, 6], target: [0, 12] },
  golf: { stand: [0, 6], target: [0, 12] },
  burns: { stand: [-20, -4], target: [-20, -1] }
});
export const GAME_DAY_PROJECTILE_MS = 1400;
export const GAME_DAY_TOSS_PERIOD_MS = 1080; // ~40% slower than the previous 650 ms sweep
export const gameDayResultColor = (points) => points === 3 ? 0x49c878 : points === 1 ? 0xffcb05 : 0xd53b35;

export function gameDayProjectilePose(id, stand, target, points, t, startY, targetGround) {
  const u = Math.min(1, Math.max(0, t));
  const x = target.x + (points === 3 ? 0 : points === 1 ? id === 'golf' ? 1 : .5 : id === 'golf' ? 2.3 : 1.7);
  const z = target.z + (id === 'pioneer' ? points === 3 ? .52 : points === 0 ? .75 : 0 : 0);
  const y = targetGround + (id === 'pioneer' ? points === 0 ? .12 : .42 : 2.1);
  return { x: stand.x + (x - stand.x) * u,
    y: startY + (y - startY) * u + Math.sin(u * Math.PI) * 2.2,
    z: stand.z + (z - stand.z) * u };
}

export function startGameDayActivity(id, now) {
  return { id, attempts: 0, score: 0, results: [], roundStarted: now, lastThrowAt: -Infinity,
    lastResultAt: -Infinity,
    feedback: 'Ready! Press E to play.', done: false };
}

export function gameDayActivityMeter(activity, now) {
  if (activity.id === 'burns') return Math.min(1, Math.max(0, (now - activity.roundStarted) / 4500));
  return (Math.sin((now - activity.roundStarted) / GAME_DAY_TOSS_PERIOD_MS * Math.PI * 2 + activity.attempts * .65) + 1) / 2;
}

export function pressGameDayActivity(activity, now) {
  if (activity.done) return startGameDayActivity(activity.id, now);
  if (activity.id !== 'burns' && now - activity.lastThrowAt < GAME_DAY_PROJECTILE_MS) return activity;
  const metric = activity.id === 'burns'
    ? Math.abs((now - activity.roundStarted) / 1000 - 2.5)
    : Math.abs(gameDayActivityMeter(activity, now) - .5) * 2;
  const points = metric <= (activity.id === 'burns' ? .38 : .2) ? 3
    : metric <= (activity.id === 'burns' ? 1.1 : .62) ? 1 : 0;
  const attempts = activity.attempts + 1;
  return { ...activity, attempts, score: activity.score + points, results: [...activity.results, points], roundStarted: now,
    lastPoints: points, lastResultAt: now,
    lastThrowAt: activity.id === 'burns' ? -Infinity : now,
    feedback: points === 3 ? 'Perfect! +3' : points === 1 ? '+1 · nice try' : activity.id === 'burns' ? 'Undercooked or burned · 0' : 'Miss · 0',
    done: attempts === 3 };
}

export function tickGameDayActivity(activity, now) {
  if (activity.id !== 'burns' || activity.done || now - activity.roundStarted < 4500) return activity;
  const attempts = activity.attempts + 1;
  return { ...activity, attempts, results: [...activity.results, 0], roundStarted: now, lastResultAt: now, lastPoints: 0,
    feedback: 'Burned · 0', done: attempts === 3 };
}
