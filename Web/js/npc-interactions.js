// Pure interaction helpers. main.js will own input, camera projection and the dialogue UI; this module chooses
// which live pedestrian the player can talk to and which short line to show.

export const DEFAULT_DIALOGUE_LINES = Object.freeze([
  'Nice day for a walk.',
  'I’m headed toward the Diag.',
  'Have you been down to the river lately?',
  'There’s always something happening downtown.',
  'I love this time of year in Ann Arbor.',
  'Watch out for bikes on the trail!'
]);

// Player uses the same x/z and heading convention as controllers.js: heading 0 faces toward +z.
// Facing pedestrians get a preference, but someone slightly behind the player can still be selected. Exact ties
// keep the first pedestrian in the stable crowd pool, so the marker does not jump between targets.
export function findTalkTarget(pedestrians, player, { maxDistance = 3, facingWeight = 0.45 } = {}) {
  if (!Array.isArray(pedestrians) || !player || !Number.isFinite(maxDistance) || maxDistance <= 0) return null;

  const x = Number.isFinite(player.x) ? player.x : player.position?.x;
  const z = Number.isFinite(player.z) ? player.z : player.position?.z;
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;

  const heading = Number.isFinite(player.heading) ? player.heading : 0;
  const forwardX = Math.sin(heading), forwardZ = Math.cos(heading);
  let best = null;
  let bestScore = Infinity;

  for (const pedestrian of pedestrians) {
    if (!pedestrian?.placed || pedestrian.ragdoll || pedestrian.seat || pedestrian.node || pedestrian.conversation) continue;
    if (!Number.isFinite(pedestrian.x) || !Number.isFinite(pedestrian.z)) continue;

    const dx = pedestrian.x - x, dz = pedestrian.z - z;
    const distance = Math.hypot(dx, dz);
    if (distance > maxDistance) continue;

    const facing = distance > 1e-6 ? (dx * forwardX + dz * forwardZ) / distance : 1;
    const score = (distance / maxDistance) * (1 - facingWeight * facing);
    if (score < bestScore) {
      best = { pedestrian, distance, score };
      bestScore = score;
    }
  }

  return best;
}

// Avoid repeating the immediately previous line where a pool has alternatives. Passing random makes this
// deterministic in tests and leaves the runtime free to use Math.random.
export function chooseDialogueLine(lines = DEFAULT_DIALOGUE_LINES, previousLine = null, random = Math.random) {
  if (!Array.isArray(lines)) return null;
  const usable = lines.filter((line) => typeof line === 'string' && line.trim());
  if (!usable.length) return null;

  const alternatives = usable.length > 1 ? usable.filter((line) => line !== previousLine) : usable;
  const choices = alternatives.length ? alternatives : usable;
  const sample = Number(random());
  const bounded = Number.isFinite(sample) ? Math.max(0, Math.min(sample, 1 - Number.EPSILON)) : 0;
  return choices[Math.floor(bounded * choices.length)];
}
